import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ENV_PATH = BACKEND_DIR.parent / ".env"

_env_loaded = False


def load_backend_env(*, force: bool = False) -> None:
    """Load the project-root `.env` without overriding deployment environment variables."""
    global _env_loaded
    if _env_loaded and not force:
        return
    if PROJECT_ENV_PATH.is_file():
        load_dotenv(dotenv_path=PROJECT_ENV_PATH, override=False)
    _env_loaded = True


@dataclass(frozen=True)
class SupabaseSettings:
    """Server-side Supabase configuration. Never log or serialize `secret_key`."""

    url: str | None = None
    secret_key: str | None = field(default=None, repr=False)
    jwt_secret: str | None = field(default=None, repr=False)

    @property
    def is_configured(self) -> bool:
        return bool(self.url and self.secret_key)

    def safe_status(self) -> dict[str, bool]:
        """Return non-sensitive configuration status only."""
        return {"configured": self.is_configured}


def _clean_env_value(name: str) -> str | None:
    raw = os.getenv(name)
    if raw is None:
        return None
    cleaned = raw.strip()
    return cleaned if cleaned else None


def get_supabase_settings() -> SupabaseSettings:
    """Read Supabase server settings from the project `.env` or process environment."""
    load_backend_env()
    return SupabaseSettings(
        url=_clean_env_value("SUPABASE_URL"),
        secret_key=_clean_env_value("SUPABASE_SECRET_KEY"),
        jwt_secret=_clean_env_value("SUPABASE_JWT_SECRET"),
    )
