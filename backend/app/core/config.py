
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


# Resolve the backend directory independently of the terminal's working directory
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    # Application configuration
    app_name: str = "Enterprise RAG Knowledge Assistant"
    app_version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"
    frontend_origin: str = "http://localhost:5173"

    # OpenAI configuration
    openai_api_key: str
    openai_model: str = "gpt-6-luna"

    # Shared PIN authentication
    access_pin: str
    session_secret_key: str
    session_expiry_hours: int = 12

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
