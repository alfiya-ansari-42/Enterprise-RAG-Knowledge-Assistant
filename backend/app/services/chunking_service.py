
from uuid import uuid4
from typing import Any


DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 150


def split_text(
    text: str,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[str]:
    """
    Split text into smaller overlapping chunks.

    Attempts to end chunks at word boundaries
    instead of cutting words in half.
    """

    if chunk_size <= 0:
        raise ValueError("Chunk size must be greater than zero.")

    if chunk_overlap < 0:
        raise ValueError("Chunk overlap cannot be negative.")

    if chunk_overlap >= chunk_size:
        raise ValueError(
            "Chunk overlap must be smaller than chunk size."
        )

    text = text.strip()

    if not text:
        return []

    chunks = []
    start = 0
    text_length = len(text)

    while start < text_length:
        end = min(start + chunk_size, text_length)

        # Prefer ending at a word boundary.
        if end < text_length:
            boundary = text.rfind(" ", start, end)

            # Use the boundary only if it is reasonably close
            # to the desired chunk size.
            if boundary > start + chunk_size * 0.7:
                end = boundary

        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        if end >= text_length:
            break

        # Move forward while retaining the configured overlap.
        next_start = max(start + 1, end - chunk_overlap)

        # Avoid starting in the middle of a word.
        while (
            next_start < end
            and text[next_start].isspace() is False
        ):
            next_start += 1

        start = next_start

    return chunks


def chunk_document(
    document_id: str,
    filename: str,
    pages: list[dict[str, Any]],
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    chunk_overlap: int = DEFAULT_CHUNK_OVERLAP,
) -> list[dict[str, Any]]:
    """
    Generate chunks for every page of a PDF.

    Each chunk retains its document ID and page number
    for future source citations.
    """

    document_chunks = []
    global_chunk_index = 0

    for page in pages:
        page_number = page.get("page_number")
        page_text = page.get("text", "")

        if not page_text or not page_text.strip():
            continue

        text_chunks = split_text(
            text=page_text,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )

        for chunk in text_chunks:
            document_chunks.append(
                {
                    "chunk_id": str(uuid4()),
                    "document_id": document_id,
                    "filename": filename,
                    "page_number": page_number,
                    "chunk_index": global_chunk_index,
                    "text": chunk,
                    "character_count": len(chunk),
                }
            )

            global_chunk_index += 1

    return document_chunks
