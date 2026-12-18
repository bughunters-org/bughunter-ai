import asyncio
import unittest
from unittest.mock import AsyncMock, patch

from app.scanner import _with_network_retries


class WinsockWouldBlockError(OSError):
    winerror = 10035


class NetworkRetryTests(unittest.TestCase):
    def test_retries_winsock_would_block_then_succeeds(self) -> None:
        calls = 0

        async def operation() -> str:
            nonlocal calls
            calls += 1
            if calls == 1:
                raise WinsockWouldBlockError("socket would block")
            return "response"

        with patch("app.scanner.asyncio.sleep", new_callable=AsyncMock) as sleep:
            result = asyncio.run(_with_network_retries(operation))

        self.assertEqual(result, "response")
        self.assertEqual(calls, 2)
        sleep.assert_awaited_once_with(0.2)

    def test_stops_after_the_configured_attempts(self) -> None:
        calls = 0

        async def operation() -> None:
            nonlocal calls
            calls += 1
            raise WinsockWouldBlockError("socket would block")

        with patch("app.scanner.asyncio.sleep", new_callable=AsyncMock) as sleep:
            with self.assertRaises(WinsockWouldBlockError):
                asyncio.run(_with_network_retries(operation))

        self.assertEqual(calls, 3)
        self.assertEqual(sleep.await_count, 2)

    def test_does_not_retry_unrelated_os_errors(self) -> None:
        calls = 0

        async def operation() -> None:
            nonlocal calls
            calls += 1
            raise OSError(10061, "connection refused")

        with patch("app.scanner.asyncio.sleep", new_callable=AsyncMock) as sleep:
            with self.assertRaises(OSError):
                asyncio.run(_with_network_retries(operation))

        self.assertEqual(calls, 1)
        sleep.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
