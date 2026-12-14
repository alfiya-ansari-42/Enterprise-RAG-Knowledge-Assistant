<div align="center">

# Enterprise RAG Knowledge Assistant

**An AI-powered knowledge assistant that turns company documents into searchable, source-backed answers.**

Created by **Alfiya Ansari**  
[GitHub Profile](https://github.com/alfiya-ansari-42)

![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/Frontend-React%2019-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6?logo=typescript&logoColor=white)
![RAG](https://img.shields.io/badge/AI-Retrieval%20Augmented%20Generation-6C5CE7)
![Qdrant](https://img.shields.io/badge/Vector%20Database-Qdrant-DC382D)
![OpenAI](https://img.shields.io/badge/LLM-OpenAI-412991?logo=openai&logoColor=white)

</div>

---

## Project overview

Enterprise RAG Knowledge Assistant is an AI-powered application that allows users to upload company documents, explore their contents, and ask questions in natural language.

Instead of searching through long PDF files manually, users can ask questions and receive answers grounded in relevant document passages. Each answer includes source references and page numbers, making it easier to verify the information.

The application combines **Retrieval-Augmented Generation (RAG)**, semantic search, vector storage, document processing, and a conversational interface.

### What the application offers

- **Document upload:** Upload PDF knowledge-base documents through a simple interface.
- **Document processing:** Extract text page by page and prepare it for semantic search.
- **Semantic retrieval:** Find document passages based on meaning rather than exact keyword matches.
- **Grounded AI answers:** Generate answers using retrieved document context.
- **Page-level citations:** See which document pages support an answer.
- **AI topic discovery:** Explore the main subjects in an uploaded document and use suggested questions.
- **Follow-up questions:** Continue exploring a topic through related questions.
- **Session analytics:** View activity and source-reference statistics for the current session.
- **PIN-based access:** Protect application features with a shared access PIN and expiring sessions.

This repository includes a fictional 19-page company handbook for **Northstar**, which is used in the screenshots and walkthrough.

---

## Contents

- [The big picture](#the-big-picture)
- [Application walkthrough](#application-walkthrough)
  - [1. Welcome screen](#1-welcome-screen)
  - [2. Access PIN](#2-access-pin)
  - [3. Chat home](#3-chat-home)
  - [4. Uploading documents](#4-uploading-documents)
  - [5. Document processing](#5-document-processing)
  - [6. Document library](#6-document-library)
  - [7. AI topic discovery](#7-ai-topic-discovery)
  - [8. Asking questions and viewing sources](#8-asking-questions-and-viewing-sources)
  - [9. Follow-up questions](#9-follow-up-questions)
  - [10. Session analytics](#10-session-analytics)
- [How the RAG workflow works](#how-the-rag-workflow-works)
- [Technology stack](#technology-stack)
- [Project structure and file descriptions](#project-structure-and-file-descriptions)
- [API reference](#api-reference)
- [Run locally](#run-locally)
- [Data handling and security](#data-handling-and-security)
- [Limitations and future improvements](#limitations-and-future-improvements)
- [Author](#author)

---

## The big picture

The application has two main workflows: **document ingestion** and **question answering**.

```mermaid
flowchart LR
    subgraph Ingestion["Document ingestion"]
        direction TB
        A[Upload PDF] --> B[Validate document]
        B --> C[Extract text page by page]
        C --> D[Split text into overlapping chunks]
        D --> E[Generate semantic embeddings]
        E --> F[(Qdrant vector database)]
        C --> G[AI topic discovery]
        G --> H[Save document topics]
    end

    subgraph QA["Question answering"]
        direction TB
        Q[User asks a question] --> QE[Generate question embedding]
        QE --> R[Retrieve relevant document chunks]
        R --> V[Apply relevance threshold]
        V --> L[Generate answer using retrieved context]
        L --> S[Validate source references]
        S --> O[Answer with page citations and related questions]
    end

    F --> R
```

The project is organised into two main applications:

- **Backend:** A FastAPI application responsible for document processing, embeddings, vector search, retrieval, AI responses, authentication, and API endpoints.
- **Frontend:** A React and TypeScript application that provides the user interface for authentication, document management, chat, and analytics.

The central principle is simple: **retrieve relevant document evidence first, then ask the language model to answer from that evidence.**

---

## Application walkthrough

The following walkthrough follows the same order as the screenshots included in this repository. All screenshots are preserved in `docs/screenshots/`.

### 1. Welcome screen

When users open the application, they are welcomed and asked to enter their name. The interface introduces the assistant and provides navigation to the main application areas.

![Welcome screen](docs/screenshots/01-welcome.png)

![Entering a name](docs/screenshots/02-enter-name.png)

The name personalises the interface for the current browser session. Access to the protected application features is handled separately through the PIN authentication step.

### 2. Access PIN

The application uses a shared access PIN before users can access protected features.

![Access PIN screen](docs/screenshots/03-access-pin.png)

![PIN entered](docs/screenshots/04-pin-entered.png)

After successful verification, the backend issues a signed session token. The frontend uses this token when communicating with protected API endpoints. Sessions expire according to the configured duration.

### 3. Chat home

After authentication, users arrive at the chat interface. It provides a conversational starting point and example questions to help users understand how to interact with the knowledge assistant.

![Chat home](docs/screenshots/05-chat-home.png)

The application also displays the backend connection status. Users can move between Chat, Documents, and Analytics from the navigation area.

### 4. Uploading documents

The Documents area allows users to upload PDF files using a drag-and-drop interface or file selection.

![Documents page before upload](docs/screenshots/06-documents-empty.png)

The application validates the uploaded file before processing it. The current implementation supports PDF files up to 20 MB.

### 5. Document processing

After upload, the application extracts the document's text and prepares it for semantic retrieval.

![Document processed](docs/screenshots/07-document-processed.png)

The confirmation screen displays information about the processed document, including its page count and extracted text details.

Behind the scenes, the document passes through several stages:

1. PDF validation.
2. Page-by-page text extraction.
3. Text chunking with overlapping sections.
4. Semantic embedding generation.
5. Vector storage in Qdrant.
6. Document metadata and chunk storage.
7. AI-powered topic discovery.

Each text chunk retains document and page information so that retrieved passages can later be connected to their original source.

### 6. Document library

Uploaded documents appear in the Document Library with details such as file size, page count, extracted text information, discovered topics, and processing status.

![Document library](docs/screenshots/08-document-library.png)

Users can explore the topics discovered for a document or delete a document. Deletion removes the document's associated stored information so that it is no longer available for retrieval.

### 7. AI topic discovery

The assistant analyses the uploaded document to identify its main subjects and make the knowledge base easier to explore.

![AI topic discovery](docs/screenshots/09-ai-topic-discovery.png)

For the fictional Northstar handbook, the application identifies topics such as procurement, IT support, and information security.

Each topic includes a description, relevant page references, and suggested questions. Users can select a suggested question to start a conversation about that subject.

Topic discovery is an additional feature alongside the core RAG workflow. If topic discovery is unavailable, the document can still be processed and searched.

### 8. Asking questions and viewing sources

Once a document has been processed, users can ask questions in natural language.

For example:

> A department wants to purchase equipment worth 25,000 credits. How many quotations are required, who must approve the purchase, and what documentation must be maintained?

![Grounded answer with sources](docs/screenshots/10-grounded-answer.png)

The assistant retrieves relevant passages from the uploaded handbook and uses them to prepare an answer. The response includes source references and page numbers, allowing users to open the original document and verify the information.

If the knowledge base does not contain enough relevant information, the assistant can indicate that it cannot answer from the available documents rather than presenting an unsupported response.

### 9. Follow-up questions

After answering, the assistant can suggest related questions that help users explore the same subject further.

![Follow-up question](docs/screenshots/11-follow-up-question.png)

Selecting a related question starts another retrieval and answer-generation cycle. The new response includes its own supporting sources.

This makes it possible to explore a policy, procedure, or company guideline through a natural conversation.

### 10. Session analytics

The Analytics area provides an overview of activity during the current session.

![Analytics](docs/screenshots/12-analytics.png)

The page displays session-level information such as conversations started, questions asked, source references returned, and backend status.

The current implementation calculates these statistics for the active session. Persistent, organisation-wide analytics are a possible future enhancement.

---

## How the RAG workflow works

Retrieval-Augmented Generation combines document search with language-model responses. In this project, the workflow is designed to keep answers connected to the uploaded knowledge base.

| Stage | What happens |
|---|---|
| Document ingestion | The PDF is validated and its text is extracted page by page. |
| Chunking | Extracted text is divided into smaller, overlapping sections. |
| Embedding generation | A sentence-transformer model converts each chunk into a semantic vector. |
| Vector storage | Vectors and metadata are stored in Qdrant for similarity search. |
| Question embedding | The user's question is converted into a vector using the same embedding model. |
| Retrieval | Qdrant finds the most relevant document chunks. |
| Relevance filtering | Chunks below the configured similarity threshold are excluded. |
| Answer generation | OpenAI receives the question and relevant passages and generates a structured response. |
| Source verification | Returned source identifiers are checked against the passages supplied to the model. |
| Final response | The user receives an answer with supporting document pages and related questions. |

### Grounded answers and citations

The assistant is instructed to answer using the retrieved document context rather than relying on unrelated outside knowledge.

The application also validates source identifiers returned by the model. Invalid references are discarded, and the displayed citations are based on the passages selected to support the answer.

This approach helps make answers more transparent and easier to verify. It does not guarantee that every generated interpretation is correct, so important answers should still be checked against the original document.

---

## Technology stack

| Layer | Technologies |
|---|---|
| Backend framework | Python, FastAPI, Uvicorn |
| PDF processing | PyMuPDF |
| Text processing | Python |
| Embeddings | Sentence Transformers, `all-MiniLM-L6-v2`, PyTorch |
| Vector database | Qdrant |
| Language model | OpenAI API |
| Data validation | Pydantic |
| Authentication | JWT, PyJWT |
| Frontend | React 19, TypeScript |
| Frontend tooling | Vite |
| API communication | Axios |

---

## Project structure and file descriptions

The project is separated into backend and frontend modules. Each module has a specific responsibility, making the application easier to understand and maintain.

### Backend

The backend contains the API, application configuration, authentication, and services that power the RAG workflow.

| File / folder | Responsibility |
|---|---|
| `backend/app/main.py` | Creates the FastAPI application, configures CORS, and registers API routes with their access protection. |
| `backend/app/core/config.py` | Loads application settings and environment variables. |
| `backend/app/core/security.py` | Handles access-token creation, validation, and authenticated user checks. |
| `backend/app/api/routes/auth.py` | Verifies the shared access PIN and provides the authentication endpoint. |
| `backend/app/api/routes/health.py` | Provides an endpoint for checking backend availability. |
| `backend/app/api/routes/documents.py` | Handles document upload, listing, document details, and deletion requests. |
| `backend/app/api/routes/chat.py` | Receives user questions and returns AI-generated answers with source references. |
| `backend/app/services/pdf_service.py` | Extracts text from PDF documents while retaining page information. |
| `backend/app/services/chunking_service.py` | Splits extracted document text into smaller, overlapping chunks. |
| `backend/app/services/embedding_service.py` | Generates semantic embeddings for document chunks and user questions. |
| `backend/app/services/vector_store.py` | Manages vector storage, similarity search, and deletion operations in Qdrant. |
| `backend/app/services/retrieval_service.py` | Finds relevant document passages for a user's question and applies relevance filtering. |
| `backend/app/services/llm_service.py` | Communicates with OpenAI to generate answers grounded in retrieved document context and handle source references. |
| `backend/app/services/topic_discovery_service.py` | Generates document summaries, topic descriptions, page references, and suggested questions. |
| `backend/app/services/document_service.py` | Manages document metadata and document-level information. |
| `backend/app/services/chunk_store.py` | Manages the stored text chunks used by the retrieval workflow. |
| `backend/requirements.txt` | Lists the Python packages required by the backend. |
| `backend/.env.example` | Provides an example configuration for backend environment variables. |

### Frontend

The frontend provides the interface through which users upload documents, manage the knowledge base, ask questions, and view analytics.

| File / folder | Responsibility |
|---|---|
| `frontend/src/App.tsx` | Controls the main application flow, authentication interface, navigation, and page state. |
| `frontend/src/main.tsx` | Initialises the React application and renders the main app. |
| `frontend/src/components/chat/ChatWindow.tsx` | Displays the conversation interface, messages, answers, and related questions. |
| `frontend/src/components/documents/FileUploader.tsx` | Provides the PDF upload interface. |
| `frontend/src/components/documents/DocumentLibrary.tsx` | Displays uploaded documents and their available document-management and topic-exploration actions. |
| `frontend/src/services/api.ts` | Configures the shared API client and backend connection. |
| `frontend/src/services/documentService.ts` | Handles frontend requests related to document upload and management. |
| `frontend/src/services/chatService.ts` | Handles chat and question-answering API requests. |
| `frontend/src/styles/global.css` | Contains global application styles. |
| `frontend/index.html` | Provides the HTML entry point for the frontend. |
| `frontend/vite.config.ts` | Configures the Vite development and build tooling. |
| `frontend/package.json` | Defines frontend dependencies and available scripts. |
| `frontend/.env.example` | Provides example frontend environment configuration. |
| `frontend/tsconfig.json` | Defines TypeScript compiler settings. |
| `frontend/src/vite-env.d.ts` | Provides Vite-specific TypeScript environment declarations. |

### Supporting project files

| Path | Responsibility |
|---|---|
| `docs/screenshots/` | Contains the application screenshots used throughout this README. |
| `sample_data/Northstar_Complete_Fictional_Company_Knowledge_Base.pdf` | Fictional company handbook used to demonstrate document ingestion, topic discovery, and question answering. |
| `.gitignore` | Specifies files and folders that should not be tracked by Git. |
| `README.md` | Main project documentation. |

Application data such as uploaded PDFs, document metadata, text chunks, and Qdrant storage is created locally as the application runs. These generated files are not part of the documented source-code modules.

---

## API reference

Interactive API documentation is available at:

**http://localhost:8000/docs**

The main endpoints are:

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | API status. |
| `GET` | `/api/v1/health` | Backend health check. |
| `POST` | `/api/v1/auth/verify-pin` | Verifies the access PIN and returns a session token. |
| `POST` | `/api/v1/documents/upload` | Uploads and processes a PDF document. |
| `GET` | `/api/v1/documents/` | Lists uploaded documents. |
| `GET` | `/api/v1/documents/{document_id}` | Returns document details, including discovered topics. |
| `DELETE` | `/api/v1/documents/{document_id}` | Deletes a document and its associated stored data. |
| `POST` | `/api/v1/chat/ask` | Accepts a question and returns a grounded answer with sources. |

Document and chat endpoints require a valid Bearer token.

---

## Run locally

### Prerequisites

- Python 3.11 or newer
- Node.js 20 or newer
- npm
- An OpenAI API key

### 1. Clone the repository

```bash
git clone https://github.com/alfiya-ansari-42/Enterprise-RAG-Knowledge-Assistant.git
cd Enterprise-RAG-Knowledge-Assistant
```

### 2. Set up the backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

On Windows, activate the environment with:

```bash
.venv\Scripts\activate
```

Install the dependencies:

```bash
pip install -r requirements.txt
```

Create the environment file:

```bash
cp .env.example .env
```

Update `backend/.env` with your own values:

```env
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=your-model-name
ACCESS_PIN=choose-a-pin
SESSION_SECRET_KEY=your-long-random-secret
SESSION_EXPIRY_HOURS=12
```

Start the backend:

```bash
uvicorn app.main:app --reload --port 8000
```

The backend will be available at **http://localhost:8000**.

The first startup may take longer because the sentence-transformer embedding model needs to be downloaded and cached.

### 3. Set up the frontend

Open a second terminal and navigate to the frontend directory:

```bash
cd frontend
npm install
```

Create the frontend environment file if required:

```bash
cp .env.example .env
```

Start the frontend:

```bash
npm run dev
```

Open **http://localhost:5173** in your browser.

### 4. Try the application

1. Enter your name.
2. Enter the access PIN configured in `backend/.env`.
3. Open the Documents section.
4. Upload `sample_data/Northstar_Complete_Fictional_Company_Knowledge_Base.pdf`.
5. Explore the document library and discovered topics.
6. Open Chat and ask a question about the handbook.
7. Review the answer and its page-level source references.
8. Explore related questions and the Analytics page.

---

## Data handling and security

The project includes several measures intended to keep document retrieval controlled and transparent:

- **Access protection:** A shared PIN is verified by the backend, which issues a signed, expiring JWT for protected application requests.
- **Document validation:** Uploaded files are checked for PDF format and size before processing.
- **Local embeddings:** The `all-MiniLM-L6-v2` embedding model runs locally when creating document and question embeddings.
- **Vector storage:** Qdrant stores document vectors and metadata locally in the application's configured storage.
- **Context-based answers:** Only retrieved passages selected for a question are supplied to OpenAI for answer generation.
- **Source checks:** The application validates source identifiers returned by the language model before displaying citations.
- **Document deletion:** The deletion workflow removes the document's associated vectors, chunks, metadata, and stored PDF.

**Important privacy note:** Local embedding generation does not mean that all document content remains exclusively on the local machine. The topic-discovery workflow sends extracted document text to the configured OpenAI API, and question answering sends retrieved document passages to the API. Review the information in your documents and the applicable provider data policies before using confidential or sensitive company material.

The shared PIN is a basic access-control mechanism for this project. It is not a replacement for enterprise identity management, individual user accounts, or document-level permissions.

---

## Limitations and future improvements

The current implementation is designed as a functional local project and can be extended in several ways:

- **Scanned PDFs:** Add OCR support for documents that contain images of text rather than selectable text.
- **User management:** Introduce individual accounts, roles, and document-level permissions instead of a shared PIN.
- **Persistent analytics:** Store usage metrics and provide historical analytics across sessions.
- **Database-backed metadata:** Replace JSON-based metadata storage with a production database.
- **Retrieval evaluation:** Build an evaluation dataset to measure retrieval relevance and tune the similarity threshold and top-K settings.
- **Production deployment:** Add production-ready environment configuration, hosting, monitoring, and deployment settings.

---

## Author

**Alfiya Ansari**

AI & Data Science Project Developer

- GitHub: [@alfiya-ansari-42](https://github.com/alfiya-ansari-42)
- Project: [Enterprise RAG Knowledge Assistant](https://github.com/alfiya-ansari-42/Enterprise-RAG-Knowledge-Assistant)

---

<div align="center">

**Enterprise RAG Knowledge Assistant**

*Ask questions. Explore company knowledge. Verify every answer against its source.*

</div>
