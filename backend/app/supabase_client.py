import threading

from supabase import Client, create_client

from .config import get_supabase_settings

# Store one Supabase Client per worker thread because the underlying synchronous
# httpx.Client / httpcore pool is not thread-safe across asyncio.to_thread calls.
_thread_local = threading.local()


def get_supabase_client() -> Client | None:
    """Return a configured thread-local Supabase client, or None if unconfigured."""
    settings = get_supabase_settings()
    if not settings.is_configured or not settings.url or not settings.secret_key:
        return None

    cache_key = (settings.url, settings.secret_key)
    cached_client: Client | None = getattr(_thread_local, "client", None)
    cached_key: tuple[str, str] | None = getattr(_thread_local, "cache_key", None)
    if cached_client is not None and cached_key == cache_key:
        return cached_client

    client = create_client(settings.url, settings.secret_key)
    _thread_local.client = client
    _thread_local.cache_key = cache_key
    return client


def reset_supabase_client() -> None:
    """Discard the current thread's cached Supabase client after a transport failure."""
    client: Client | None = getattr(_thread_local, "client", None)
    if client is not None:
        postgrest = getattr(client, "postgrest", None)
        session = getattr(postgrest, "session", None)
        if session is not None and hasattr(session, "close"):
            try:
                session.close()
            except Exception:
                pass
    _thread_local.client = None
    _thread_local.cache_key = None


def is_supabase_configured() -> bool:
    """Return whether backend Supabase configuration is present."""
    return get_supabase_settings().is_configured
