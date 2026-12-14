
from sentence_transformers import SentenceTransformer
from typing import Any

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"

# Load the model once when this module is imported
model = SentenceTransformer(MODEL_NAME)


def generate_embedding(text: str) -> list[float]:
    """
    Convert a single text into a numerical embedding.
    """

    if not text or not text.strip():
        raise ValueError("Cannot generate embedding for empty text.")

    embedding = model.encode(
        text,
        convert_to_numpy=True,
        normalize_embeddings=True
    )

    return embedding.tolist()


def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Convert multiple texts into numerical embeddings.
    """

    if not texts:
        return []

    if any(not text or not text.strip() for text in texts):
        raise ValueError("All texts must contain non-empty content.")

    embeddings = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False
    )

    return embeddings.tolist()


def embed_document_chunks(
    chunks: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """
    Generate an embedding for every document chunk.
    """

    if not chunks:
        return []

    texts = [chunk["text"] for chunk in chunks]

    embeddings = generate_embeddings(texts)

    embedded_chunks = []

    for chunk, embedding in zip(chunks, embeddings):
        embedded_chunks.append({
            **chunk,
            "embedding": embedding
        })

    return embedded_chunks
