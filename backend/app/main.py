
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import health, documents, chat, auth
from app.core.security import get_current_user


# Initialize FastAPI application
app = FastAPI(
    title="Enterprise RAG Knowledge Assistant",
    description="An AI-powered knowledge assistant for searching and answering questions from uploaded documents.",
    version="1.0.0"
)


# Configure CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Public authentication endpoint
app.include_router(
    auth.router,
    prefix="/api/v1/auth",
    tags=["Authentication"]
)


# Public health endpoint
app.include_router(
    health.router,
    prefix="/api/v1",
    tags=["Health"]
)


# Protected document endpoints
app.include_router(
    documents.router,
    prefix="/api/v1/documents",
    tags=["Documents"],
    dependencies=[Depends(get_current_user)]
)


# Protected chat endpoints
app.include_router(
    chat.router,
    prefix="/api/v1/chat",
    tags=["Chat"],
    dependencies=[Depends(get_current_user)]
)


# Root endpoint
@app.get("/")
def root():
    return {
        "success": True,
        "message": "Enterprise RAG Knowledge Assistant API is running."
    }
