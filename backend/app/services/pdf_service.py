
import pymupdf


def extract_pdf_content(file_bytes: bytes) -> dict:
    """
    Extract text from a PDF, preserving page-level information.
    """

    try:
        pdf = pymupdf.open(stream=file_bytes, filetype="pdf")

        if pdf.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported.")

        pages = []

        for page_number, page in enumerate(pdf, start=1):
            text = page.get_text("text").strip()

            pages.append({
                "page_number": page_number,
                "text": text,
                "character_count": len(text)
            })

        result = {
            "page_count": len(pdf),
            "pages": pages,
            "total_characters": sum(
                page["character_count"] for page in pages
            )
        }

        pdf.close()
        return result

    except ValueError:
        raise

    except Exception as exc:
        raise ValueError(f"Unable to process PDF: {exc}") from exc
