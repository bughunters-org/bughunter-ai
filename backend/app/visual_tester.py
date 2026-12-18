"""Headless Chromium (Playwright) UI & Visual Testing engine."""

from __future__ import annotations

import asyncio
import ipaddress
import os
import socket
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Awaitable
from urllib.parse import urlparse

from playwright.async_api import async_playwright

VIEWPORT_SPECS: dict[str, tuple[int, int]] = {
    "desktop": (1440, 900),
    "tablet": (768, 1024),
    "mobile": (375, 812),
}

MAX_CONCURRENT_BROWSERS = 2
_BROWSER_SEMAPHORE = asyncio.Semaphore(MAX_CONCURRENT_BROWSERS)
_MUTATING_HTTP_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


@dataclass
class ViewportAuditResult:
    viewport: str
    width: int
    height: int
    raw_png_bytes: bytes
    findings: list[dict[str, Any]] = field(default_factory=list)
    metrics: dict[str, Any] = field(default_factory=dict)


@dataclass
class BrowserPageRenderResult:
    requested_url: str
    final_url: str
    http_status: int | None
    load_time_ms: int
    page_title: str | None
    rendered_html: str
    response_headers: dict[str, str]
    console_errors: list[str]
    failed_requests: list[dict[str, Any]]
    viewport_results: list[ViewportAuditResult]


class TargetValidationError(ValueError):
    """Raised when a scan target or redirect fails authorization/SSRF checks."""


def _is_blocked_ip(ip_str: str) -> bool:
    ip_obj = ipaddress.ip_address(ip_str)
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_scan_target_url(url: str, *, allow_local: bool | None = None) -> None:
    """Validate URL scheme and block SSRF attempts to loopback/private/metadata networks."""
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise TargetValidationError(f"Unsupported or invalid target URL: {url}")

    if allow_local is None:
        allow_local = os.getenv("BUGHUNTER_ALLOW_LOCAL_TARGETS", "").strip().lower() in (
            "1",
            "true",
            "yes",
        )
    if allow_local:
        return

    host = parsed.hostname.strip().lower()
    if host in ("localhost", "localhost.localdomain") or host.endswith(".local"):
        raise TargetValidationError(
            f"Target host '{host}' is a restricted local address."
        )

    try:
        ipaddress.ip_address(host)
        is_literal_ip = True
    except ValueError:
        is_literal_ip = False

    if is_literal_ip:
        if _is_blocked_ip(host):
            raise TargetValidationError(
                f"Target IP '{host}' is in a restricted private/loopback range."
            )
        return

    try:
        addr_infos = socket.getaddrinfo(host, None)
    except OSError:
        # Let browser surface DNS resolution failure cleanly as a page-level error
        return

    for info in addr_infos:
        resolved_ip = str(info[4][0]).split("%", 1)[0]
        try:
            if _is_blocked_ip(resolved_ip):
                raise TargetValidationError(
                    f"Target host '{host}' resolves to restricted network address {resolved_ip}."
                )
        except ValueError:
            continue


