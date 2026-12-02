import os
from dotenv import load_dotenv
from pathlib import Path

# Load .env from backend folder
load_dotenv(Path(__file__).resolve().parents[2] / ".env")


class Settings:
    # Application
    APP_NAME: str = "EvidenceFusion AI"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"

    # Security
    SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-secret-change-me-in-production")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "60"))

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./evidencefusion.db")

    # Storage (local dev = filesystem; prod = Cloudflare R2)
    STORAGE_BACKEND: str = os.getenv("STORAGE_BACKEND", "local")  # local | r2
    STORAGE_LOCAL_ROOT: str = os.getenv("STORAGE_LOCAL_ROOT", "./storage")
    EVIDENCE_ROOT: str = os.getenv("EVIDENCE_ROOT", "./storage/evidence")

    # Cloudflare R2 (production only)
    R2_ENDPOINT: str = os.getenv("R2_ENDPOINT", "")
    R2_ACCESS_KEY_ID: str = os.getenv("R2_ACCESS_KEY_ID", "")
    R2_SECRET_ACCESS_KEY: str = os.getenv("R2_SECRET_ACCESS_KEY", "")
    R2_BUCKET_NAME: str = os.getenv("R2_BUCKET_NAME", "")

    # AI - Google Gemini (server-side only, NEVER exposed to frontend)
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")

    # File upload limits
    MAX_UPLOAD_MB: int = int(os.getenv("MAX_UPLOAD_MB", "500"))
    ALLOWED_EXTENSIONS: set = {
        ".jpg", ".jpeg", ".png", ".pdf", ".doc", ".docx", ".txt", ".csv",
        ".log", ".json", ".xml", ".zip", ".rar", ".7z", ".png", ".bmp",
        ".tiff", ".pst", ".ost", ".eml", ".msg", ".db", ".sqlite", ".exe",
        ".dll", ".bin", ".img", ".iso", ".dmg", ".vmdk", ".vhd", ".vhdx",
    }

    # Forensic constants
    HASH_ALGORITHMS: list = ["sha256", "sha512"]


settings = Settings()
