
import json
from pathlib import Path
from typing import Any


PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = PROJECT_ROOT / "data"

CHUNKS_FILE = DATA_DIR / "chunks.json"


def _read_chunks() -> list[dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    if not CHUNKS_FILE.exists():
        return []

    with CHUNKS_FILE.open("r", encoding="utf-8") as file:
        chunks = json.load(file)

    if not isinstance(chunks, list):
        raise ValueError("Invalid chunk storage format.")

    return chunks


def _write_chunks(chunks: list[dict[str, Any]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    temporary_file = CHUNKS_FILE.with_suffix(".tmp")

    with temporary_file.open("w", encoding="utf-8") as file:
        json.dump(
            chunks,
            file,
            indent=4,
            ensure_ascii=False
        )

    temporary_file.replace(CHUNKS_FILE)


def save_chunks(
    document_id: str,
    new_chunks: list[dict[str, Any]]
) -> int:
    """
    Replace existing chunks for a document
    and save its newly generated chunks.
    """

    existing_chunks = _read_chunks()

    # Remove old chunks belonging to this document.
    existing_chunks = [
        chunk
        for chunk in existing_chunks
        if chunk.get("document_id") != document_id
    ]

    existing_chunks.extend(new_chunks)

    _write_chunks(existing_chunks)

    return len(new_chunks)


def get_all_chunks() -> list[dict[str, Any]]:
    return _read_chunks()


def get_chunks_by_document(
    document_id: str
) -> list[dict[str, Any]]:
    chunks = _read_chunks()

    return [
        chunk
        for chunk in chunks
        if chunk.get("document_id") == document_id
    ]
def delete_chunks_by_document(document_id: str) -> int:
    chunks = _read_chunks()

    updated_chunks = [
        chunk
        for chunk in chunks
        if chunk.get("document_id") != document_id
    ]

    deleted_count = len(chunks) - len(updated_chunks)

    if deleted_count > 0:
        _write_chunks(updated_chunks)

    return deleted_count