
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.services.pdf_service import extract_pdf_content
from app.services.chunking_service import chunk_document

from app.services.document_service import (
    save_document,
    get_all_documents,
    get_document_by_id,
    delete_document,
)

from app.services.chunk_store import (
    save_chunks,
    delete_chunks_by_document,
)

from app.services.embedding_service import embed_document_chunks

from app.services.vector_store import (
    upsert_chunks,
    delete_chunks_by_document as delete_vectors_by_document,
)

from app.services.topic_discovery_service import (
    discover_document_topics,
)


router = APIRouter()

BACKEND_DIR = Path(__file__).resolve().parents[3]
UPLOAD_DIR = BACKEND_DIR / "data" / "uploads"

MAX_FILE_SIZE = 20 * 1024 * 1024
CHUNK_SIZE = 1000
CHUNK_OVERLAP = 150


# =========================================================
# UPLOAD PDF
# =========================================================

@router.post("/upload")
async def upload_document(file: UploadFile = File(...)):

    document_id = str(uuid4())
    pdf_path = UPLOAD_DIR / f"{document_id}.pdf"

    try:
        if not file.filename:
            raise HTTPException(
                status_code=400,
                detail="Filename is required.",
            )

        if not file.filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=400,
                detail="Only PDF files are allowed.",
            )

        file_bytes = await file.read()

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="The uploaded PDF is empty.",
            )

        if len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="File size exceeds the 20 MB limit.",
            )

        if not file_bytes.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a valid PDF.",
            )

        # 1. Extract PDF content.
        extraction_result = extract_pdf_content(file_bytes)

        pages = extraction_result["pages"]
        total_pages = extraction_result["page_count"]
        total_characters = extraction_result["total_characters"]

        pages_with_text = sum(
            1 for page in pages if page["text"].strip()
        )

        # 2. Generate document topics and suggested questions.
        # Topic discovery is independent of the RAG chunking pipeline.
        topic_discovery_status = "pending"
        topic_discovery_result = {
            "document_summary": "",
            "topics": [],
            "total_topics": 0,
        }

        try:
            topic_discovery_result = discover_document_topics(pages)

            topic_discovery_status = (
                "completed"
                if topic_discovery_result["total_topics"] > 0
                else "failed"
            )

        except Exception as topic_error:
            # Do not fail the PDF upload if topic discovery fails.
            topic_discovery_status = "failed"
            print(
                f"Topic discovery failed for {file.filename}: "
                f"{topic_error}"
            )

        # 3. Generate chunks using the existing pipeline.
        document_chunks = chunk_document(
            document_id=document_id,
            filename=file.filename,
            pages=pages,
            chunk_size=CHUNK_SIZE,
            chunk_overlap=CHUNK_OVERLAP,
        )

        # 4. Generate embeddings.
        embedded_chunks = embed_document_chunks(document_chunks)

        # 5. Prepare document metadata.
        metadata = {
            "document_id": document_id,
            "filename": file.filename,
            "page_count": total_pages,
            "total_characters": total_characters,
            "pages_with_text": pages_with_text,
            "extraction_status": "completed",
            "file_size": len(file_bytes),
            "chunk_count": len(document_chunks),
            "uploaded_at": datetime.now(timezone.utc).isoformat(),

            # New topic discovery information.
            "topic_discovery_status": topic_discovery_status,
            "document_summary": topic_discovery_result[
                "document_summary"
            ],
            "topics": topic_discovery_result["topics"],
            "total_topics": topic_discovery_result["total_topics"],
        }

        # 6. Save PDF and associated data.
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        pdf_path.write_bytes(file_bytes)

        try:
            save_document(metadata)

            save_chunks(
                document_id=document_id,
                new_chunks=document_chunks,
            )

            upsert_chunks(embedded_chunks)

        except Exception:
            # Best-effort rollback.
            delete_vectors_by_document(document_id)
            delete_chunks_by_document(document_id)
            delete_document(document_id)

            if pdf_path.exists():
                pdf_path.unlink()

            raise

        return {
            "success": True,
            "message": "PDF uploaded and processed successfully.",
            "document": {
                **metadata,
                "embedding_dimensions": 384,
                "vectors_stored": len(embedded_chunks),
                "pages": pages,
            },
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Document upload failed: {str(error)}",
        )

    finally:
        await file.close()


# =========================================================
# GET ALL DOCUMENTS
# =========================================================

@router.get("/")
def list_documents():

    try:
        documents = get_all_documents()

        return {
            "success": True,
            "total_documents": len(documents),
            "documents": documents,
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to retrieve documents: {str(error)}",
        )


# =========================================================
# GET DOCUMENT DETAILS INCLUDING TOPICS
# =========================================================

@router.get("/{document_id}")
def get_document_details(document_id: str):

    try:
        document = get_document_by_id(document_id)

        if not document:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        return {
            "success": True,
            "document": document,
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to retrieve document details: {str(error)}",
        )


# =========================================================
# DELETE DOCUMENT
# =========================================================

@router.delete("/{document_id}")
def delete_document_endpoint(document_id: str):

    try:
        # 1. Check whether the document exists.
        document = get_document_by_id(document_id)

        if not document:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        pdf_path = UPLOAD_DIR / f"{document_id}.pdf"

        # 2. Delete Qdrant vectors.
        delete_vectors_by_document(document_id)

        # 3. Delete JSON chunks.
        deleted_chunks = delete_chunks_by_document(document_id)

        # 4. Delete document metadata.
        deleted = delete_document(document_id)

        if not deleted:
            raise RuntimeError(
                "Unable to delete document metadata."
            )

        # 5. Delete original PDF.
        if pdf_path.exists():
            pdf_path.unlink()

        return {
            "success": True,
            "message": "Document and associated data deleted successfully.",
            "document_id": document_id,
            "filename": document.get("filename"),
            "deleted_chunks": deleted_chunks,
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Document deletion failed: {str(error)}",
        )