_VISUAL_AUDIT_JS = r"""
async (params) => {
  const { viewportName, viewportWidth, viewportHeight, failedFontUrls } = params;
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 2500))
      ]);
    }
  } catch (_) {}

  const vw = window.innerWidth || viewportWidth;
  const vh = window.innerHeight || viewportHeight;

  function cssSelector(el) {
    if (!el || el.nodeType !== 1) return "body";
    if (el.id) {
      return "#" + CSS.escape(el.id);
    }
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        part = "#" + CSS.escape(cur.id);
        parts.unshift(part);
        break;
      }
      const cls = Array.from(cur.classList || [])
        .filter((c) => c && c.length < 32 && !/[:/\[\]]/.test(c))
        .slice(0, 2);
      if (cls.length) {
        part += "." + cls.map((c) => CSS.escape(c)).join(".");
      } else if (cur.parentElement) {
        const siblings = Array.from(cur.parentElement.children).filter(
          (s) => s.tagName === cur.tagName
        );
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(part);
      if (cur.tagName === "BODY") break;
      cur = cur.parentElement;
      depth += 1;
    }
    return parts.join(" > ");
  }

  function isSrOnly(el, style, rect) {
    if (style.clip === "rect(0px, 0px, 0px, 0px)") return true;
    if (style.clipPath && style.clipPath.includes("inset(50%)")) return true;
    if (rect.width <= 2 && rect.height <= 2 && style.overflow === "hidden") return true;
    return false;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.getAttribute("aria-hidden") === "true" || el.hidden) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
    if (parseFloat(style.opacity || "1") <= 0.02) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    if (isSrOnly(el, style, rect)) return false;
    return true;
  }

  function hasClippedAncestorX(el) {
    let cur = el.parentElement;
    while (cur && cur !== document.documentElement) {
      const st = window.getComputedStyle(cur);
      if (st.overflowX === "hidden" || st.overflowX === "clip" || st.overflowX === "auto" || st.overflowX === "scroll") {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function hasScrollableAncestor(el) {
    let cur = el.parentElement;
    while (cur && cur !== document.documentElement) {
      const st = window.getComputedStyle(cur);
      if (
        st.overflowX === "auto" || st.overflowX === "scroll" ||
        st.overflowY === "auto" || st.overflowY === "scroll"
      ) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function isFixedOrStickyContext(el) {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const pos = window.getComputedStyle(cur).position;
      if (pos === "fixed" || pos === "sticky") return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function roundBox(rect) {
    return {
      x: Math.round(rect.left * 10) / 10,
      y: Math.round(rect.top * 10) / 10,
      width: Math.round(rect.width * 10) / 10,
      height: Math.round(rect.height * 10) / 10
    };
  }

  function directText(el) {
    let text = "";
    for (const node of el.childNodes) {
      if (node.nodeType === 3) text += node.textContent || "";
    }
    return text.trim();
  }

  function parseRgba(str) {
    const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(str || "");
    if (!m) return null;
    return {
      r: parseInt(m[1], 10),
      g: parseInt(m[2], 10),
      b: parseInt(m[3], 10),
      a: m[4] === undefined ? 1 : parseFloat(m[4])
    };
  }

  function luminance(c) {
    const channel = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  }

  function contrastRatio(fg, bg) {
    const l1 = luminance(fg);
    const l2 = luminance(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function effectiveBackground(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const st = window.getComputedStyle(cur);
      if (st.backgroundImage && st.backgroundImage !== "none") {
        return null; // avoid false positives over gradients/photos
      }
      const parsed = parseRgba(st.backgroundColor);
      if (parsed && parsed.a >= 0.85) {
        return parsed;
      }
      cur = cur.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  const findings = [];
  const seenKeys = new Set();
  function pushFinding(key, item) {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    findings.push(item);
  }

  const allElements = Array.from(document.querySelectorAll("body *"));

  // 1. Horizontal overflow & 2. Elements extending outside the viewport
  const docScrollW = Math.max(
    document.documentElement ? document.documentElement.scrollWidth : 0,
    document.body ? document.body.scrollWidth : 0
  );
  const overflowingEls = [];
  for (const el of allElements) {
    if (!isVisible(el)) continue;
    if (el.tagName === "SCRIPT" || el.tagName === "STYLE" || el.tagName === "SVG") continue;
    if (hasClippedAncestorX(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.right > vw + 2 || rect.left < -2) {
      // Skip large wrapper containers if a narrower child actually causes the overflow
      overflowingEls.push({ el, rect, overflowPx: Math.round(Math.max(rect.right - vw, -rect.left)) });
    }
  }

  if (docScrollW > vw + 2) {
    const deepest = overflowingEls.filter(
      (cand) => !overflowingEls.some((other) => other.el !== cand.el && cand.el.contains(other.el))
    );
    const offender = deepest[0] || overflowingEls[0];
    const sel = offender ? cssSelector(offender.el) : "documentElement";
    pushFinding(`horizontal_overflow:${viewportName}`, {
      defect_type: "horizontal_overflow",
      category: "visual",
      severity: "high",
      title: `Horizontal page overflow on ${viewportName} (${vw}px)`,
      description: `Document scroll width (${docScrollW}px) exceeds the ${viewportName} viewport width (${vw}px) by ${docScrollW - vw}px.${offender ? ` Offending element: ${sel}.` : ""}`,
      element_selector: sel,
      viewport: viewportName,
      bounding_box: offender ? roundBox(offender.rect) : { x: 0, y: 0, width: vw, height: Math.min(vh, 120) },
      confidence: 98.0,
      probable_cause: "A fixed-width element, unbreakable text, or unconstrained horizontal container exceeds the viewport width.",
      impact: "Visitors must scroll horizontally and content is pushed off-screen.",
      recommended_solution: "Replace fixed pixel widths with max-width: 100%, flex-wrap: wrap, or box-sizing: border-box.",
      suggested_repair: `${sel} { max-width: 100%; box-sizing: border-box; }`,
      evidence: {
        scroll_width: docScrollW,
        viewport_width: vw,
        overflow_px: docScrollW - vw,
        viewport_dimensions: { width: vw, height: vh }
      }
    });
  }

  const outOfViewportDeepest = overflowingEls.filter(
    (cand) => !overflowingEls.some((other) => other.el !== cand.el && cand.el.contains(other.el))
  );
  for (const item of outOfViewportDeepest.slice(0, 3)) {
    const sel = cssSelector(item.el);
    if (seenKeys.has(`horizontal_overflow:${viewportName}`) && item === outOfViewportDeepest[0]) {
      continue;
    }
    pushFinding(`outside_viewport:${sel}`, {
      defect_type: "outside_viewport",
      category: "visual",
      severity: "medium",
      title: `Element extends outside ${viewportName} viewport`,
      description: `Element '${sel}' extends ${item.overflowPx}px past the visible ${viewportName} boundary (right=${Math.round(item.rect.right)}px vs ${vw}px).`,
      element_selector: sel,
      viewport: viewportName,
      bounding_box: roundBox(item.rect),
      confidence: 95.0,
      probable_cause: "Absolute positioning, negative margins, or oversized fixed width pushed this element off-screen.",
      impact: "Content or controls may be cut off or unreachable.",
      recommended_solution: "Constrain element width and positioning relative to the viewport.",
      suggested_repair: `${sel} { max-width: 100%; right: auto; }`,
      evidence: {
        rect: roundBox(item.rect),
        viewport_width: vw,
        overflow_px: item.overflowPx
      }
    });
  }

  // 3. Overlapping UI elements
  const overlapCandidates = [];
  const interactiveOrTextSel = "h1, h2, h3, h4, h5, h6, p, a, button, label, input:not([type='hidden']), select, textarea, [role='button']";
  for (const el of document.querySelectorAll(interactiveOrTextSel)) {
    if (!isVisible(el)) continue;
    const style = window.getComputedStyle(el);
    if (style.pointerEvents === "none") continue;
    const isInput = ["INPUT", "SELECT", "TEXTAREA", "BUTTON", "A"].includes(el.tagName) || el.getAttribute("role") === "button";
    const hasText = directText(el).length > 0 || (el.innerText || "").trim().length > 0;
    if (!isInput && !hasText) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 12) continue;
    if (rect.bottom < 0 || rect.top > vh * 2.5) continue;
    overlapCandidates.push({ el, rect, fixedRoot: isFixedOrStickyContext(el), isInput });
  }

  let overlapCount = 0;
  for (let i = 0; i < overlapCandidates.length && overlapCount < 4; i++) {
    const a = overlapCandidates[i];
    for (let j = i + 1; j < overlapCandidates.length && overlapCount < 4; j++) {
      const b = overlapCandidates[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (a.fixedRoot !== b.fixedRoot) continue; // avoid flagging intentional sticky header over scrolling page

      const ix1 = Math.max(a.rect.left, b.rect.left);
      const iy1 = Math.max(a.rect.top, b.rect.top);
      const ix2 = Math.min(a.rect.right, b.rect.right);
      const iy2 = Math.min(a.rect.bottom, b.rect.bottom);
      const iw = ix2 - ix1;
      const ih = iy2 - iy1;
      if (iw < 12 || ih < 12) continue;

      const areaA = a.rect.width * a.rect.height;
      const areaB = b.rect.width * b.rect.height;
      const overlapArea = iw * ih;
      const ratio = overlapArea / Math.min(areaA, areaB);
      if (ratio < 0.2) continue;

      const selA = cssSelector(a.el);
      const selB = cssSelector(b.el);
      const unionRect = {
        x: Math.round(Math.min(a.rect.left, b.rect.left)),
        y: Math.round(Math.min(a.rect.top, b.rect.top)),
        width: Math.round(Math.max(a.rect.right, b.rect.right) - Math.min(a.rect.left, b.rect.left)),
        height: Math.round(Math.max(a.rect.bottom, b.rect.bottom) - Math.min(a.rect.top, b.rect.top))
      };
      overlapCount += 1;
      pushFinding(`overlap:${selA}:${selB}`, {
        defect_type: "overlapping_elements",
        category: "visual",
        severity: a.isInput || b.isInput ? "high" : "medium",
        title: `Overlapping UI elements on ${viewportName}`,
        description: `Elements '${selA}' and '${selB}' overlap by ${Math.round(iw)}x${Math.round(ih)}px (${Math.round(ratio * 100)}% of smaller element).`,
        element_selector: selA,
        viewport: viewportName,
        bounding_box: unionRect,
        confidence: 92.0,
        probable_cause: "Negative margins, absolute positioning, or rigid heights cause sibling elements to collide.",
        impact: "Text becomes illegible or adjacent controls block each other.",
        recommended_solution: "Use flex/grid gap spacing instead of negative margins or conflicting fixed heights/offsets.",
        suggested_repair: `/* Remove negative offset/fixed height between ${selA} and ${selB}; use layout gap */`,
        evidence: {
          first_selector: selA,
          second_selector: selB,
          overlap_px: { width: Math.round(iw), height: Math.round(ih) },
          overlap_ratio: Math.round(ratio * 100) / 100
        }
      });
    }
  }

  // 4. Clipped or truncated text
  let clippedCount = 0;
  for (const el of document.querySelectorAll("h1, h2, h3, h4, h5, h6, p, span, a, button, label, li, div")) {
    if (clippedCount >= 4) break;
    if (!isVisible(el)) continue;
    if (hasScrollableAncestor(el)) continue;
    const text = directText(el);
    if (!text) continue;
    const st = window.getComputedStyle(el);
    const clipsX = st.overflowX === "hidden" || st.overflowX === "clip";
    const clipsY = st.overflowY === "hidden" || st.overflowY === "clip";
    if (!clipsX && !clipsY) continue;

    const xOverflow = clipsX && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 4;
    const yOverflow = clipsY && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 4;
    const intentionalEllipsis = st.textOverflow === "ellipsis" && st.whiteSpace === "nowrap" && !yOverflow && !/^H[1-3]$/.test(el.tagName);
    if ((xOverflow && !intentionalEllipsis) || yOverflow) {
      const rect = el.getBoundingClientRect();
      const sel = cssSelector(el);
      clippedCount += 1;
      pushFinding(`clipped_text:${sel}`, {
        defect_type: "clipped_text",
        category: "visual",
        severity: "medium",
        title: `Clipped or truncated text on ${viewportName}`,
        description: `Text in '${sel}' overflows its clipped box (scroll=${el.scrollWidth}x${el.scrollHeight} vs client=${el.clientWidth}x${el.clientHeight}).`,
        element_selector: sel,
        viewport: viewportName,
        bounding_box: roundBox(rect),
        confidence: 90.0,
        probable_cause: "overflow: hidden combined with fixed width/height or white-space: nowrap truncates content.",
        impact: "Users cannot read full headings, labels, or descriptions.",
        recommended_solution: "Allow text to wrap naturally or expand container min-height instead of clipping overflow.",
        suggested_repair: `${sel} { overflow: visible; white-space: normal; height: auto; }`,
        evidence: {
          scroll_size: { width: el.scrollWidth, height: el.scrollHeight },
          client_size: { width: el.clientWidth, height: el.clientHeight },
          text_sample: text.slice(0, 80)
        }
      });
    }
  }

  // 5. Covered or inaccessible buttons & 9. Small touch targets
  let coveredCount = 0;
  let smallTouchCount = 0;
  const controls = document.querySelectorAll("button, a[href], input:not([type='hidden']), select, textarea, [role='button']");
  for (const el of controls) {
    if (!isVisible(el)) continue;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    const rect = el.getBoundingClientRect();
    const sel = cssSelector(el);

    // Check covered only inside visible fold
    if (
      coveredCount < 3 &&
      rect.left >= 0 && rect.top >= 0 &&
      rect.right <= vw && rect.bottom <= vh
    ) {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
        const hitStyle = window.getComputedStyle(hit);
        if (hitStyle.pointerEvents !== "none") {
          const hitSel = cssSelector(hit);
          coveredCount += 1;
          pushFinding(`covered:${sel}`, {
            defect_type: "covered_control",
            category: "visual",
            severity: "critical",
            title: `Covered or inaccessible interactive control on ${viewportName}`,
            description: `Interactive control '${sel}' is covered at its center (${Math.round(cx)}, ${Math.round(cy)}) by '${hitSel}'.`,
            element_selector: sel,
            viewport: viewportName,
            bounding_box: roundBox(rect),
            confidence: 96.0,
            probable_cause: "An overlapping container, banner, or z-index layer intercepts pointer events above this control.",
            impact: "Users cannot click or tap this button or link.",
            recommended_solution: "Adjust layout spacing, z-index layering, or pointer-events on decorative overlays.",
            suggested_repair: `${hitSel} { pointer-events: none; /* or reposition out of ${sel}'s bounds */ }`,
            evidence: {
              control_selector: sel,
              covering_selector: hitSel,
              probe_point: { x: Math.round(cx), y: Math.round(cy) }
            }
          });
        }
      }
    }

    // Small touch targets on mobile/tablet (skip inline prose links inside <p>)
    if ((viewportName === "mobile" || viewportName === "tablet") && smallTouchCount < 4) {
      const insideParagraph = el.tagName === "A" && Boolean(el.closest("p"));
      if (!insideParagraph && (rect.width < 43.5 || rect.height < 43.5)) {
        smallTouchCount += 1;
        const minDim = Math.min(rect.width, rect.height);
        pushFinding(`touch_target:${sel}`, {
          defect_type: "small_touch_target",
          category: "visual",
          severity: minDim < 24 ? "high" : "medium",
          title: `Small touch target (${Math.round(rect.width)}x${Math.round(rect.height)}px) on ${viewportName}`,
          description: `Interactive control '${sel}' measures ${Math.round(rect.width)}x${Math.round(rect.height)}px, below the recommended 44x44px touch target minimum.`,
          element_selector: sel,
          viewport: viewportName,
          bounding_box: roundBox(rect),
          confidence: 96.0,
          probable_cause: "Insufficient padding or explicit small dimensions on mobile interactive controls.",
          impact: "Touch users frequently miss or mis-tap the control.",
          recommended_solution: "Increase minimum clickable dimensions or padding to at least 44x44px.",
          suggested_repair: `${sel} { min-width: 44px; min-height: 44px; padding: 10px 14px; }`,
          evidence: {
            measured_size: { width: Math.round(rect.width), height: Math.round(rect.height) },
            recommended_min_px: 44
          }
        });
      }
    }
  }

  // 6. Broken images & 7. Distorted images
  for (const img of document.querySelectorAll("img")) {
    const st = window.getComputedStyle(img);
    if (st.display === "none" || st.visibility === "hidden") continue;
    const rect = img.getBoundingClientRect();
    const sel = cssSelector(img);
    const src = img.currentSrc || img.getAttribute("src") || "";

    if (img.complete && img.naturalWidth === 0) {
      if (rect.width <= 2 && rect.height <= 2) continue;
      pushFinding(`broken_img:${sel}:${src}`, {
        defect_type: "broken_image",
        category: "visual",
        severity: "high",
        title: `Broken image on ${viewportName}`,
        description: `Image '${sel}' failed to render (naturalWidth=0, src='${src.slice(0, 140)}').`,
        element_selector: sel,
        viewport: viewportName,
        bounding_box: rect.width > 0 && rect.height > 0 ? roundBox(rect) : { x: Math.max(0, rect.left), y: Math.max(0, rect.top), width: 48, height: 48 },
        confidence: 99.0,
        probable_cause: "Broken image URL, 404/CORS error, or corrupt image payload.",
        impact: "Visitors see a broken image placeholder or empty visual gap.",
        recommended_solution: "Verify the image asset path, deployment URL, and MIME type.",
        suggested_repair: `<!-- Verify valid src attribute and deployed asset for ${sel} -->`,
        evidence: {
          src: src.slice(0, 200),
          natural_size: { width: img.naturalWidth, height: img.naturalHeight },
          rendered_size: { width: Math.round(rect.width), height: Math.round(rect.height) }
        }
      });
      continue;
    }

    if (
      img.naturalWidth > 24 && img.naturalHeight > 24 &&
      rect.width > 24 && rect.height > 24 &&
      !["cover", "contain", "scale-down"].includes(st.objectFit)
    ) {
      const naturalRatio = img.naturalWidth / img.naturalHeight;
      const renderedRatio = rect.width / rect.height;
      const distortion = Math.abs(renderedRatio - naturalRatio) / naturalRatio;
      if (distortion > 0.35) {
        pushFinding(`distorted_img:${sel}`, {
          defect_type: "distorted_image",
          category: "visual",
          severity: "medium",
          title: `Distorted image aspect ratio on ${viewportName}`,
          description: `Image '${sel}' renders at ${Math.round(rect.width)}x${Math.round(rect.height)}px (ratio ${renderedRatio.toFixed(2)}) vs natural ${img.naturalWidth}x${img.naturalHeight}px (ratio ${naturalRatio.toFixed(2)}).`,
          element_selector: sel,
          viewport: viewportName,
          bounding_box: roundBox(rect),
          confidence: 93.0,
          probable_cause: "Both explicit width and height were forced without object-fit: cover/contain.",
          impact: "Image appears visibly stretched or squished.",
          recommended_solution: "Set height: auto or apply object-fit: cover / contain.",
          suggested_repair: `${sel} { object-fit: cover; /* or height: auto; */ }`,
          evidence: {
            natural_size: { width: img.naturalWidth, height: img.naturalHeight },
            rendered_size: { width: Math.round(rect.width), height: Math.round(rect.height) },
            object_fit: st.objectFit,
            distortion_ratio: Math.round(distortion * 100) / 100
          }
        });
      }
    }
  }

  // 8. Responsive layout problems
  const hasViewportMeta = Boolean(document.querySelector("meta[name='viewport' i]"));
  if ((viewportName === "mobile" || viewportName === "tablet") && !hasViewportMeta) {
    pushFinding(`missing_viewport_meta:${viewportName}`, {
      defect_type: "responsive_layout",
      category: "visual",
      severity: "high",
      title: "Missing responsive viewport meta tag",
      description: `Document lacks <meta name="viewport"> when rendered on ${viewportName} (${vw}px).`,
      element_selector: "head",
      viewport: viewportName,
      bounding_box: { x: 0, y: 0, width: vw, height: 64 },
      confidence: 100.0,
      probable_cause: "HTML <head> omits responsive viewport scaling directives.",
      impact: "Mobile devices zoom out to desktop layout width, shrinking text and controls.",
      recommended_solution: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.',
      suggested_repair: '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
      evidence: { has_viewport_meta: false, viewport: viewportName }
    });
  }

  if (viewportName === "mobile") {
    for (const container of document.querySelectorAll("section, main, div")) {
      if (!isVisible(container)) continue;
      const st = window.getComputedStyle(container);
      if (st.display !== "grid" && st.display !== "flex") continue;
      const children = Array.from(container.children).filter((c) => isVisible(c));
      if (children.length < 2) continue;
      const firstRow = children.filter((c) => Math.abs(c.getBoundingClientRect().top - children[0].getBoundingClientRect().top) < 12);
      if (firstRow.length >= 2) {
        const squeezed = firstRow.find((c) => {
          const r = c.getBoundingClientRect();
          const txt = (c.innerText || "").trim();
          return r.width < 115 && txt.length > 24 && r.height > 70;
        });
        if (squeezed) {
          const sel = cssSelector(container);
          pushFinding(`responsive_crush:${sel}`, {
            defect_type: "responsive_layout",
            category: "visual",
            severity: "medium",
            title: "Multi-column layout fails to stack on mobile",
            description: `Container '${sel}' keeps ${firstRow.length} side-by-side columns at ${vw}px width, compressing content to ${Math.round(squeezed.getBoundingClientRect().width)}px wide.`,
            element_selector: sel,
            viewport: viewportName,
            bounding_box: roundBox(container.getBoundingClientRect()),
            confidence: 88.0,
            probable_cause: "Flex/grid container omits mobile wrapping or responsive single-column breakpoint.",
            impact: "Text wraps awkwardly into narrow vertical strips on mobile.",
            recommended_solution: "Stack columns on small viewports with flex-wrap: wrap or a mobile single-column grid.",
            suggested_repair: `@media (max-width: 767px) { ${sel} { flex-direction: column; grid-template-columns: 1fr; } }`,
            evidence: {
              columns_in_row: firstRow.length,
              squeezed_width_px: Math.round(squeezed.getBoundingClientRect().width),
              viewport_width: vw
            }
          });
          break;
        }
      }
    }
  }

  // 10. Unreadable text (tiny font size or low contrast on verifiable solid background)
  let unreadableCount = 0;
  for (const el of document.querySelectorAll("p, span, a, button, label, li, td, th, h1, h2, h3, h4, h5, h6")) {
    if (unreadableCount >= 4) break;
    if (!isVisible(el)) continue;
    const text = directText(el);
    if (text.length < 3) continue;
    const st = window.getComputedStyle(el);
    const fontSize = parseFloat(st.fontSize || "16");
    const rect = el.getBoundingClientRect();
    const sel = cssSelector(el);

    if (fontSize > 0 && fontSize < 12) {
      unreadableCount += 1;
      pushFinding(`small_font:${sel}`, {
        defect_type: "unreadable_text",
        category: "visual",
        severity: fontSize < 10 ? "high" : "medium",
        title: `Unreadable small text (${fontSize.toFixed(1)}px) on ${viewportName}`,
        description: `Text in '${sel}' uses computed font-size ${fontSize.toFixed(1)}px, below the 12px legibility baseline.`,
        element_selector: sel,
        viewport: viewportName,
        bounding_box: roundBox(rect),
        confidence: 92.0,
        probable_cause: "Small explicit pixel font-size or unscaled CSS rule.",
        impact: "Body/UI copy is difficult to read, especially on mobile and HiDPI screens.",
        recommended_solution: "Increase font-size to at least 14px for body copy and 12px minimum for secondary labels.",
        suggested_repair: `${sel} { font-size: 14px; line-height: 1.5; }`,
        evidence: { font_size_px: fontSize, text_sample: text.slice(0, 60) }
      });
      continue;
    }

    const fg = parseRgba(st.color);
    const bg = effectiveBackground(el);
    if (fg && fg.a >= 0.85 && bg) {
      const ratio = contrastRatio(fg, bg);
      const fontWeight = parseInt(st.fontWeight || "400", 10);
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRatio = isLarge ? 3.0 : 4.5;
      if (ratio < minRatio) {
        unreadableCount += 1;
        pushFinding(`low_contrast:${sel}`, {
          defect_type: "unreadable_text",
          category: "visual",
          severity: ratio < 2.5 ? "high" : "medium",
          title: `Low text contrast (${ratio.toFixed(2)}:1) on ${viewportName}`,
          description: `Text in '${sel}' has contrast ratio ${ratio.toFixed(2)}:1 (minimum ${minRatio}:1 required). Color ${st.color} on rgb(${bg.r}, ${bg.g}, ${bg.b}).`,
          element_selector: sel,
          viewport: viewportName,
          bounding_box: roundBox(rect),
          confidence: 91.0,
          probable_cause: "Insufficient luminance difference between foreground text color and background surface.",
          impact: "Text blends into the background and fails legibility guidelines.",
          recommended_solution: "Darken text or increase contrast against the container background to >= 4.5:1.",
          suggested_repair: `${sel} { color: #172522; }`,
          evidence: {
            contrast_ratio: Math.round(ratio * 100) / 100,
            required_ratio: minRatio,
            fg_color: st.color,
            bg_color: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
            text_sample: text.slice(0, 60)
          }
        });
      }
    }
  }

  // 11. Failed font loading
  const errorFonts = [];
  if (document.fonts) {
    for (const face of document.fonts) {
      if (face.status === "error") {
        errorFonts.push(face.family);
      }
    }
  }
  const combinedFailedFonts = Array.from(new Set([...errorFonts, ...(failedFontUrls || [])]));
  if (combinedFailedFonts.length > 0) {
    pushFinding(`failed_fonts:${viewportName}`, {
      defect_type: "failed_font_loading",
      category: "visual",
      severity: "medium",
      title: `Failed webfont loading on ${viewportName}`,
      description: `Failed to load ${combinedFailedFonts.length} font resource(s): ${combinedFailedFonts.slice(0, 3).join(", ")}.`,
      element_selector: "head",
      viewport: viewportName,
      bounding_box: { x: 0, y: 0, width: vw, height: 56 },
      confidence: 96.0,
      probable_cause: "Missing font asset URL, blocked CORS font header, or broken @font-face source.",
      impact: "Page falls back to system fonts, altering typography metrics and spacing.",
      recommended_solution: "Verify font URLs, serve Access-Control-Allow-Origin headers, and include font-display: swap.",
      suggested_repair: "/* Verify @font-face src URLs and CORS headers for webfonts */",
      evidence: { failed_fonts: combinedFailedFonts }
    });
  }

  return {
    findings,
    metrics: {
      scroll_width: docScrollW,
      viewport_width: vw,
      viewport_height: vh,
      has_viewport_meta: hasViewportMeta,
      images_count: document.querySelectorAll("img").length
    }
  };
}
"""


