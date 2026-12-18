import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
BACKEND_ENV_PATH = BACKEND_DIR / ".env"
PROJECT_ENV_PATH = BACKEND_DIR.parent / ".env"

_env_loaded = False


def load_backend_env(*, force: bool = False) -> None:
    """Load backend/project `.env` files without overriding deployment environment variables."""
    global _env_loaded
    if _env_loaded and not force:
        return
    for env_path in (BACKEND_ENV_PATH, PROJECT_ENV_PATH):
        if env_path.is_file():
            load_dotenv(dotenv_path=env_path, override=False)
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


@dataclass(frozen=True)
class AIProviderSettings:
    """Selected OpenAI-compatible AI provider settings."""

    provider: str
    api_key: str | None = field(default=None, repr=False)
    model: str = ""
    endpoint: str = ""
    read_timeout_seconds: float = 180.0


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


def get_nvidia_api_key() -> str | None:
    """Read NVIDIA NIM API key from `.env` or environment."""
    load_backend_env()
    return _clean_env_value("NVIDIA_API_KEY") or _clean_env_value("NVIDIA_NIM_API_KEY")


def get_nvidia_model() -> str:
    """Read NVIDIA NIM model name with a sensible default."""
    load_backend_env()
    return _clean_env_value("NVIDIA_NIM_MODEL") or "meta/llama-3.1-70b-instruct"


def get_gemini_api_key() -> str | None:
    """Read Gemini API key from `.env` or environment."""
    load_backend_env()
    return _clean_env_value("GEMINI_API_KEY") or _clean_env_value("GOOGLE_API_KEY")


def get_gemini_model() -> str:
    """Read Gemini model name with a multimodal-capable default."""
    load_backend_env()
    return _clean_env_value("GEMINI_MODEL") or "gemini-2.5-flash"


def _chat_completions_endpoint(base_url: str) -> str:
    cleaned = base_url.rstrip("/")
    if cleaned.endswith("/chat/completions"):
        return cleaned
    return f"{cleaned}/chat/completions"


def get_ai_provider_settings() -> AIProviderSettings:
    """Resolve provider-specific credentials and OpenAI-compatible endpoint settings."""
    load_backend_env()
    provider = (_clean_env_value("AI_PROVIDER") or "nvidia").lower()

    if provider == "nvidia":
        api_key = get_nvidia_api_key()
        model = get_nvidia_model()
        base_url = (
            _clean_env_value("NVIDIA_NIM_BASE_URL")
            or "https://integrate.api.nvidia.com/v1"
        )
    elif provider == "moonshot":
        api_key = _clean_env_value("MOONSHOT_API_KEY")
        model = _clean_env_value("MOONSHOT_MODEL") or "moonshot-v1-8k"
        base_url = (
            _clean_env_value("MOONSHOT_BASE_URL")
            or "https://api.moonshot.ai/v1"
        )
    else:
        raise ValueError("AI_PROVIDER must be either 'nvidia' or 'moonshot'.")

    timeout_value = _clean_env_value("AI_READ_TIMEOUT_SECONDS") or "180"
    try:
        read_timeout_seconds = float(timeout_value)
    except ValueError as exc:
        raise ValueError("AI_READ_TIMEOUT_SECONDS must be a number between 30 and 600.") from exc
    if not 30 <= read_timeout_seconds <= 600:
        raise ValueError("AI_READ_TIMEOUT_SECONDS must be a number between 30 and 600.")

    return AIProviderSettings(
        provider=provider,
        api_key=api_key,
        model=model,
        endpoint=_chat_completions_endpoint(base_url),
        read_timeout_seconds=read_timeout_seconds,
    )


def get_github_token() -> str | None:
    """Read GitHub personal access / app token from `.env` or environment."""
    load_backend_env()
    return _clean_env_value("GITHUB_TOKEN")
