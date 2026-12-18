"""Temporary screenshot annotation (Pillow), Pixelmatch diffing, and ephemeral storage."""

from __future__ import annotations

import base64
import io
import shutil
import tempfile
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont
from pixelmatch.contrib.PIL import pixelmatch

SEVERITY_COLORS: dict[str, tuple[int, int, int, int]] = {
    "critical": (220, 38, 38, 255),
    "high": (228, 92, 100, 255),
    "medium": (229, 165, 69, 255),
    "low": (22, 127, 112, 255),
    "info": (104, 122, 118, 255),
}

DEFAULT_TTL_SECONDS = 900.0  # 15 minutes max retention for temporary preview artifacts
MAX_TRACKED_SCANS = 25


@dataclass
class TempScreenshotEntry:
    scan_id: str
    viewport: str
    page_url: str
    file_path: Path
    mime_type: str
    width: int
    height: int
    annotated: bool
    findings_count: int
    expires_at: float


class EphemeralScreenshotStore:
    """Thread-safe temporary filesystem store for active/recent scan previews.

    Screenshots never enter Supabase PostgreSQL or external object storage and are
    automatically purged on expiration, scan cleanup, or application shutdown.
    """

    def __init__(self, ttl_seconds: float = DEFAULT_TTL_SECONDS) -> None:
        self._ttl_seconds = ttl_seconds
        self._lock = threading.Lock()
        self._scan_dirs: dict[str, Path] = {}
        self._entries: dict[tuple[str, str], TempScreenshotEntry] = {}

    def _prune_locked(self, now: float) -> None:
        expired_keys = [
            key for key, entry in self._entries.items() if entry.expires_at <= now
        ]
        for key in expired_keys:
            entry = self._entries.pop(key, None)
            if entry and entry.file_path.exists():
                entry.file_path.unlink(missing_ok=True)

        active_scan_ids = {scan_id for scan_id, _ in self._entries}
        for scan_id in list(self._scan_dirs.keys()):
            if scan_id not in active_scan_ids:
                folder = self._scan_dirs.pop(scan_id, None)
                if folder and folder.exists():
                    shutil.rmtree(folder, ignore_errors=True)

        while len(self._scan_dirs) > MAX_TRACKED_SCANS:
            oldest_scan_id = next(iter(self._scan_dirs))
            self._remove_scan_locked(oldest_scan_id)

    def _remove_scan_locked(self, scan_id: str) -> None:
        keys = [key for key in self._entries if key[0] == scan_id]
        for key in keys:
            self._entries.pop(key, None)
        folder = self._scan_dirs.pop(scan_id, None)
        if folder and folder.exists():
            shutil.rmtree(folder, ignore_errors=True)

    def put_screenshot(
        self,
        *,
        scan_id: str,
        viewport: str,
        page_url: str,
        image_bytes: bytes,
        mime_type: str = "image/webp",
        width: int = 0,
        height: int = 0,
        annotated: bool = False,
        findings_count: int = 0,
    ) -> TempScreenshotEntry:
        now = time.monotonic()
        ext = ".webp" if "webp" in mime_type else ".png"
        with self._lock:
            self._prune_locked(now)
            folder = self._scan_dirs.get(scan_id)
            if folder is None or not folder.exists():
                folder = Path(tempfile.mkdtemp(prefix=f"bughunter_{scan_id[:8]}_"))
                self._scan_dirs[scan_id] = folder
            safe_viewport = "".join(ch for ch in viewport if ch.isalnum() or ch in ("_", "-"))
            target_path = folder / f"{safe_viewport}{ext}"
            target_path.write_bytes(image_bytes)
            entry = TempScreenshotEntry(
                scan_id=scan_id,
                viewport=viewport,
                page_url=page_url,
                file_path=target_path,
                mime_type=mime_type,
                width=width,
                height=height,
                annotated=annotated,
                findings_count=findings_count,
                expires_at=now + self._ttl_seconds,
            )
            self._entries[(scan_id, viewport)] = entry
            return entry

    def get_screenshot_bytes(self, scan_id: str, viewport: str) -> tuple[bytes, TempScreenshotEntry] | None:
        now = time.monotonic()
        with self._lock:
            self._prune_locked(now)
            entry = self._entries.get((scan_id, viewport))
            if entry is None or not entry.file_path.is_file():
                return None
            return entry.file_path.read_bytes(), entry

    def cleanup_scan(self, scan_id: str) -> None:
        with self._lock:
            self._remove_scan_locked(scan_id)

    def cleanup_all(self) -> None:
        with self._lock:
            for scan_id in list(self._scan_dirs.keys()):
                self._remove_scan_locked(scan_id)


temp_screenshot_store = EphemeralScreenshotStore()


def to_data_url(image_bytes: bytes, mime_type: str = "image/webp") -> str:
    encoded = base64.b64encode(image_bytes).decode("ascii")
    return f"data:{mime_type};base64,{encoded}"