async def inspect_page_with_playwright(
    url: str,
    *,
    viewports: list[str],
    allow_local: bool | None = None,
    on_status: Callable[[str, str | None, str], Awaitable[None]] | None = None,
    is_cancelled: Callable[[], Awaitable[bool]] | None = None,
) -> BrowserPageRenderResult:
    """Render a target URL in headless Chromium across selected viewports and audit UI defects."""
    validate_scan_target_url(url, allow_local=allow_local)

    if sys.platform == "win32" and isinstance(
        asyncio.get_running_loop(), asyncio.SelectorEventLoop
    ):
        raise RuntimeError(
            "UI & Visual Testing requires a Windows event loop with subprocess support. "
            "Uvicorn's `--reload` mode selects a SelectorEventLoop that cannot launch "
            "Playwright; restart the backend without `--reload`."
        )

    local_browsers_dir = Path(__file__).resolve().parent.parent / ".playwright-browsers"
    if not os.environ.get("PLAYWRIGHT_BROWSERS_PATH") and local_browsers_dir.is_dir():
        os.environ["PLAYWRIGHT_BROWSERS_PATH"] = str(local_browsers_dir)

    requested_viewports = [v for v in viewports if v in VIEWPORT_SPECS] or ["desktop"]

    async with _BROWSER_SEMAPHORE:
        if on_status:
            await on_status("launching", None, "Launching headless Chromium browser")

        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=[
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-gpu",
                ],
            )
            try:
                first_w, first_h = VIEWPORT_SPECS[requested_viewports[0]]
                context = await browser.new_context(
                    viewport={"width": first_w, "height": first_h},
                    user_agent="BugHunterAI-VisualScanner/0.4",
                    ignore_https_errors=False,
                )
                try:
                    page = await context.new_page()
                    console_errors: list[str] = []
                    failed_requests: list[dict[str, Any]] = []
                    failed_font_urls: list[str] = []

                    async def route_guard(route: Any) -> None:
                        req = route.request
                        req_url = req.url
                        if req_url.startswith(("data:", "blob:", "about:")):
                            await route.continue_()
                            return
                        if req.method.upper() in _MUTATING_HTTP_METHODS:
                            await route.abort("blockedbyclient")
                            return
                        try:
                            validate_scan_target_url(req_url, allow_local=allow_local)
                        except TargetValidationError:
                            await route.abort("blockedbyclient")
                            return
                        await route.continue_()

                    await page.route("**/*", route_guard)

                    page.on(
                        "console",
                        lambda msg: console_errors.append(f"[{msg.type}] {msg.text}")
                        if msg.type == "error" and len(console_errors) < 25
                        else None,
                    )

                    def on_response(resp: Any) -> None:
                        if resp.status >= 400:
                            req = resp.request
                            entry = {
                                "url": resp.url,
                                "status": resp.status,
                                "resource_type": req.resource_type,
                            }
                            if len(failed_requests) < 25:
                                failed_requests.append(entry)
                            if req.resource_type == "font" or any(
                                resp.url.lower().split("?", 1)[0].endswith(ext)
                                for ext in (".woff2", ".woff", ".ttf", ".otf")
                            ):
                                failed_font_urls.append(resp.url)

                    def on_request_failed(req: Any) -> None:
                        failure_text = req.failure or "failed"
                        if "blockedbyclient" in str(failure_text):
                            return
                        entry = {
                            "url": req.url,
                            "status": None,
                            "resource_type": req.resource_type,
                            "error": failure_text,
                        }
                        if len(failed_requests) < 25:
                            failed_requests.append(entry)
                        if req.resource_type == "font" or any(
                            req.url.lower().split("?", 1)[0].endswith(ext)
                            for ext in (".woff2", ".woff", ".ttf", ".otf")
                        ):
                            failed_font_urls.append(req.url)

                    page.on("response", on_response)
                    page.on("requestfailed", on_request_failed)

                    if on_status:
                        await on_status("navigating", requested_viewports[0], f"Rendering {url} in Chromium")

                    started_clock = time.perf_counter()
                    response = await page.goto(url, wait_until="domcontentloaded", timeout=20000)
                    try:
                        await page.wait_for_load_state("networkidle", timeout=5000)
                    except Exception:
                        pass
                    await page.wait_for_timeout(350)
                    load_time_ms = int((time.perf_counter() - started_clock) * 1000)

                    final_url = page.url or url
                    validate_scan_target_url(final_url, allow_local=allow_local)

                    http_status = response.status if response else None
                    response_headers = dict(response.headers) if response else {}
                    rendered_html = await page.content()
                    page_title = (await page.title()).strip() or None

                    viewport_results: list[ViewportAuditResult] = []
                    for vp in requested_viewports:
                        if is_cancelled and await is_cancelled():
                            break
                        w, h = VIEWPORT_SPECS[vp]
                        if on_status:
                            await on_status(
                                "auditing_viewport",
                                vp,
                                f"Inspecting {vp} layout ({w}x{h}) on {final_url}",
                            )
                        await page.set_viewport_size({"width": w, "height": h})
                        await page.evaluate("window.scrollTo(0, 0)")
                        await page.wait_for_timeout(250)

                        audit_payload = await page.evaluate(
                            _VISUAL_AUDIT_JS,
                            {
                                "viewportName": vp,
                                "viewportWidth": w,
                                "viewportHeight": h,
                                "failedFontUrls": failed_font_urls,
                            },
                        )
                        raw_png = await page.screenshot(
                            type="png",
                            full_page=False,
                            animations="disabled",
                        )
                        findings = list(audit_payload.get("findings") or [])
                        for item in findings:
                            item["affected_url"] = final_url
                            item["detection_source"] = "deterministic"

                        viewport_results.append(
                            ViewportAuditResult(
                                viewport=vp,
                                width=w,
                                height=h,
                                raw_png_bytes=raw_png,
                                findings=findings,
                                metrics=dict(audit_payload.get("metrics") or {}),
                            )
                        )

                    return BrowserPageRenderResult(
                        requested_url=url,
                        final_url=final_url,
                        http_status=http_status,
                        load_time_ms=load_time_ms,
                        page_title=page_title,
                        rendered_html=rendered_html,
                        response_headers=response_headers,
                        console_errors=console_errors,
                        failed_requests=failed_requests,
                        viewport_results=viewport_results,
                    )
                finally:
                    await context.close()
            finally:
                await browser.close()
