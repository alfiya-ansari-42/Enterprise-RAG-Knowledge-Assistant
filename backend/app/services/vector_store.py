
from pathlib import Path
from typing import Any
from uuid import uuid5, NAMESPACE_URL

from qdrant_client import QdrantClient, models


# Project paths
PROJECT_ROOT = Path(__file__).resolve().parents[3]
QDRANT_PATH = PROJECT_ROOT / "data" / "qdrant_storage"

# Collection configuration
COLLECTION_NAME = "document_chunks"
VECTOR_SIZE = 384


# Initialise persistent local Qdrant database
client = QdrantClient(path=str(QDRANT_PATH))


def initialize_collection() -> None:
    """Create the document_chunks collection if it does not exist."""

    if not client.collection_exists(COLLECTION_NAME):
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=models.VectorParams(
                size=VECTOR_SIZE,
                distance=models.Distance.COSINE
            )
        )


def upsert_chunks(chunks: list[dict[str, Any]]) -> None:
    """Store embedded document chunks in Qdrant."""

    if not chunks:
        return

    initialize_collection()

    points = []

    for chunk in chunks:
        embedding = chunk.get("embedding")

        if not embedding or len(embedding) != VECTOR_SIZE:
            raise ValueError(
                f"Invalid embedding for chunk: {chunk.get('chunk_id')}"
            )

        # Generate a deterministic Qdrant point ID
        point_id = str(
            uuid5(NAMESPACE_URL, chunk["chunk_id"])
        )

        payload = {
            "chunk_id": chunk["chunk_id"],
            "document_id": chunk["document_id"],
            "filename": chunk["filename"],
            "page_number": chunk["page_number"],
            "chunk_index": chunk["chunk_index"],
            "text": chunk["text"],
            "character_count": chunk["character_count"]
        }

        points.append(
            models.PointStruct(
                id=point_id,
                vector=embedding,
                payload=payload
            )
        )

    client.upsert(
        collection_name=COLLECTION_NAME,
        points=points,
        wait=True
    )


def search_similar_chunks(
    query_embedding: list[float],
    limit: int = 5
) -> list[dict[str, Any]]:
    """Retrieve the most similar document chunks."""

    initialize_collection()

    if len(query_embedding) != VECTOR_SIZE:
        raise ValueError("Query embedding must contain 384 values.")

    results = client.query_points(
        collection_name=COLLECTION_NAME,
        query=query_embedding,
        limit=limit,
        with_payload=True
    )

    return [
        {
            "score": point.score,
            **(point.payload or {})
        }
        for point in results.points
    ]


def delete_chunks_by_document(document_id: str) -> None:
    """Delete all vectors belonging to a document."""

    if not client.collection_exists(COLLECTION_NAME):
        return

    client.delete(
        collection_name=COLLECTION_NAME,
        points_selector=models.FilterSelector(
            filter=models.Filter(
                must=[
                    models.FieldCondition(
                        key="document_id",
                        match=models.MatchValue(value=document_id)
                    )
                ]
            )
        ),
        wait=True
    )
