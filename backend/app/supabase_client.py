"""
Server-side Supabase client initialization module.

Security guidelines:
- Keep `SUPABASE_SECRET_KEY` strictly on the backend; never log, print, or return it in API responses.
- Do not initialize a client when `SUPABASE_URL` or `SUPABASE_SECRET_KEY` is missing/empty.
- A privileged server-side Supabase client bypasses Postgres Row Level Security (RLS) and must NOT
  be used as a substitute for per-user authentication (JWT verification) and ownership checks.
"""

from supabase import Client, create_client

from .config import get_supabase_settings

_cached_client: Client | None = None
_cached_key: tuple[str, str] | None = None


def get_supabase_client() -> Client | None:
    """Return a configured server-side Supabase client, or None if unconfigured."""
    global _cached_client, _cached_key

    settings = get_supabase_settings()
    if not settings.is_configured or not settings.url or not settings.secret_key:
        return None

    cache_key = (settings.url, settings.secret_key)
    if _cached_client is not None and _cached_key == cache_key:
        return _cached_client

    _cached_client = create_client(settings.url, settings.secret_key)
    _cached_key = cache_key
    return _cached_client


def is_supabase_configured() -> bool:
    """Return whether backend Supabase configuration is present."""
    return get_supabase_settings().is_configured
