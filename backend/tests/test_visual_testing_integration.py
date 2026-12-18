import asyncio
import base64
import io
import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from app import ai_service, db, main, scanner, visual_tester
from app.auth import AuthenticatedUser, get_current_user
from app.scan_events import scan_event_bus
from app.screenshot_service import (
    annotate_screenshot_with_findings,
    compare_screenshots_with_pixelmatch,
    temp_screenshot_store,
)

# Valid 40x40 solid PNG generated in-memory for the distorted-image test
def _make_sample_png(width: int = 40, height: int = 40, color: tuple[int, int, int] = (94, 214, 193)) -> bytes:
    img = Image.new("RGB", (width, height), color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


SAMPLE_PNG = _make_sample_png(60, 60)

DEFECTIVE_DEMO_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Controlled Visual Defect Demo</title>
  <style>
    @font-face {
      font-family: "BrokenDemoFont";
      src: url("/missing-font.woff2") format("woff2");
    }
    body {
      margin: 0;
      padding: 16px;
      font-family: "BrokenDemoFont", Arial, sans-serif;
      background: #ffffff;
      color: #172522;
    }
    /* Defect 1 & 2: Horizontal overflow + element extending outside viewport */
    #overflow-banner {
      width: 1650px;
      height: 44px;
      background: #ddf8f1;
      border: 1px solid #5ed6c1;
    }
    /* Defect 3: Overlapping elements */
    .overlap-stage { position: relative; height: 90px; margin-top: 12px; }
    #overlap-a {
      width: 240px;
      height: 44px;
      margin: 0;
      background: #e5fbf5;
    }
    #overlap-b {
      width: 240px;
      height: 44px;
      margin-top: -30px;
      margin-left: 20px;
      background: rgba(228, 92, 100, 0.25);
    }
    /* Defect 4: Clipped text */
    #clipped-card {
      width: 120px;
      height: 20px;
      overflow: hidden;
      margin-top: 12px;
      border: 1px solid #ccc;
    }
    /* Defect 5: Covered button */
    .cta-wrap { position: relative; width: 180px; height: 50px; margin-top: 12px; }
    #covered-btn {
      width: 160px;
      height: 46px;
      background: #167f70;
      color: #ffffff;
      border: none;
    }
    #blocking-overlay {
      position: absolute;
      inset: 0;
      background: rgba(255, 255, 255, 0.5);
    }
    /* Defect 6 & 7: Broken image + distorted aspect ratio */
    #broken-hero-img { width: 120px; height: 60px; display: inline-block; }
    #distorted-img { width: 320px; height: 60px; display: inline-block; }
    /* Defect 8 & 9: Small mobile touch target & squeezed columns */
    #tiny-mobile-btn {
      width: 22px;
      height: 22px;
      padding: 0;
      font-size: 10px;
      display: inline-block;
    }
    .squeeze-grid {
      display: flex;
      gap: 4px;
      width: 340px;
      margin-top: 10px;
    }
    .squeeze-col {
      flex: 1 1 0;
      min-width: 0;
    }
    /* Defect 10: Tiny text & low contrast text */
    #tiny-text { font-size: 9px; margin-top: 8px; }
    #low-contrast-text { font-size: 14px; color: #dfdfdf; background: #ffffff; margin-top: 8px; }
    /* False positive guards */
    #hidden-wide { display: none; width: 2200px; height: 40px; }
    #scroll-rail { width: 300px; overflow-x: auto; margin-top: 8px; }
    #scroll-rail-inner { width: 1800px; height: 24px; }
    .decorative-pass { position: relative; }
    #decorative-layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    #safe-btn { width: 140px; height: 48px; }
  </style>
</head>
<body>
  <div id="overflow-banner">Overflowing fixed width banner</div>
  <div class="overlap-stage">
    <p id="overlap-a">Primary announcement label</p>
    <p id="overlap-b">Secondary overlapping text block</p>
  </div>
  <div id="clipped-card">This sentence is far too long for its clipped container height and width.</div>
  <div class="cta-wrap">
    <button id="covered-btn" type="button">Submit Order</button>
    <div id="blocking-overlay">Overlay</div>
  </div>
  <img id="broken-hero-img" src="/missing-image.png" alt="Missing asset" />
  <img id="distorted-img" src="/sample.png" alt="Stretched sample" />
  <button id="tiny-mobile-btn" type="button">Go</button>
  <div class="squeeze-grid">
    <div class="squeeze-col">This multi-column block wraps excessively because it is squeezed on mobile screens.</div>
    <div class="squeeze-col">Second squeezed column with long text content wrapping vertically too narrowly.</div>
    <div class="squeeze-col">Third squeezed column forcing awkward narrow column layout on mobile.</div>
  </div>
  <p id="tiny-text">Micro legal disclaimer text that is too small to read comfortably.</p>
  <p id="low-contrast-text">Very low contrast gray copy on white surface</p>
  <p id="prose-para">Read our <a id="inline-link" href="#docs">documentation</a> anytime.</p>
  <div id="hidden-wide">Hidden wide element</div>
  <div id="scroll-rail"><div id="scroll-rail-inner">Scrollable rail content</div></div>
  <div class="decorative-pass">
    <button id="safe-btn" type="button">Accessible Action</button>
    <div id="decorative-layer"></div>
  </div>
  <script>
    // Attempt a mutating POST that Playwright route guard must block
    fetch("/mutate", { method: "POST", body: "test=1" }).catch(() => {});
  </script>
