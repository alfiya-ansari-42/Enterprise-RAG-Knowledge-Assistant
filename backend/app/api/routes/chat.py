
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services.retrieval_service import retrieve_relevant_chunks
from app.services.llm_service import generate_grounded_response


router = APIRouter()


# =========================================================
# REQUEST MODEL
# =========================================================

class ChatRequest(BaseModel):
    question: str = Field(
        ...,
        min_length=1,
        max_length=2000,
        description="Question asked by the user"
    )

    top_k: int = Field(
        default=5,
        ge=1,
        le=20,
        description="Maximum number of relevant chunks to retrieve"
    )


# =========================================================
# RESPONSE MODELS
# =========================================================

class SourceCitation(BaseModel):
    filename: str
    page_number: int
    similarity_score: float


class ChatResponse(BaseModel):
    question: str
    answer: str
    sources: list[SourceCitation]
    retrieved_chunks: list[dict[str, Any]]
    total_results: int
    related_questions: list[str] = Field(default_factory=list)


# =========================================================
# ASK QUESTION
# =========================================================

@router.post("/ask", response_model=ChatResponse)
def ask_question(request: ChatRequest):

    try:
        # -------------------------------------------------
        # 1. Retrieve relevant document chunks
        # -------------------------------------------------

        retrieved_chunks = retrieve_relevant_chunks(
            query=request.question,
            top_k=request.top_k
        )

        # -------------------------------------------------
        # 2. Generate grounded answer and related questions
        # -------------------------------------------------

        llm_result = generate_grounded_response(
            question=request.question,
            retrieved_chunks=retrieved_chunks
        )

        answer = llm_result["answer"]
        source_ids = llm_result["source_ids"]

        related_questions = llm_result.get(
            "related_questions",
            []
        )

        if not isinstance(related_questions, list):
            related_questions = []

        related_questions = [
            item.strip()
            for item in related_questions
            if isinstance(item, str) and item.strip()
        ][:3]

        # -------------------------------------------------
        # 3. Select only chunks cited by the LLM
        # -------------------------------------------------

        selected_chunks = []

        for index, chunk in enumerate(
            retrieved_chunks,
            start=1
        ):
            source_id = f"S{index}"

            if source_id in source_ids:
                selected_chunks.append(chunk)

        # -------------------------------------------------
        # 4. Prepare unique source citations
        # -------------------------------------------------

        sources = []
        seen_sources = set()

        for chunk in selected_chunks:

            filename = chunk.get("filename", "Unknown")
            page_number = chunk.get("page_number", 0)

            source_key = (filename, page_number)

            if source_key in seen_sources:
                continue

            seen_sources.add(source_key)

            sources.append(
                SourceCitation(
                    filename=filename,
                    page_number=page_number,
                    similarity_score=float(
                        chunk.get("score", 0.0)
                    )
                )
            )

        # -------------------------------------------------
        # 5. Return complete response
        # -------------------------------------------------

        return ChatResponse(
            question=request.question,
            answer=answer,
            sources=sources,
            retrieved_chunks=selected_chunks,
            total_results=len(selected_chunks),
            related_questions=related_questions
        )

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Question answering failed: {str(error)}"
        )
