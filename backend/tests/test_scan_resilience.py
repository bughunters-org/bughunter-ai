import asyncio
import errno
import threading
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException

from app import db, scanner, supabase_client


class SupabaseThreadSafetyTests(unittest.TestCase):
    def test_get_supabase_client_uses_distinct_clients_per_thread(self) -> None:
        settings = SimpleNamespace(
            is_configured=True,
            url="https://example.supabase.co",
            secret_key="sb_secret_test",
        )
        created_clients: list[object] = []

        def fake_create_client(url: str, key: str) -> object:
            obj = SimpleNamespace(url=url, key=key, postgrest=SimpleNamespace(session=None))
            created_clients.append(obj)
            return obj

        supabase_client.reset_supabase_client()
        with (
            patch.object(supabase_client, "get_supabase_settings", return_value=settings),
            patch.object(supabase_client, "create_client", side_effect=fake_create_client),
        ):
            main_first = supabase_client.get_supabase_client()
            main_second = supabase_client.get_supabase_client()
            worker_clients: list[object | None] = []

            def worker() -> None:
                worker_clients.append(supabase_client.get_supabase_client())
                supabase_client.reset_supabase_client()
                worker_clients.append(supabase_client.get_supabase_client())

            thread = threading.Thread(target=worker)
            thread.start()
            thread.join()

            self.assertIs(main_first, main_second)
            self.assertEqual(len(worker_clients), 2)
            self.assertIsNot(main_first, worker_clients[0])
            self.assertIsNot(worker_clients[0], worker_clients[1])
            self.assertIs(supabase_client.get_supabase_client(), main_first)


class DbTransientRetryTests(unittest.IsolatedAsyncioTestCase):
    async def test_run_db_retries_eagain_and_resets_client(self) -> None:
        attempts = 0

        def flaky_fn() -> str:
            nonlocal attempts
            attempts += 1
            if attempts < 3:
                raise BlockingIOError(errno.EAGAIN, "Resource temporarily unavailable")
            return "ok"

        with (
            patch.object(db, "reset_supabase_client") as mock_reset,
            patch.object(db.time, "sleep") as mock_sleep,
        ):
            result = await db.run_db(flaky_fn)

        self.assertEqual(result, "ok")
        self.assertEqual(attempts, 3)
        self.assertEqual(mock_reset.call_count, 2)
        self.assertEqual(mock_sleep.call_count, 2)

    async def test_run_db_does_not_retry_http_exception(self) -> None:
        attempts = 0

        def auth_fail() -> None:
            nonlocal attempts
            attempts += 1
            raise HTTPException(status_code=403, detail="Forbidden")

        with patch.object(db, "reset_supabase_client") as mock_reset:
            with self.assertRaises(HTTPException):
                await db.run_db(auth_fail)

        self.assertEqual(attempts, 1)
        mock_reset.assert_not_called()


class ScannerErrorHandlingTests(unittest.IsolatedAsyncioTestCase):
    async def test_run_scan_job_records_page_finding_on_oserror(self) -> None:
        recorded_scans: list[dict[str, object]] = []
        recorded_findings: list[dict[str, object]] = []

        async def fake_run_db(fn: object, *args: object, **kwargs: object) -> object:
            if fn is scanner.scanner_get_scan_status:
                return "running"
            if fn is scanner.scanner_update_scan:
                recorded_scans.append(args[1])  # type: ignore[arg-type]
                return None
            if fn is scanner.scanner_upsert_scan_page:
                return "page-1"
            if fn is scanner.scanner_insert_finding_and_investigation:
                recorded_findings.append(kwargs)
                return None
            return None

        mock_client = AsyncMock()
        mock_client.get.side_effect = BlockingIOError(
            errno.EAGAIN, "Resource temporarily unavailable"
        )
        mock_client.__aenter__.return_value = mock_client
        mock_client.__aexit__.return_value = None

        with (
            patch.object(scanner, "run_db", side_effect=fake_run_db),
            patch.object(httpx, "AsyncClient", return_value=mock_client),
            patch.object(asyncio, "sleep", AsyncMock()),
        ):
            await scanner.run_scan_job(
                scan_id="scan-1",
                start_url="https://example.com/",
                page_limit=1,
                crawl_depth=1,
                viewports=["desktop"],
                testing_modules={
                    "functional": True,
                    "visual": True,
                    "security": True,
                    "accessibility": True,
                    "ai_investigation": False,
                },
            )

        self.assertEqual(mock_client.get.call_count, scanner._NETWORK_ATTEMPTS)
        self.assertEqual(len(recorded_findings), 1)
        self.assertIn("BlockingIOError", str(recorded_findings[0]["description"]))
        self.assertEqual(recorded_scans[-1]["status"], "completed")