def annotate_screenshot_with_findings(
    raw_png_bytes: bytes,
    findings: list[dict[str, Any]],
    *,
    output_format: str = "WEBP",
) -> tuple[bytes, int, int, int]:
    """Draw bounding boxes and badges around affected elements on a temporary screenshot.

    Returns `(encoded_bytes, width, height, drawn_annotations_count)`.
    """
    with Image.open(io.BytesIO(raw_png_bytes)) as base_img:
        canvas = base_img.convert("RGBA")
        width, height = canvas.size
        overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay)
        font = ImageFont.load_default()

        drawn = 0
        for idx, item in enumerate(findings, start=1):
            box = item.get("bounding_box")
            if not isinstance(box, dict):
                continue
            try:
                x = float(box.get("x", 0))
                y = float(box.get("y", 0))
                w = float(box.get("width", 0))
                h = float(box.get("height", 0))
            except (TypeError, ValueError):
                continue

            if w <= 0 or h <= 0:
                continue

            x1 = max(1, min(width - 2, int(round(x))))
            y1 = max(1, min(height - 2, int(round(y))))
            x2 = max(x1 + 2, min(width - 1, int(round(x + w))))
            y2 = max(y1 + 2, min(height - 1, int(round(y + h))))

            severity = str(item.get("severity") or "medium").lower()
            stroke = SEVERITY_COLORS.get(severity, SEVERITY_COLORS["medium"])
            fill = (stroke[0], stroke[1], stroke[2], 38)

            draw.rectangle([x1, y1, x2, y2], fill=fill, outline=stroke, width=3)

            badge_text = f"#{idx}"
            text_bbox = draw.textbbox((0, 0), badge_text, font=font)
            tw = (text_bbox[2] - text_bbox[0]) + 10
            th = (text_bbox[3] - text_bbox[1]) + 6
            bx1 = x1
            by1 = y1 - th - 2 if y1 >= th + 4 else y1 + 2
            bx2 = min(width - 1, bx1 + tw)
            by2 = min(height - 1, by1 + th)
            draw.rectangle([bx1, by1, bx2, by2], fill=stroke)
            draw.text((bx1 + 5, by1 + 3), badge_text, fill=(255, 255, 255, 255), font=font)
            drawn += 1

        combined = Image.alpha_composite(canvas, overlay).convert("RGB")
        output = io.BytesIO()
        fmt = output_format.upper()
        if fmt == "WEBP":
            combined.save(output, format="WEBP", quality=82, method=4)
        else:
            combined.save(output, format="PNG", optimize=True)
        return output.getvalue(), width, height, drawn


def compare_screenshots_with_pixelmatch(
    before_bytes: bytes,
    after_bytes: bytes,
    *,
    threshold: float = 0.1,
    output_format: str = "PNG",
) -> dict[str, Any]:
    """Compare before/after screenshots via Pixelmatch when both captures exist."""
    with Image.open(io.BytesIO(before_bytes)) as img_a_raw, Image.open(
        io.BytesIO(after_bytes)
    ) as img_b_raw:
        before_size = img_a_raw.size
        after_size = img_b_raw.size
        dimensions_matched = before_size == after_size

        target_w = max(before_size[0], after_size[0])
        target_h = max(before_size[1], after_size[1])

        canvas_a = Image.new("RGBA", (target_w, target_h), (248, 250, 249, 255))
        canvas_b = Image.new("RGBA", (target_w, target_h), (248, 250, 249, 255))
        canvas_a.paste(img_a_raw.convert("RGBA"), (0, 0))
        canvas_b.paste(img_b_raw.convert("RGBA"), (0, 0))

        diff_img = Image.new("RGBA", (target_w, target_h))
        mismatch_pixels = int(
            pixelmatch(
                canvas_a,
                canvas_b,
                diff_img,
                threshold=threshold,
                includeAA=False,
            )
        )
        total_pixels = target_w * target_h
        mismatch_percentage = (
            round((mismatch_pixels / total_pixels) * 100.0, 2) if total_pixels else 0.0
        )

        out = io.BytesIO()
        fmt = output_format.upper()
        if fmt == "WEBP":
            diff_img.convert("RGB").save(out, format="WEBP", quality=85)
            mime_type = "image/webp"
        else:
            diff_img.save(out, format="PNG", optimize=True)
            mime_type = "image/png"

        return {
            "mismatch_pixels": mismatch_pixels,
            "total_pixels": total_pixels,
            "mismatch_percentage": mismatch_percentage,
            "dimensions_matched": dimensions_matched,
            "before_dimensions": {"width": before_size[0], "height": before_size[1]},
            "after_dimensions": {"width": after_size[0], "height": after_size[1]},
            "diff_mime_type": mime_type,
            "diff_bytes": out.getvalue(),
        }
