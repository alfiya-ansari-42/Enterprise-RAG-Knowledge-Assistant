import json
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = PROJECT_ROOT / "data"
METADATA_FILE = DATA_DIR / "documents.json"


def _read_documents() -> list[dict[str, Any]]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    if not METADATA_FILE.exists():
        return []

    with METADATA_FILE.open("r", encoding="utf-8") as file:
        documents = json.load(file)

    if not isinstance(documents, list):
        raise ValueError("Invalid document metadata format.")

    return documents


def _write_documents(documents: list[dict[str, Any]]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    temporary_file = METADATA_FILE.with_suffix(".tmp")

    with temporary_file.open("w", encoding="utf-8") as file:
        json.dump(documents, file, indent=4, ensure_ascii=False)

    temporary_file.replace(METADATA_FILE)


def save_document(metadata: dict[str, Any]) -> dict[str, Any]:
    documents = _read_documents()
    documents.append(metadata)
    _write_documents(documents)

    return metadata


def get_all_documents() -> list[dict[str, Any]]:
    return _read_documents()


def get_document_by_id(
    document_id: str
) -> dict[str, Any] | None:

    documents = _read_documents()

    for document in documents:
        if document.get("document_id") == document_id:
            return document

    return None
def delete_document(document_id: str) -> bool:
    documents = _read_documents()

    updated_documents = [
        document
        for document in documents
        if document.get("document_id") != document_id
    ]

    if len(updated_documents) == len(documents):
        return False

    _write_documents(updated_documents)
    return True