</body>
</html>
"""

CLEAN_FIXED_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Clean Responsive Page</title>
  <style>
    body { margin: 0; padding: 24px; font-family: Arial, sans-serif; background: #ffffff; color: #172522; }
    main { max-width: 720px; }
    button { min-width: 140px; min-height: 48px; padding: 12px 20px; background: #167f70; color: #fff; border: none; }
    img { width: 60px; height: 60px; object-fit: contain; }
  </style>
</head>
<body>
  <main>
    <h1>Clean Layout</h1>
    <p>Readable copy with high contrast and responsive viewport scaling.</p>
    <img src="/sample.png" alt="Sample icon" />
    <button type="button">Continue</button>
  </main>
</body>
</html>
"""


class _DemoHandler(BaseHTTPRequestHandler):
    mutating_requests = 0

    def log_message(self, format: str, *args: object) -> None:
        return

    def do_POST(self) -> None:  # noqa: N802
        type(self).mutating_requests += 1
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"mutated")

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/clean":
            body = CLEAN_FIXED_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif self.path == "/sample.png":
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(SAMPLE_PNG)))
            self.end_headers()
            self.wfile.write(SAMPLE_PNG)
        elif self.path in ("/", "/defective"):
            body = DEFECTIVE_DEMO_HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.end_headers()


class VisualTestingIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), _DemoHandler)
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.port}"

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()
        temp_screenshot_store.cleanup_all()

    def test_ssrf_blocks_private_and_loopback_targets_by_default(self) -> None:
        for restricted in (
            "http://127.0.0.1:8000/",
            "http://localhost:5173/",
            "http://169.254.169.254/latest/meta-data/",
            "http://192.168.1.10/",
        ):
            with self.assertRaises(visual_tester.TargetValidationError):
                visual_tester.validate_scan_target_url(restricted, allow_local=False)

    def test_playwright_detects_all_ui_defects_and_annotates_and_diffs_screenshots(self) -> None:
        _DemoHandler.mutating_requests = 0
        status_events: list[tuple[str, str | None]] = []

        async def on_status(stage: str, vp: str | None, _msg: str) -> None:
            status_events.append((stage, vp))

        defective_res = asyncio.run(
            visual_tester.inspect_page_with_playwright(
                f"{self.base_url}/defective",
                viewports=["desktop", "tablet", "mobile"],
                allow_local=True,
                on_status=on_status,
            )
        )

        # Read-only browser guard blocked POST mutation from page script
        self.assertEqual(_DemoHandler.mutating_requests, 0)
        self.assertEqual(len(defective_res.viewport_results), 3)
        self.assertIn(("auditing_viewport", "desktop"), status_events)
        self.assertIn(("auditing_viewport", "tablet"), status_events)
        self.assertIn(("auditing_viewport", "mobile"), status_events)

        expected_sizes = {"desktop": (1440, 900), "tablet": (768, 1024), "mobile": (375, 812)}
        all_findings: list[dict[str, object]] = []
        raw_shots: dict[str, bytes] = {}

        for vp_res in defective_res.viewport_results:
            raw_shots[vp_res.viewport] = vp_res.raw_png_bytes
            with Image.open(io.BytesIO(vp_res.raw_png_bytes)) as img:
                self.assertEqual(img.size, expected_sizes[vp_res.viewport])

            annotated_bytes, w, h, drawn = annotate_screenshot_with_findings(
                vp_res.raw_png_bytes, vp_res.findings, output_format="WEBP"
            )
            self.assertEqual((w, h), expected_sizes[vp_res.viewport])
            self.assertGreater(drawn, 0)
            self.assertGreater(len(annotated_bytes), 500)

            entry = temp_screenshot_store.put_screenshot(
                scan_id="demo-scan",
                viewport=vp_res.viewport,
                page_url=defective_res.final_url,
                image_bytes=annotated_bytes,
                width=w,
                height=h,
                annotated=True,
                findings_count=len(vp_res.findings),
            )
            self.assertTrue(entry.file_path.is_file())
            all_findings.extend(vp_res.findings)

        defect_types = {str(f.get("defect_type")) for f in all_findings}
        for required_type in (
            "horizontal_overflow",
            "overlapping_elements",
            "clipped_text",
            "covered_control",
            "broken_image",
            "distorted_image",
            "responsive_layout",
            "small_touch_target",
            "unreadable_text",
            "failed_font_loading",
        ):
            self.assertIn(required_type, defect_types, f"Missing defect type: {required_type}")

        # Verify false-positive exclusions
        flagged_selectors = {str(f.get("element_selector") or "") for f in all_findings}
        self.assertNotIn("#hidden-wide", flagged_selectors)
        self.assertNotIn("#scroll-rail-inner", flagged_selectors)
        self.assertNotIn("#safe-btn", flagged_selectors)
        self.assertNotIn("#inline-link", flagged_selectors)

        # Verify every visual finding includes required fields
        for item in all_findings:
            self.assertTrue(item.get("title"))
            self.assertTrue(item.get("description"))
            self.assertTrue(item.get("severity"))
            self.assertTrue(item.get("affected_url"))
            self.assertIn(item.get("viewport"), ("desktop", "tablet", "mobile"))
            self.assertIsInstance(item.get("bounding_box"), dict)
            self.assertIsInstance(item.get("evidence"), dict)
            self.assertTrue(item.get("suggested_repair"))

        # Verify temporary screenshot cleanup removes directory and files from disk
        temp_screenshot_store.cleanup_scan("demo-scan")
        self.assertIsNone(temp_screenshot_store.get_screenshot_bytes("demo-scan", "desktop"))

        # Verify Pixelmatch before/after comparison on real clean vs defective screenshots
        clean_res = asyncio.run(
            visual_tester.inspect_page_with_playwright(
                f"{self.base_url}/clean",
                viewports=["desktop"],
                allow_local=True,
            )
        )
        clean_png = clean_res.viewport_results[0].raw_png_bytes
        diff_changed = compare_screenshots_with_pixelmatch(
            raw_shots["desktop"], clean_png, output_format="PNG"
        )
        self.assertGreater(diff_changed["mismatch_pixels"], 100)
        self.assertTrue(diff_changed["dimensions_matched"])
        diff_identical = compare_screenshots_with_pixelmatch(
            clean_png, clean_png, output_format="PNG"
        )
        self.assertEqual(diff_identical["mismatch_pixels"], 0)

    def test_scan_pipeline_sse_gemini_ux_and_db_persistence(self) -> None:
        persisted_findings: list[dict[str, object]] = []
        persisted_investigations: list[dict[str, object]] = []
        persisted_scans: list[dict[str, object]] = []

        class _MockQuery:
            def __init__(self, table_name: str) -> None:
                self.table_name = table_name
                self._payload: dict[str, object] = {}

            def select(self, *_: object):
                return self

            def eq(self, *_: object):
                return self

            def limit(self, *_: object):
                return self

            def insert(self, payload: dict[str, object]):
                self._payload = payload
                return self

            def upsert(self, payload: dict[str, object], **_: object):
                self._payload = payload
                return self

            def update(self, payload: dict[str, object]):
                self._payload = payload
                return self

            def execute(self):
                if self.table_name == "scans" and not self._payload:
                    return SimpleNamespace(
                        data=[{"status": "running", "user_id": "user-1", "scan_config": {}}]
                    )
                if self.table_name == "scan_pages":
                    return SimpleNamespace(data=[{"id": "page-1"}])
                if self.table_name == "findings":
                    row_id = f"finding-{len(persisted_findings) + 1}"
                    persisted_findings.append({"id": row_id, **self._payload})
                    return SimpleNamespace(data=[{"id": row_id}])
                if self.table_name == "ai_investigations":
                    persisted_investigations.append(self._payload)
                    return SimpleNamespace(data=[{"id": "inv-1"}])
                if self.table_name == "scans":
                    persisted_scans.append(self._payload)
                    return SimpleNamespace(data=[{"id": "scan-demo-1"}])
                return SimpleNamespace(data=[])

        mock_client = SimpleNamespace(table=lambda name: _MockQuery(name))
        mock_gemini_payload = {
            "finding_guidance": [
                {
                    "index": 1,
                    "probable_cause": "Fixed pixel width overrides container bounds.",
                    "recommended_solution": "Use responsive width and max-width constraints.",
                    "css_fix": "#overflow-banner { width: 100%; max-width: 100%; }",
                }
            ],
            "ux_recommendations": [
                {
                    "title": "Improve visual hierarchy between cards",
                    "description": "Increase vertical spacing between stacked sections.",
                    "severity": "low",
                    "element_selector": "body",
                    "suggested_repair": "Add gap: 24px between primary sections.",
                    "confidence": 75,
                }
            ],
        }

        scan_id = "scan-e2e-visual-1"
        scan_event_bus.clear_scan(scan_id)
        with (
            patch.object(db, "require_supabase_client", return_value=mock_client),
            patch.object(visual_tester, "validate_scan_target_url", return_value=None),
            patch.object(scanner, "validate_scan_target_url", return_value=None),
            patch.object(ai_service, "get_gemini_api_key", return_value="fake-gemini-key"),
            patch.object(ai_service, "_call_gemini", return_value=(mock_gemini_payload, "gemini-2.5-flash")),
        ):
            asyncio.run(
                scanner.run_scan_job(
                    scan_id=scan_id,
                    start_url=f"{self.base_url}/defective",
                    page_limit=1,
                    crawl_depth=1,
                    viewports=["desktop", "mobile"],
                    testing_modules={
                        "functional": True,
                        "visual": True,
                        "security": False,
                        "accessibility": True,
                        "ai_investigation": True,
                    },
                )
            )

        # Verify SSE buffered events contain start, browser statuses, previews, findings, completion
        history, _, terminal, unsub = scan_event_bus.subscribe(scan_id)
        unsub()
        event_types = [ev["type"] for ev in history]
        self.assertTrue(terminal)
        self.assertIn("scan_started", event_types)
        self.assertIn("browser_status", event_types)
        self.assertIn("viewport_started", event_types)
        self.assertIn("screenshot_preview", event_types)
        self.assertIn("finding_detected", event_types)
        self.assertIn("scan_completed", event_types)

        preview_events = [ev for ev in history if ev["type"] == "screenshot_preview"]
        self.assertEqual(len(preview_events), 2)
        for pev in preview_events:
            self.assertTrue(str(pev["data"]["image_data_url"]).startswith("data:image/webp;base64,"))

        # Verify DB persistence stored structured visual metadata without screenshot binaries
        visual_rows = [f for f in persisted_findings if f.get("category") == "visual"]
        self.assertGreater(len(visual_rows), 5)
        for row in visual_rows:
            meta = row.get("visual_metadata")
            self.assertIsInstance(meta, dict)
            self.assertNotIn("screenshot_data_url", str(meta))
            self.assertIn(meta.get("detection_source"), ("deterministic", "ai_recommendation"))
            self.assertIn(meta.get("viewport"), ("desktop", "mobile"))

        sources = {f["visual_metadata"]["detection_source"] for f in visual_rows}
        self.assertIn("deterministic", sources)
        self.assertIn("ai_recommendation", sources)
        self.assertGreater(len(persisted_investigations), 0)

        # Verify FastAPI SSE & temporary screenshot & Pixelmatch API endpoints with auth override
        fake_user = AuthenticatedUser(id="user-1", email="dev@example.com")
        main.app.dependency_overrides[get_current_user] = lambda: fake_user
        try:
            fake_scan = SimpleNamespace(
                id=scan_id,
                user_id="user-1",
                website_url=f"{self.base_url}/defective",
                status="completed",
                progress=100,
                testing_modules={"visual": True},
                scan_config={"viewports": ["desktop", "mobile"]},
                pages_discovered=1,
                pages_tested=1,
                pages_skipped=0,
                total_issues=len(persisted_findings),
                error_message=None,
                created_at="2026-12-18T00:00:00+00:00",
                completed_at="2026-12-18T00:00:05+00:00",
            )
            with patch.object(main, "get_scan", return_value=fake_scan):
                api_client = TestClient(main.app)
                shot_resp = api_client.get(f"/api/scans/{scan_id}/screenshots/desktop")
                self.assertEqual(shot_resp.status_code, 200)
                self.assertEqual(shot_resp.headers["content-type"], "image/webp")

                sse_resp = api_client.get(f"/api/scans/{scan_id}/events")
                self.assertEqual(sse_resp.status_code, 200)
                self.assertIn("event: scan_completed", sse_resp.text)

                cmp_resp = api_client.post(
                    "/api/visual/compare",
                    files={
                        "before_image": ("before.png", _make_sample_png(50, 50, (255, 255, 255)), "image/png"),
                        "after_image": ("after.png", _make_sample_png(50, 50, (94, 214, 193)), "image/png"),
                    },
                )
                self.assertEqual(cmp_resp.status_code, 200)
                cmp_data = cmp_resp.json()
                self.assertEqual(cmp_data["mismatch_pixels"], 2500)
                self.assertTrue(cmp_data["diff_data_url"].startswith("data:image/png;base64,"))
        finally:
            main.app.dependency_overrides.clear()
            temp_screenshot_store.cleanup_scan(scan_id)
            scan_event_bus.clear_scan(scan_id)
