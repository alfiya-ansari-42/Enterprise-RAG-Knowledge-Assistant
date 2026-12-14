
import json
import logging
import re
from typing import Any

from openai import OpenAI

from app.core.config import settings


logger = logging.getLogger(__name__)

client = OpenAI(api_key=settings.openai_api_key)


TOPIC_DISCOVERY_SCHEMA = {
    "type": "object",
    "properties": {
        "document_summary": {
            "type": "string",
        },
        "topics": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "description": {"type": "string"},
                    "page_numbers": {
                        "type": "array",
                        "items": {"type": "integer"},
                    },
                    "suggested_questions": {
                        "type": "array",
                        "items": {"type": "string"},
                    },
                },
                "required": [
                    "title",
                    "description",
                    "page_numbers",
                    "suggested_questions",
                ],
                "additionalProperties": False,
            },
        },
    },
    "required": ["document_summary", "topics"],
    "additionalProperties": False,
}


SYSTEM_PROMPT = """
You are an expert document analysis assistant for an enterprise
knowledge-base application.

Analyse the supplied PDF text and identify the meaningful
information that a reader can retrieve from the document.

IMPORTANT RULES:

1. Identify between 3 and 12 meaningful topics when the document
   contains enough information to support them.
2. Do not force topics when the document does not contain enough
   information.
3. Give every topic a concise, descriptive title.
4. Write a useful description of the information covered.
5. Generate 3 to 5 specific questions for each topic.
6. Every suggested question must be answerable using the document.
7. Include only page numbers where the topic is actually discussed.
8. Use the page numbers explicitly provided in the input.
9. Never invent dates, names, policies, fees, or other facts.
10. Merge closely related topics instead of creating duplicates.
11. Use the same language as the document.
12. The summary must describe the document as a whole.
13. If the document is unreadable or contains no meaningful
    information, return an empty topics array.

Return only the requested structured data.
"""


def _prepare_document_content(
    pages: list[dict[str, Any]],
) -> tuple[str, set[int]]:
    """Prepare extracted page text while retaining page references."""

    page_sections: list[str] = []
    valid_page_numbers: set[int] = set()

    for index, page in enumerate(pages, start=1):
        if not isinstance(page, dict):
            continue

        raw_page_number = page.get("page_number", index)

        try:
            page_number = int(raw_page_number)
        except (TypeError, ValueError):
            page_number = index

        if page_number <= 0:
            page_number = index

        page_text = str(page.get("text") or "").strip()

        if not page_text:
            continue

        valid_page_numbers.add(page_number)

        page_sections.append(
            f"--- PAGE {page_number} ---\n{page_text}"
        )

    if not page_sections:
        raise ValueError(
            "The uploaded PDF does not contain extractable text."
        )

    # Keep page boundaries and avoid cutting a page in half.
    max_characters = 100_000
    selected_sections: list[str] = []
    total_characters = 0

    for section in page_sections:
        if total_characters + len(section) > max_characters:
            remaining = max_characters - total_characters

            if remaining > 500:
                selected_sections.append(section[:remaining])

            break

        selected_sections.append(section)
        total_characters += len(section)

    return "\n\n".join(selected_sections), valid_page_numbers


def _normalize_question(question: str) -> str:
    """Normalize question text for duplicate detection."""

    return re.sub(
        r"\s+",
        " ",
        question.strip().lower(),
    )


def _normalize_topics(
    raw_topics: list[Any],
    valid_page_numbers: set[int],
) -> list[dict[str, Any]]:
    """Validate, normalize, and remove duplicate topics."""

    normalized_topics: list[dict[str, Any]] = []
    seen_titles: set[str] = set()

    for topic in raw_topics:
        if not isinstance(topic, dict):
            continue

        title = str(topic.get("title") or "").strip()
        description = str(
            topic.get("description") or ""
        ).strip()

        if not title or not description:
            continue

        title_key = re.sub(
            r"\s+",
            " ",
            title.lower(),
        )

        if title_key in seen_titles:
            continue

        seen_titles.add(title_key)

        raw_pages = topic.get("page_numbers", [])
        topic_pages: set[int] = set()

        if isinstance(raw_pages, list):
            for page_number in raw_pages:
                if isinstance(page_number, bool):
                    continue

                try:
                    number = int(page_number)
                except (TypeError, ValueError):
                    continue

                if number in valid_page_numbers:
                    topic_pages.add(number)

        raw_questions = topic.get(
            "suggested_questions",
            [],
        )

        valid_questions: list[str] = []
        seen_questions: set[str] = set()

        if isinstance(raw_questions, list):
            for question in raw_questions:
                if not isinstance(question, str):
                    continue

                question = question.strip()

                if not question:
                    continue

                question_key = _normalize_question(question)

                if question_key in seen_questions:
                    continue

                seen_questions.add(question_key)
                valid_questions.append(question)

                if len(valid_questions) == 5:
                    break

        if not valid_questions:
            continue

        normalized_topics.append(
            {
                "topic_id": f"topic_{len(normalized_topics) + 1}",
                "title": title,
                "description": description,
                "page_numbers": sorted(topic_pages),
                "suggested_questions": valid_questions,
            }
        )

    return normalized_topics[:12]


def discover_document_topics(
    pages: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Discover document topics, generate a summary, and create
    suggested questions grounded in the extracted PDF text.

    Args:
        pages:
            List of dictionaries containing page_number and text.

    Returns:
        Dictionary containing:
            document_summary
            topics
            total_topics
    """

    if not pages:
        raise ValueError(
            "No extracted PDF content was provided."
        )

    document_content, valid_page_numbers = (
        _prepare_document_content(pages)
    )

    user_prompt = f"""
Analyse the following extracted PDF content.

The page labels are important. Use them when assigning
page references to each discovered topic.

DOCUMENT CONTENT:

{document_content}
"""

    try:
        response = client.responses.create(
            model=settings.openai_model,
            instructions=SYSTEM_PROMPT,
            input=user_prompt,
            text={
                "format": {
                    "type": "json_schema",
                    "name": "document_topic_discovery",
                    "strict": True,
                    "schema": TOPIC_DISCOVERY_SCHEMA,
                }
            },
        )

        response_text = response.output_text

        if not response_text:
            raise ValueError(
                "The AI returned an empty topic discovery response."
            )

        result = json.loads(response_text)

        if not isinstance(result, dict):
            raise ValueError(
                "The AI returned an invalid response structure."
            )

        raw_topics = result.get("topics", [])

        if not isinstance(raw_topics, list):
            raise ValueError(
                "The AI response does not contain a valid topics list."
            )

        topics = _normalize_topics(
            raw_topics,
            valid_page_numbers,
        )

        document_summary = str(
            result.get("document_summary") or ""
        ).strip()

        logger.info(
            "Topic discovery completed: %s topics generated.",
            len(topics),
        )

        return {
            "document_summary": document_summary,
            "topics": topics,
            "total_topics": len(topics),
        }

    except Exception as error:
        logger.exception(
            "Document topic discovery failed."
        )

        raise RuntimeError(
            f"Document topic discovery failed: {error}"
        ) from error
