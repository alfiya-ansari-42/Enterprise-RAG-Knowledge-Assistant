
import math
from typing import Any

from app.services.embedding_service import generate_embedding
from app.services.vector_store import search_similar_chunks


# --------------------------------------------------
# Retrieval configuration
# --------------------------------------------------

DEFAULT_TOP_K = 5

# Minimum cosine similarity score.
# This is an initial baseline and should be calibrated
# using retrieval evaluation results.
MIN_SIMILARITY_SCORE = 0.30


# --------------------------------------------------
# Retrieve relevant document chunks
# --------------------------------------------------

def retrieve_relevant_chunks(
    query: str,
    top_k: int = DEFAULT_TOP_K,
    min_similarity_score: float = MIN_SIMILARITY_SCORE
) -> list[dict[str, Any]]:
    """
    Retrieve the most relevant document chunks from Qdrant.

    Args:
        query: User's search question.
        top_k: Maximum number of chunks to retrieve.
        min_similarity_score: Minimum cosine similarity score
            required for a chunk to be included.

    Returns:
        A list of relevant document chunks with similarity scores.

    Raises:
        ValueError: If the query or retrieval parameters are invalid.
    """

    # 1. Validate search query
    if not isinstance(query, str) or not query.strip():
        raise ValueError("Search query cannot be empty.")

    # 2. Validate top_k
    if (
        not isinstance(top_k, int)
        or isinstance(top_k, bool)
        or top_k < 1
    ):
        raise ValueError("top_k must be a positive integer.")

    # 3. Validate similarity threshold
    if (
        not isinstance(min_similarity_score, (int, float))
        or isinstance(min_similarity_score, bool)
        or not math.isfinite(min_similarity_score)
    ):
        raise ValueError(
            "Similarity threshold must be a finite numeric value."
        )

    if not -1.0 <= min_similarity_score <= 1.0:
        raise ValueError(
            "Similarity threshold must be between -1.0 and 1.0."
        )

    # 4. Generate embedding for the user's query
    query_embedding = generate_embedding(query.strip())

    # 5. Retrieve top-K similar chunks from Qdrant
    results = search_similar_chunks(
        query_embedding=query_embedding,
        limit=top_k
    )

    # 6. Filter results using the similarity threshold
    relevant_results = [
        chunk
        for chunk in results
        if chunk.get("score") is not None
        and chunk["score"] >= min_similarity_score
    ]

    return relevant_results
