
import json
from typing import Any

from openai import OpenAI

from app.core.config import settings


# =========================================================
# OPENAI CLIENT
# =========================================================

client = OpenAI(
    api_key=settings.openai_api_key
)


# =========================================================
# GENERATE GROUNDED RAG RESPONSE
# =========================================================

def generate_grounded_response(
    question: str,
    retrieved_chunks: list[dict[str, Any]]
) -> dict[str, Any]:
    """
    Generate a grounded answer and related follow-up questions.

    Returns:
        {
            "answerable": bool,
            "answer": str,
            "source_ids": list[str],
            "related_questions": list[str]
        }
    """

    # -----------------------------------------------------
    # 1. Validate input
    # -----------------------------------------------------

    if not question or not question.strip():
        raise ValueError("Question cannot be empty.")

    if not isinstance(retrieved_chunks, list):
        raise ValueError("Retrieved chunks must be a list.")

    if not retrieved_chunks:
        return {
            "answerable": False,
            "answer": (
                "I couldn't find relevant information in the "
                "uploaded documents to answer your question."
            ),
            "source_ids": [],
            "related_questions": []
        }

    # -----------------------------------------------------
    # 2. Prepare document context
    # -----------------------------------------------------

    context_parts = []

    for index, chunk in enumerate(retrieved_chunks, start=1):

        if not isinstance(chunk, dict):
            continue

        chunk_text = str(chunk.get("text", "")).strip()

        if not chunk_text:
            continue

        source_id = f"S{index}"

        context_parts.append(
            f"""
Source ID: {source_id}
Filename: {chunk.get('filename', 'Unknown')}
Page: {chunk.get('page_number', 'Unknown')}

Content:
{chunk_text}
"""
        )

    if not context_parts:
        return {
            "answerable": False,
            "answer": (
                "I couldn't find relevant text in the retrieved "
                "document chunks to answer your question."
            ),
            "source_ids": [],
            "related_questions": []
        }

    context = "\n\n".join(context_parts)

    # -----------------------------------------------------
    # 3. Define system instructions
    # -----------------------------------------------------

    instructions = """
You are an Enterprise RAG Knowledge Assistant.

Your task is to answer the user's question using ONLY
the supplied document context.

STRICT ANSWERING RULES:

1. Never invent facts or use outside knowledge.
2. Determine whether the supplied context directly supports
   an answer to the user's question.
3. If the answer is not supported, set answerable to false.
4. If answerable is false, return an appropriate message,
   empty source_ids and empty related_questions.
5. If answerable is true, provide a clear and concise answer.
6. Include only source IDs that directly support the answer.
7. Do not include irrelevant sources.
8. Never invent source IDs.
9. Do not include source citations in the answer text.
10. If multiple chunks support the answer, include all
    relevant source IDs.
11. Do not make assumptions when document information is
    incomplete or ambiguous.

RELATED QUESTION RULES:

12. Generate exactly 3 useful follow-up questions when
    sufficient document context is available.
13. Base suggestions on the user's question, your answer
    and the supplied document context.
14. Suggestions must explore related information that
    users may naturally want to know next.
15. Every suggested question must be answerable using
    the supplied document context.
16. Do not repeat the original question.
17. Avoid questions that are almost identical to each other.
18. Write suggestions as natural, concise questions.
19. Do not provide answers to the suggested questions.
20. If the answer is unsupported, return an empty
    related_questions list.
"""

    # -----------------------------------------------------
    # 4. Define strict JSON schema
    # -----------------------------------------------------

    response_schema = {
        "type": "object",
        "properties": {
            "answerable": {
                "type": "boolean"
            },
            "answer": {
                "type": "string"
            },
            "source_ids": {
                "type": "array",
                "items": {
                    "type": "string"
                }
            },
            "related_questions": {
                "type": "array",
                "items": {
                    "type": "string"
                }
            }
        },
        "required": [
            "answerable",
            "answer",
            "source_ids",
            "related_questions"
        ],
        "additionalProperties": False
    }

    # -----------------------------------------------------
    # 5. Generate response using OpenAI Responses API
    # -----------------------------------------------------

    try:
        response = client.responses.create(
            model=settings.openai_model,
            instructions=instructions,
            input=f"""
DOCUMENT CONTEXT:

{context}

USER QUESTION:

{question.strip()}
""",
            text={
                "format": {
                    "type": "json_schema",
                    "name": "grounded_rag_response",
                    "strict": True,
                    "schema": response_schema
                }
            }
        )

    except Exception as error:
        raise RuntimeError(
            f"Failed to generate the RAG response: {str(error)}"
        ) from error

    # -----------------------------------------------------
    # 6. Extract model response
    # -----------------------------------------------------

    output_text = response.output_text

    if not output_text:
        raise RuntimeError(
            "The LLM returned an empty response."
        )

    # -----------------------------------------------------
    # 7. Parse structured JSON response
    # -----------------------------------------------------

    try:
        result = json.loads(output_text)

    except json.JSONDecodeError as error:
        raise RuntimeError(
            "The LLM returned an invalid structured response."
        ) from error

    if not isinstance(result, dict):
        raise RuntimeError(
            "The LLM response must be a JSON object."
        )

    # -----------------------------------------------------
    # 8. Validate response fields
    # -----------------------------------------------------

    answerable = result.get("answerable")
    answer = result.get("answer")
    source_ids = result.get("source_ids")
    related_questions = result.get("related_questions")

    if not isinstance(answerable, bool):
        raise RuntimeError("Invalid answerable value returned by the LLM.")

    if not isinstance(answer, str):
        raise RuntimeError("Invalid answer returned by the LLM.")

    if not isinstance(source_ids, list):
        raise RuntimeError("Invalid source_ids returned by the LLM.")

    if not isinstance(related_questions, list):
        raise RuntimeError(
            "Invalid related_questions returned by the LLM."
        )

    answer = answer.strip()

    # -----------------------------------------------------
    # 9. Validate source IDs
    # -----------------------------------------------------

    valid_source_ids = {
        f"S{index}"
        for index, chunk in enumerate(
            retrieved_chunks,
            start=1
        )
        if isinstance(chunk, dict)
        and str(chunk.get("text", "")).strip()
    }

    verified_source_ids = [
        source_id
        for source_id in source_ids
        if isinstance(source_id, str)
        and source_id in valid_source_ids
    ]

    verified_source_ids = list(
        dict.fromkeys(verified_source_ids)
    )

    # -----------------------------------------------------
    # 10. Validate related questions
    # -----------------------------------------------------

    verified_related_questions = []

    for suggested_question in related_questions:

        if not isinstance(suggested_question, str):
            continue

        suggested_question = suggested_question.strip()

        if not suggested_question:
            continue

        if suggested_question.casefold() == question.strip().casefold():
            continue

        if suggested_question.casefold() not in [
            item.casefold()
            for item in verified_related_questions
        ]:
            verified_related_questions.append(suggested_question)

        if len(verified_related_questions) == 3:
            break

    # -----------------------------------------------------
    # 11. Prevent unsupported answers
    # -----------------------------------------------------

    if not answerable or not verified_source_ids:

        return {
            "answerable": False,
            "answer": (
                answer
                if answer
                else (
                    "I couldn't find relevant information in the "
                    "uploaded documents to answer your question."
                )
            ),
            "source_ids": [],
            "related_questions": []
        }

    # -----------------------------------------------------
    # 12. Return verified response
    # -----------------------------------------------------

    return {
        "answerable": True,
        "answer": answer,
        "source_ids": verified_source_ids,
        "related_questions": verified_related_questions
    }
