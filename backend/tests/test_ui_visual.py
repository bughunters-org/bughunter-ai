import asyncio
import struct
import unittest
import zlib
from unittest.mock import AsyncMock, patch

from app.db import _pixelmatch_result
from app.ui_visual import (
    UIVisualTester,
    _require_playwright_subprocess_support,
    is_public_http_url,
    visual_findings_for_metrics,
)


def _png_pixel(red: int, green: int, blue: int, alpha: int = 255) -> bytes:
    def chunk(name: bytes, data: bytes) -> bytes:
        body = name + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0)
    scanline = zlib.compress(bytes([0, red, green, blue, alpha]))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", scanline)
        + chunk(b"IEND", b"")
    )


class UIVisualTests(unittest.TestCase):
    def test_detects_horizontal_overflow_and_offscreen_controls(self) -> None:
        findings = visual_findings_for_metrics(
            page_url="https://example.com/",
            viewport="mobile",
            metrics={
                "viewportWidth": 375,
                "documentScrollWidth": 420,
                "offscreenInteractiveElements": 2,
            },
        )

        self.assertEqual(len(findings), 2)
        self.assertIn("45px wider", findings[0]["description"])
        self.assertIn("2 visible", findings[1]["description"])

    def test_ignores_layouts_within_the_viewport(self) -> None:
        findings = visual_findings_for_metrics(
            page_url="https://example.com/",
            viewport="desktop",
            metrics={
                "viewportWidth": 1440,
                "documentScrollWidth": 1444,
                "offscreenInteractiveElements": 0,
            },
        )

        self.assertEqual(findings, [])

    def test_pixelmatch_reports_changes_and_diff_image(self) -> None:
        result = _pixelmatch_result(
            _png_pixel(255, 255, 255),
            _png_pixel(0, 0, 0),
        )

        self.assertEqual(result["changedPercent"], 100)
        self.assertIsNotNone(result["diffPng"])
        self.assertFalse(result["dimensionsChanged"])

    def test_browser_url_guard_rejects_non_public_addresses(self) -> None:
        loopback = [
            (
                2,
                1,
                6,
                "",
                ("127.0.0.1", 443),
            )
        ]
        with patch("app.ui_visual.socket.getaddrinfo", return_value=loopback):
            self.assertFalse(asyncio.run(is_public_http_url("https://example.com/")))

    def test_windows_selector_loop_reports_playwright_reload_conflict(self) -> None:
        loop = asyncio.SelectorEventLoop()
        try:
            with (
                patch("app.ui_visual.sys.platform", "win32"),
                patch("app.ui_visual.asyncio.get_running_loop", return_value=loop),
            ):
                with self.assertRaisesRegex(RuntimeError, "restart the backend without"):
                    _require_playwright_subprocess_support()
        finally:
            loop.close()

    def test_renders_local_fixture_and_captures_mobile_screenshot(self) -> None:
        async def run_test() -> None:
            html = (
                "<!doctype html><html><head><title>Fixture</title></head>"
                "<body><main style='width:500px'><button style='margin-left:450px'>"
                "Out of view</button></main><script>console.error('fixture error')</script>"
                "</body></html>"
            ).encode("utf-8")

            async def handle_request(reader, writer) -> None:
                await reader.readline()
                while await reader.readline() not in (b"\r\n", b"\n", b""):
                    pass
                writer.write(
                    b"HTTP/1.1 200 OK\r\n"
                    b"Content-Type: text/html; charset=utf-8\r\n"
                    + f"Content-Length: {len(html)}\r\n".encode("ascii")
                    + b"Connection: close\r\n\r\n"
                    + html
                )
                await writer.drain()
                writer.close()

            server = await asyncio.start_server(handle_request, "127.0.0.1", 0)
            port = server.sockets[0].getsockname()[1]
            with patch(
                "app.ui_visual.is_public_http_url",
                new=AsyncMock(return_value=True),
            ):
                tester = await UIVisualTester.start(["mobile"])
                try:
                    findings, captures = await tester.test_page(
                        f"http://127.0.0.1:{port}/",
                        capture_screenshot=True,
                    )
                finally:
                    await tester.close()
            server.close()
            await server.wait_closed()

            self.assertTrue(any("Horizontal page overflow" in item["title"] for item in findings))
            self.assertTrue(any("runtime errors" in item["title"] for item in findings))
            self.assertEqual(len(captures), 1)
            self.assertEqual(captures[0]["viewport"], "mobile")
            self.assertTrue(bytes(captures[0]["image_bytes"]).startswith(b"\x89PNG"))

        asyncio.run(run_test())


if __name__ == "__main__":
    unittest.main()
