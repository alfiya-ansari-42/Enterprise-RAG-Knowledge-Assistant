<div align="center">

# Enterprise RAG Knowledge Assistant

**Ask questions about your company documents and get answers grounded in the source, with page-level citations.**

![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![Qdrant](https://img.shields.io/badge/Vector%20DB-Qdrant-DC244C)
![Sentence Transformers](https://img.shields.io/badge/Embeddings-Sentence%20Transformers-FF9D00)
![OpenAI](https://img.shields.io/badge/LLM-OpenAI-412991?logo=openai&logoColor=white)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-61DAFB?logo=react&logoColor=black)
![JWT](https://img.shields.io/badge/Auth-JWT-000000?logo=jsonwebtokens&logoColor=white)

</div>

---

## The problem

Every company has a pile of PDFs: handbooks, policies, procedures, approval rules. The answer to *"how many quotations do I need for a 25,000-credit purchase?"* is in there somewhere, but finding it means opening the right file, searching the right page, and hoping you read it correctly.

A general-purpose chatbot doesn't help either. It hasn't read *your* documents, so it will either guess or make something up.

**This project solves that with Retrieval-Augmented Generation (RAG).** You upload your PDFs. The system breaks them into small pieces, turns each piece into a vector that captures its meaning, and stores them in a vector database. When you ask a question, it finds the most relevant pieces and gives *only those* to the language model, with strict instructions to answer from them alone and cite where each fact came from.

The result: answers you can trust, because every one of them points back to a page you can check.

In this README I'll walk through the app the way a user experiences it, screen by screen, and explain what the code does at each step. All screenshots use the sample document in [`sample_data/`](sample_data/), a 19-page fictional company handbook for "Northstar".

### Contents

- [The big picture](#the-big-picture)
- [Walkthrough: from login to a cited answer](#walkthrough-from-login-to-a-cited-answer)
  - [1. Welcome screen](#1-welcome-screen)
  - [2. Access PIN and secure sessions](#2-access-pin-and-secure-sessions)
  - [3. The chat home](#3-the-chat-home)
  - [4. Uploading a document](#4-uploading-a-document)
  - [5. What happens during ingestion](#5-what-happens-during-ingestion)
  - [6. The document library](#6-the-document-library)
  - [7. AI topic discovery](#7-ai-topic-discovery)
  - [8. Asking a question](#8-asking-a-question)
  - [9. Following up](#9-following-up)
  - [10. Session analytics](#10-session-analytics)
- [Design decisions](#design-decisions)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [API reference](#api-reference)
- [Running it locally](#running-it-locally)
- [Limitations and future work](#limitations-and-future-work)

---

## The big picture

The system has two pipelines: one runs when you **upload** a document, the other when you **ask** a question.

```mermaid
flowchart TB
    subgraph Ingestion["📥 Ingestion (on upload)"]
        A[PDF upload] --> B[Validate<br/>type, size, PDF header]
        B --> C[Extract text page by page<br/>PyMuPDF]
        C --> D[Split into overlapping chunks<br/>1000 chars, 150 overlap]
        D --> E[Embed each chunk<br/>all-MiniLM-L6-v2, 384 dims]
        E --> F[(Qdrant<br/>vector database)]
        C --> T[AI topic discovery<br/>OpenAI]
    end

    subgraph Query["💬 Question answering"]
        Q[User question] --> QE[Embed the question]
        QE --> S[Find the top 5 most similar chunks<br/>cosine similarity ≥ 0.30]
        F --> S
        S --> L[OpenAI answers using<br/>ONLY those chunks]
        L --> V[Validate cited sources<br/>and follow-up questions]
        V --> R[Answer + page citations<br/>+ related questions]
    end
```

The backend is **FastAPI**. Each step is a small service in `backend/app/services/`. The frontend is **React + TypeScript**, built with Vite.

Now let's follow a user through the app.

---

## Walkthrough: from login to a cited answer

### 1. Welcome screen

When you open the app, it asks for your name. The sidebar is already visible, with three areas: **Chat**, **Documents** and **Analytics**.

![Welcome screen](docs/screenshots/01-welcome.png)

![Entering a name](docs/screenshots/02-enter-name.png)

**Behind the scenes:** the name only personalises the interface ("Hello, Alfiya Ansari!"). It's kept in the browser's `sessionStorage`, so it lasts for the browser session and is gone when the tab closes. Real access control happens in the next step.

---

### 2. Access PIN and secure sessions

Company documents shouldn't be open to anyone who finds the URL, so the app asks for a shared **access PIN**.

![Access PIN screen](docs/screenshots/03-access-pin.png)

![PIN entered](docs/screenshots/04-pin-entered.png)

**Behind the scenes:** this is a small but complete authentication flow.

1. The frontend sends the PIN to `POST /api/v1/auth/verify-pin` (`api/routes/auth.py`).
2. The backend compares it with `ACCESS_PIN` from `.env` using `secrets.compare_digest`, a constant-time comparison, so the response time doesn't leak how many characters were right.
3. If it matches, `core/security.py` creates a signed **JWT** (HS256) that expires after `SESSION_EXPIRY_HOURS` (12 by default):

```python
payload = {"sub": "authorized_user", "exp": expires_at}
token = jwt.encode(payload, settings.session_secret_key, algorithm="HS256")
```

4. The frontend stores the token in `sessionStorage` and sends it as `Authorization: Bearer <token>` with every request.

On the server, protection is applied **per router** in `main.py`, so no endpoint can accidentally be left open:

```python
app.include_router(documents.router, prefix="/api/v1/documents",
                   dependencies=[Depends(get_current_user)])
app.include_router(chat.router, prefix="/api/v1/chat",
                   dependencies=[Depends(get_current_user)])
```

Only `/auth` and `/health` are public. If a token is missing, invalid or expired, the API returns `401`, and the frontend clears the session and asks for the PIN again.

---

### 3. The chat home

After logging in, you land on the chat. It greets you by name and offers a few example questions to start with. The **Connected** badge in the top right shows that the backend is reachable.

![Chat home](docs/screenshots/05-chat-home.png)

**Behind the scenes:** the badge comes from a call to the public `GET /api/v1/health` endpoint when the app loads.

The chat can't answer anything useful yet, though, because the knowledge base is empty. So let's add a document.

---

### 4. Uploading a document

The **Documents** page has a drag-and-drop area for PDFs (up to 20 MB) and a library of everything uploaded so far. It's empty for now.

![Documents page, empty](docs/screenshots/06-documents-empty.png)

After you upload the Northstar handbook, the app confirms the result: 19 pages, 30,784 characters extracted, and text found on all 19 pages.

![Document processed](docs/screenshots/07-document-processed.png)

That confirmation hides most of the interesting work. Here's what happened in those few seconds.

---

### 5. What happens during ingestion

`POST /api/v1/documents/upload` (`api/routes/documents.py`) runs the whole ingestion pipeline.

**Step 1: validation.** Before any processing, the file is checked four ways: it has a filename, it ends in `.pdf`, it's under 20 MB, and its first bytes are really `%PDF-`. That last check catches files that were renamed to `.pdf` but are something else.

**Step 2: text extraction.** `pdf_service.py` uses **PyMuPDF** to read the text **page by page** and keeps each page number. This is what makes page-level citations possible later. Password-protected PDFs are rejected with a clear message.

**Step 3: chunking.** A whole page is too much to send to the model, and too broad to match a specific question. So `chunking_service.py` splits each page into chunks of about **1,000 characters**, with a **150-character overlap** between neighbours:

```python
DEFAULT_CHUNK_SIZE = 1000
DEFAULT_CHUNK_OVERLAP = 150
```

The overlap means a sentence that crosses a chunk boundary still appears whole in at least one chunk. The splitter also prefers to cut at a space, so words aren't broken in half. Every chunk keeps its `document_id`, `filename` and `page_number`.

**Step 4: embeddings.** `embedding_service.py` turns each chunk into a list of 384 numbers using the **`all-MiniLM-L6-v2`** sentence-transformer model. Texts with similar *meaning* end up with similar vectors, even if they use different words. The model runs **locally**, so creating embeddings costs nothing and document text isn't sent anywhere for this step. The vectors are normalised, so cosine similarity works directly.

**Step 5: storage.** Three things are saved:
- the vectors and their metadata in **Qdrant** (`vector_store.py`), running in embedded mode and stored on disk in `data/qdrant_storage/`, so no separate database server is needed,
- the chunk text in `data/chunks.json`, and
- the document's details (pages, size, topics, upload time) in `data/documents.json`.

**If anything fails, nothing is left half-saved.** The upload route wraps storage in a rollback: if writing to Qdrant fails, it deletes the vectors, chunks, metadata and saved PDF again. You never end up with a document that appears in the library but can't be searched.

---

### 6. The document library

The library now shows the Northstar handbook with its size, page count, character count, the number of **AI topics** found, and its status.

![Document library](docs/screenshots/08-document-library.png)

**Delete** removes the document *everywhere*: its vectors in Qdrant, its chunks, its metadata and the stored PDF. This way, deleted documents can never show up in an answer.

**Explore Topics** opens something extra that was prepared during upload.

---

### 7. AI topic discovery

A new user often doesn't know what's *in* a document, so they don't know what to ask. Topic discovery solves that: during upload, the app asks the AI to summarise the document and map out its main subjects.

![AI topic discovery](docs/screenshots/09-ai-topic-discovery.png)

For the Northstar handbook it found **12 topics**, from procurement to IT support to information security. Each has a short description and the **pages** where it's covered. Expanding a topic with **+** shows suggested questions, and clicking one sends it straight to the chat.

**Behind the scenes:** `topic_discovery_service.py` sends the extracted text (up to 100,000 characters) to OpenAI with a strict **JSON schema**: a `document_summary`, plus a list of topics, each with a `title`, `description`, `page_numbers` and `suggested_questions`. The result is cleaned up (page numbers checked against the real document, duplicate questions removed, at most 12 topics) and saved with the document's metadata.

This step is deliberately **separate from the RAG pipeline**. If topic discovery fails, for example because of an API timeout, the upload still succeeds and the document is still fully searchable. Only the topic panel is missing.

---

### 8. Asking a question

Now the real test. A realistic question, with three parts:

> *A department wants to purchase equipment worth 25,000 credits. How many quotations are required, who must approve the purchase, and what documentation must be maintained?*

![Grounded answer with sources](docs/screenshots/10-grounded-answer.png)

The answer covers all three parts: at least 3 written quotations, approval from the department head and the Procurement Manager, and the full list of documents to keep. Below it are the **sources**, pages 10, 11 and 17 of the handbook, and three **related questions** to explore next.

**Behind the scenes:** this is the core of RAG. The request goes to `POST /api/v1/chat/ask` (`api/routes/chat.py`).

**Retrieval** (`retrieval_service.py`). The question is embedded with the same model as the chunks, and Qdrant returns the **top 5** most similar chunks. Any chunk with a cosine similarity below **0.30** is dropped, so weakly related text never reaches the model:

```python
query_embedding = generate_embedding(query.strip())
results = search_similar_chunks(query_embedding=query_embedding, limit=top_k)
relevant_results = [c for c in results if c["score"] >= min_similarity_score]
```

If *no* chunk passes, the system says it couldn't find the information, without calling the language model at all.

**Generation** (`llm_service.py`). Each remaining chunk is labelled with a source ID (`S1`, `S2`, ...) and sent to OpenAI with strict rules. A few of them:

```text
1. Never invent facts or use outside knowledge.
3. If the answer is not supported, set answerable to false.
6. Include only source IDs that directly support the answer.
8. Never invent source IDs.
```

The response must follow a **JSON schema** with four fields: `answerable`, `answer`, `source_ids` and `related_questions`.

**Verification.** The code doesn't simply trust the model's output:
- Every returned source ID is checked against the IDs that were actually sent. Invented IDs are discarded.
- Only the chunks the model *cited* become sources in the answer, not all five that were retrieved. That's why this answer shows 3 sources, not 5.
- Sources are de-duplicated by file and page.
- Related questions are cleaned: empty ones, duplicates, and repeats of the original question are removed, with at most 3 kept.

So the page numbers under each answer aren't decoration. They're the actual passages the answer was built from.

---

### 9. Following up

Clicking a related question asks it immediately. Here, *"When should the purchase order be issued in relation to supplier work?"*:

![Follow-up question](docs/screenshots/11-follow-up-question.png)

The answer is short and exact (before work begins, except in an approved emergency), and it cites a single page. Each follow-up runs the full retrieval and generation pipeline again, so the user can move through a whole policy area one click at a time.

---

### 10. Session analytics

The **Analytics** page summarises the current session: conversations started, questions asked, source references returned, and the backend status.

![Analytics](docs/screenshots/12-analytics.png)

These numbers are calculated in the browser from the current session. As the page itself notes, persistent analytics and retrieval evaluation would be a next step.

---

## Design decisions

- **Grounded by design, and verified in code.** The prompt tells the model to use only the given context, and the code then checks its citations and removes anything invalid. The answer is never more trustworthy than the checks behind it.
- **A similarity threshold before the LLM.** Chunks below 0.30 cosine similarity are dropped, and if nothing is relevant, the model isn't called at all. This reduces both hallucinations and API costs.
- **Page-aware chunking.** Chunks never span pages, so every citation points to one specific page.
- **Local embeddings.** `all-MiniLM-L6-v2` runs on your machine: free, fast, and document text isn't sent to a third party for indexing. Only the few chunks needed for an answer are sent to OpenAI.
- **Embedded vector database.** Qdrant runs inside the Python process and stores data on disk, so there's no extra server to install.
- **Consistent writes and deletes.** Uploads roll back on failure, and deletes clean up vectors, chunks, metadata and the file together.
- **Optional features fail safely.** Topic discovery can fail without breaking the upload.
- **Simple but real authentication.** A shared PIN, a constant-time comparison, signed and expiring JWTs, and protection applied at the router level.

---

## Tech stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic Settings |
| **PDF processing** | PyMuPDF |
| **Embeddings** | sentence-transformers (`all-MiniLM-L6-v2`), PyTorch |
| **Vector database** | Qdrant (embedded, on-disk) |
| **LLM** | OpenAI API with JSON-schema structured outputs |
| **Authentication** | Shared PIN + JWT (PyJWT) |
| **Frontend** | React 19, TypeScript, Vite |

---

## Project structure

```
Enterprise-RAG-Knowledge-Assistant/
├── backend/
│   ├── app/
│   │   ├── main.py                        # FastAPI app, CORS, router registration and protection
│   │   ├── core/
│   │   │   ├── config.py                  # Settings loaded from backend/.env
│   │   │   └── security.py                # JWT creation and validation
│   │   ├── api/routes/
│   │   │   ├── auth.py                    # POST /auth/verify-pin
│   │   │   ├── health.py                  # GET  /health
│   │   │   ├── documents.py               # Upload, list, details, delete
│   │   │   └── chat.py                    # POST /chat/ask
│   │   └── services/
│   │       ├── pdf_service.py             # Page-by-page text extraction
│   │       ├── chunking_service.py        # Overlapping, page-aware chunks
│   │       ├── embedding_service.py       # Sentence-transformer embeddings
│   │       ├── vector_store.py            # Qdrant storage, search and delete
│   │       ├── retrieval_service.py       # Top-K search with similarity threshold
│   │       ├── llm_service.py             # Grounded answers and source checks
│   │       ├── topic_discovery_service.py # AI document summary and topics
│   │       ├── document_service.py        # Document metadata (documents.json)
│   │       └── chunk_store.py             # Chunk text (chunks.json)
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx                        # Login flow, chat, navigation, analytics
│   │   ├── components/
│   │   │   ├── chat/ChatWindow.tsx
│   │   │   └── documents/                 # FileUploader, DocumentLibrary (with topics)
│   │   ├── services/                      # API calls (health, chat, documents)
│   │   └── styles/global.css
│   ├── package.json
│   └── .env.example
│
├── docs/screenshots/                      # Images used in this README
├── sample_data/
│   └── Northstar_Complete_Fictional_Company_Knowledge_Base.pdf
└── README.md
```

The `data/` and `backend/data/` folders (vector database, chunks, metadata and uploaded PDFs) are created automatically on the first upload and are not tracked in Git.

---

## API reference

Interactive docs are available at **http://localhost:8000/docs** while the backend is running. 🔒 marks endpoints that need a Bearer token.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | API status |
| `GET` | `/api/v1/health` | Health check |
| `POST` | `/api/v1/auth/verify-pin` | Check the access PIN, returns a JWT |
| `POST` 🔒 | `/api/v1/documents/upload` | Upload and index a PDF |
| `GET` 🔒 | `/api/v1/documents/` | List all documents |
| `GET` 🔒 | `/api/v1/documents/{document_id}` | Document details, including topics |
| `DELETE` 🔒 | `/api/v1/documents/{document_id}` | Delete a document and all its data |
| `POST` 🔒 | `/api/v1/chat/ask` | Ask a question (`question`, optional `top_k`, 1–20) |

---

## Running it locally

**Prerequisites:** Python 3.11+, Node.js 20+, and an OpenAI API key.

**1. Clone**

```bash
git clone https://github.com/alfiya-ansari-42/Enterprise-RAG-Knowledge-Assistant.git
cd Enterprise-RAG-Knowledge-Assistant
```

**2. Backend**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `backend/.env`:

```env
OPENAI_API_KEY=your-openai-api-key-here
OPENAI_MODEL=gpt-6-luna
ACCESS_PIN=choose-a-pin
SESSION_SECRET_KEY=a-long-random-string
SESSION_EXPIRY_HOURS=12
```

You can generate a secure secret with `python3 -c "import secrets; print(secrets.token_hex(32))"`.

Start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

> The first start takes a little longer: the embedding model (about 90 MB) is downloaded once and cached.

**3. Frontend** (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**, enter your name and the PIN from your `.env`, go to **Documents**, and upload `sample_data/Northstar_Complete_Fictional_Company_Knowledge_Base.pdf`. Then try the question from the walkthrough.

> The backend accepts requests from `http://localhost:5173`. If the backend runs somewhere other than `http://localhost:8000`, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL`.

---

## Limitations and future work

- **PDFs with selectable text only.** Scanned PDFs (images of text) would need OCR.
- **Single shared PIN.** There are no individual user accounts or per-user document permissions yet.
- **JSON files for metadata.** Fine for a local project. A production version would use a proper database.
- **Fixed retrieval settings.** Top-K and the 0.30 threshold are a sensible starting point, but should be tuned with a retrieval evaluation set.
- **Session-only analytics.** Usage statistics aren't stored yet.
- **Local deployment.** CORS and URLs are set up for `localhost`. Deploying it would need production configuration.

---

<div align="center">

**Enterprise RAG Knowledge Assistant**: answers you can trace back to the page.

</div>
