#!/usr/bin/env python3
"""Automated CGI/3D/AI Reel Pipeline (v5):
- Content-hashed Gemini 2.5 Flash TTS cache (visual edits NEVER regenerate audio!)
- Safe local `og:image` extraction with disk cache + Ken Burns inset
- FX.* Canvas DSL 3-layer guardrails + Auto-Framing bounding-box QA
- Energy-Peak Word Alignment (snaps kinetic subtitles to active speech energy)
- Sidechain audio ducking + subtle micro-beat phase SFX via FFmpeg
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import html
import io
import json
import math
import os
import re
import subprocess
import urllib.error
import urllib.parse
import urllib.request
import wave
from pathlib import Path
from typing import Any

import numpy as np
from playwright.sync_api import sync_playwright

BASE_DIR = Path(__file__).resolve().parent
TEMPLATE_PATH = BASE_DIR / "reel_auto_template.html"
POSE_CATALOG_PATH = BASE_DIR / "character" / "pose_catalog.json"
CACHE_DIR = BASE_DIR / "audio_cache"
OG_CACHE_DIR = BASE_DIR / "auto_work" / "og_cache"
WORK_DIR = BASE_DIR / "auto_work"
ENV_PATH = BASE_DIR / ".env"
def resolve_chrome_path() -> str | None:
    env_p = os.environ.get("CHROME_PATH", "").strip()
    if env_p and Path(env_p).exists():
        return env_p
    mac_p = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    if Path(mac_p).exists():
        return mac_p
    return None
W, H, FPS = 1080, 1920, 25

FORBIDDEN_JS = [
    r"\bfetch\s*\(", r"\bXMLHttpRequest\b", r"\bdocument\.", r"\bwindow\.",
    r"\beval\s*\(", r"\bFunction\s*\(", r"\bimport\s+", r"\brequire\s*\(",
    r"\blocalStorage\b", r"\bsessionStorage\b", r"\bMath\.random\b",
    r"\bDate\.now\b", r"\brequestAnimationFrame\b", r"\bsetTimeout\b",
    r"\bsetInterval\b", r"while\s*\(\s*true\s*\)", r"for\s*\(\s*;\s*;\s*\)",
]


def load_env(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if val:
        return val
    if ENV_PATH.exists():
        for ln in ENV_PATH.read_text(encoding="utf-8").splitlines():
            ln = ln.strip()
            if ln and not ln.startswith("#") and "=" in ln:
                k, v = ln.split("=", 1)
                if k.strip() == name:
                    return v.strip().strip('"').strip("'")
    return ""


def validate_custom_js(code: str) -> tuple[bool, str]:
    if not code or not code.strip():
        return False, "empty"
    if len(code) > 8500:
        return False, "too_long"
    for pat in FORBIDDEN_JS:
        if re.search(pat, code):
            return False, f"forbidden_pattern:{pat}"
    wrapper = (
        "function __draw(ctx, w, h, localT, dur, accent, hexRgba, clamp, easeOutCubic, easeOutBack, easeInOutSine, FX, phase) {\n"
        f"{code}\n"
        "}\n"
    )
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    tmp_js = WORK_DIR / "_validate_tmp.js"
    tmp_js.write_text(wrapper, encoding="utf-8")
    res = subprocess.run(["node", "--check", str(tmp_js)], capture_output=True, text=True)
    if res.returncode != 0:
        return False, f"syntax_error:{res.stderr.strip()[:220]}"
    return True, "ok"


def validate_threejs_js(code: str) -> tuple[bool, str]:
    if not code or not code.strip():
        return False, "empty"
    if len(code) > 12000:
        return False, "too_long"
    for pat in FORBIDDEN_JS:
        if re.search(pat, code):
            return False, f"forbidden_pattern:{pat}"
    # Reject r128-unsupported geometries & external loaders
    for bad in ("CapsuleGeometry", "OrbitControls", "EffectComposer", "FontLoader", "TextureLoader", "GLTFLoader"):
        if bad in code:
            return False, f"unsupported_r128:{bad}"
    if "return " not in code or "renderer.render" not in code:
        return False, "missing_return_or_render"
    wrapper = (
        "function __build(THREE, scene, camera, renderer, w, h, accent, clamp, easeOutCubic, easeOutBack, easeInOutSine) {\n"
        f"{code}\n"
        "}\n"
    )
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    tmp_js = WORK_DIR / "_validate_three_tmp.js"
    tmp_js.write_text(wrapper, encoding="utf-8")
    res = subprocess.run(["node", "--check", str(tmp_js)], capture_output=True, text=True)
    if res.returncode != 0:
        return False, f"syntax_error:{res.stderr.strip()[:220]}"
    return True, "ok"


def fetch_og_image(article_url: str) -> str:
    """Safely extract and cache a local JPEG og:image for an article URL. Returns file:// URI or ''."""
    if not article_url or not article_url.startswith(("http://", "https://")):
        return ""
    # Skip Google News wrapper redirect pages that serve generic Google logos
    if "news.google.com/rss/" in article_url:
        return ""
    OG_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(article_url.encode("utf-8")).hexdigest()[:14]
    out_jpg = OG_CACHE_DIR / f"og_{key}.jpg"
    if out_jpg.exists() and out_jpg.stat().st_size > 4096:
        return out_jpg.resolve().as_uri()
    fail_marker = OG_CACHE_DIR / f"og_{key}.miss"
    if fail_marker.exists():
        return ""

    try:
        import ssl
        try:
            import certifi
            ssl_ctx = ssl.create_default_context(cafile=certifi.where())
        except Exception:
            ssl_ctx = ssl.create_default_context()
        headers = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"}
        req = urllib.request.Request(article_url, headers=headers)
        with urllib.request.urlopen(req, timeout=8, context=ssl_ctx) as r:
            ctype = (r.headers.get("Content-Type") or "").lower()
            if "text/html" not in ctype:
                fail_marker.touch()
                return ""
            raw_html = r.read(250_000).decode("utf-8", errors="ignore")
        # Extract og:image or twitter:image
        m = (
            re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', raw_html, re.I)
            or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', raw_html, re.I)
            or re.search(r'<meta[^>]+name=["\']twitter:image["\'][^>]+content=["\']([^"\']+)["\']', raw_html, re.I)
        )
        if not m:
            fail_marker.touch()
            return ""
        img_url = urllib.parse.urljoin(article_url, html.unescape(m.group(1).strip()))
        if any(bad in img_url.lower() for bad in ("favicon", "logo", "avatar", "sprite", ".svg", "google_news")):
            fail_marker.touch()
            return ""
        ireq = urllib.request.Request(img_url, headers=headers)
        with urllib.request.urlopen(ireq, timeout=8, context=ssl_ctx) as ir:
            ictype = (ir.headers.get("Content-Type") or "").lower()
            if "image/" not in ictype:
                fail_marker.touch()
                return ""
            img_bytes = ir.read(3_500_000)
        from PIL import Image
        im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        if im.width < 360 or im.height < 200:
            fail_marker.touch()
            return ""
        # Skip mostly-white / flat webpage or PDF-screenshot cards (e.g. text-only arXiv/HF paper headers)
        gray = im.convert("L").resize((64, 36))
        arr = np.asarray(gray, dtype=np.float32)
        white_frac = float(np.mean(arr > 228))
        top_half_white = float(np.mean(arr[:16, :] > 220))
        if white_frac > 0.42 or top_half_white > 0.62 or float(np.std(arr)) < 18.0:
            fail_marker.touch()
            return ""
        # Crisp high-res JPEG for the 1-second full-width hero cover intro
        im.thumbnail((960, 540), Image.Resampling.LANCZOS)
        im.save(out_jpg, "JPEG", quality=90)
        return out_jpg.resolve().as_uri()
    except Exception:
        try:
            fail_marker.touch()
        except Exception:
            pass
        return ""


def generate_ai_cover_bg(concept: str, out_jpg: Path, accent_hex: str = "#FF3B30", theme: str = "") -> str:
    """Generate a unique topic-specific Style 1 Swiss-minimal 3D cover background via AvalAI."""
    fallback_path = BASE_DIR / "assets" / "cover_style_1_fallback.jpg"
    clean_concept = re.sub(r"\s+", " ", str(concept or "")).strip()[:360]
    acc = accent_hex if (isinstance(accent_hex, str) and accent_hex.startswith("#") and len(accent_hex) == 7) else "#FF3B30"
    is_edu = theme == "edu" or acc.upper() != "#FF3B30"
    bg_hex = "#0E0D0C" if is_edu else "#000000"
    bg_desc = "deep warm charcoal obsidian (#0E0D0C)" if is_edu else "pitch-black (#000000)"
    if not clean_concept:
        clean_concept = f"one single sculptural ({acc}) exploded cinema camera lens with subtle glowing wireframe accents"

    master_prompt = (
        f"Vertical 9:16 ultra-minimal Swiss editorial poster artwork on an edge-to-edge solid opaque {bg_desc} background filling 100% of the canvas. "
        "Completely empty solid dark negative space in the upper 45% AND in the lower 22% (zero geometry touching the top headline or bottom brand area). "
        f"Centered compactly in the middle-lower safe band (y=47% to y=78%, comfortably inside the 4:5 Instagram profile-grid safe area): {clean_concept}. "
        f"Dramatic museum-grade studio rim lighting, sleek ({acc}) sculptural 3D form blended with crisp glowing wireframe accents, soft color bloom falloff into {bg_hex}. "
        "NO checkerboard, NO transparency pattern, NO margins, NO background grid, NO dust particles, NO borders, NO frames, NO text, NO letters, NO numbers, NO watermarks, NO logos."
    )
    key = load_env("DEEPSEEK_API_KEY") or load_env("AVALAI_API_KEY")
    base = (load_env("DEEPSEEK_BASE_URL") or "https://api.avalai.ir/v1").rstrip("/")
    if key:
        for mdl in ("cf.flux-2-dev", "muse-image-1.0", "z-image-turbo"):
            try:
                payload = {"model": mdl, "prompt": master_prompt, "size": "1024x1536", "n": 1}
                req = urllib.request.Request(
                    f"{base}/images/generations",
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=65) as resp:
                    data = json.loads(resp.read().decode("utf-8"))
                item = (data.get("data") or [{}])[0]
                img_bytes = None
                if item.get("b64_json"):
                    img_bytes = base64.b64decode(item["b64_json"])
                elif item.get("url"):
                    with urllib.request.urlopen(item["url"], timeout=30) as ir:
                        img_bytes = ir.read(10_000_000)
                if img_bytes and len(img_bytes) > 8000:
                    from PIL import Image, ImageDraw, ImageFilter
                    im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
                    # Trim 5% outer border defensively to drop any AI-generated margins/checkerboards
                    dx = max(1, int(im.width * 0.05))
                    dy = max(1, int(im.height * 0.05))
                    if im.width > 4 * dx and im.height > 4 * dy:
                        im = im.crop((dx, dy, im.width - dx, im.height - dy))
                    tw, th = 1080, 1920
                    scale = max(tw / im.width, th / im.height)
                    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
                    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
                    left = (nw - tw) // 2
                    top = (nh - th) // 2
                    im = im.crop((left, top, left + tw, top + th))
                    # Smooth edge vignette into pure OLED #000000 so zero edge artifacts ever survive
                    mask = Image.new("L", (tw, th), 0)
                    ImageDraw.Draw(mask).rounded_rectangle(
                        (26, 26, tw - 26, th - 26), radius=36, fill=255
                    )
                    mask = mask.filter(ImageFilter.GaussianBlur(radius=32))
                    im = Image.composite(im, Image.new("RGB", (tw, th), (0, 0, 0)), mask)
                    im.save(out_jpg, "JPEG", quality=92)
                    try:
                        import usage_tracker
                        usage_tracker.record_image_usage(mdl)
                    except Exception:
                        pass
                    print(f"      [COVER ART] Generated via {mdl} ({out_jpg.stat().st_size // 1024} KB)", flush=True)
                    return out_jpg.resolve().as_uri()
            except Exception as exc:
                print(f"      [COVER ART retry] {mdl} failed: {str(exc)[:120]}", flush=True)
    if fallback_path.exists():
        print("      [COVER ART] Using bundled Style 1 fallback art", flush=True)
        return fallback_path.resolve().as_uri()
    return ""


def get_or_synth_tts(
    narration: str,
    voice: str = "Puck",
    model: str = "gemini-3.8-flash-tts",
    force: bool = False,
    reuse_path: Path | None = None,
) -> tuple[Path, bool]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    if reuse_path and reuse_path.exists() and not force:
        return reuse_path, False

    # Lock voice & run Persian TTS prep ONLY for Persian text (skip for English Reels!)
    voice = load_env("LOCKED_TTS_VOICE") or "Puck"
    model = load_env("LOCKED_TTS_MODEL") or model or "gemini-3.8-flash-tts"
    norm_text = " ".join(narration.strip().split())
    is_en = bool(re.search(r"[A-Za-z]", norm_text)) and not bool(re.search(r"[\u0600-\u06FF]", norm_text))
    if not is_en:
        try:
            import tts_prep
            before_q = tts_prep.check_tts_readiness(norm_text)
            if before_q["score"] < 95:
                norm_text = tts_prep.prepare_for_tts(norm_text)
            after_q = tts_prep.check_tts_readiness(norm_text)
            print(f"      [TTS PREP] Ravan readiness: {before_q['score']} -> {after_q['score']}/100 ({after_q['status']})", flush=True)
        except Exception:
            pass
    else:
        print(f"      [TTS PREP] English narration detected ({len(norm_text.split())} words) — native mode", flush=True)

    digest = hashlib.sha256(f"{model}|{voice}|v3_pure|{norm_text}".encode("utf-8")).hexdigest()[:16]
    wav_path = CACHE_DIR / f"vo_{digest}.wav"
    if wav_path.exists() and not force:
        return wav_path, False

    key = load_env("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("GEMINI_API_KEY missing in .env")

    # CRITICAL FIX: Gemini 3.8 TTS reads inline English style prompts aloud verbatim!
    # Pass PURE Persian Ravan-prepared narration ONLY inside `contents` (voice & warmth are locked via `voiceName` + `temperature`).
    prompt = norm_text
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    n_words = max(1, len(norm_text.split()))
    # Hard guardrail: reject looped/overlong TTS immediately
    max_expected_dur = max(20.0, n_words * 0.64)
    import time
    res = None
    last_tts_err: Exception | None = None
    # Lock primary to `gemini-3.8-flash-tts` + `Puck` (3 attempts before emergency fallback so voice stays consistent!).
    tts_models = [model]
    alt_model = "gemini-2.5-flash-preview-tts" if model != "gemini-2.5-flash-preview-tts" else "gemini-3.8-flash-tts"
    tts_models.append(alt_model)
    for cur_model in tts_models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{cur_model}:generateContent?key={key}"
        max_attempts = 3 if cur_model == model else 2
        for attempt in range(max_attempts):
            try:
                req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
                with urllib.request.urlopen(req, timeout=65) as resp:
                    cand = json.loads(resp.read().decode("utf-8"))
                # Decode & check audio length immediately so looped TTS is caught & rejected!
                c_in = cand["candidates"][0]["content"]["parts"][0]["inlineData"]
                c_mime = c_in.get("mimeType", "audio/L16;rate=24000")
                c_pcm = base64.b64decode(c_in["data"])
                c_sr = int(c_mime.split("rate=")[1].split(";")[0]) if "rate=" in c_mime else 24000
                if c_mime.startswith("audio/wav") or c_pcm[:4] == b"RIFF":
                    with wave.open(io.BytesIO(c_pcm), "rb") as _wf:
                        c_dur = _wf.getnframes() / max(1, _wf.getframerate())
                else:
                    c_dur = (len(c_pcm) / 2.0) / max(1, c_sr)
                if c_dur > max_expected_dur:
                    print(f"[TTS GUARDRAIL] {cur_model} looped/overlong ({c_dur:.1f}s for {n_words} words, max {max_expected_dur:.1f}s) -> retrying!", flush=True)
                    last_tts_err = RuntimeError(f"TTS audio too long ({c_dur:.1f}s for {n_words} words)")
                    time.sleep(1.5)
                    continue
                res = cand
                print(f"      [TTS LOCK] Synthesized with {cur_model} | voice={voice} ({c_dur:.1f}s)", flush=True)
                break
            except urllib.error.HTTPError as exc:
                body = ""
                try:
                    body = exc.read().decode("utf-8", errors="replace")[:260]
                except Exception:
                    pass
                # If a model rejects `temperature` in generationConfig, drop it automatically & retry once
                if exc.code == 400 and "temperature" in body.lower() and "temperature" in payload.get("generationConfig", {}):
                    payload["generationConfig"].pop("temperature", None)
                    print(f"[TTS config] {cur_model} rejected temperature -> retrying without it", flush=True)
                    continue
                is_quota = exc.code == 429 or "RESOURCE_EXHAUSTED" in body.upper()
                last_tts_err = RuntimeError(f"Gemini TTS ({cur_model}) HTTP {exc.code}: {body.replace(key, '[REDACTED]')}")
                try:
                    import usage_tracker
                    usage_tracker.record_event({
                        "kind": "tts_error",
                        "model": cur_model,
                        "status": int(exc.code),
                        "is_quota": is_quota,
                        "detail": body.replace(key, "[REDACTED]")[:180],
                    })
                except Exception:
                    pass
                if is_quota or attempt == max_attempts - 1:
                    break
                time.sleep(3)
            except Exception as exc:
                last_tts_err = exc
                if attempt == max_attempts - 1:
                    break
                time.sleep(3)
        if res is not None:
            break
        print(f"[TTS retry] {cur_model} failed ({str(last_tts_err)[:100]}) -> trying next model...", flush=True)

    if res is None:
        # Automatic zero-downtime fallback to free edge-tts (English or Persian) so a reel NEVER fails!
        edge_voice = "en-US-AndrewNeural" if is_en else "fa-IR-FaridNeural"
        print(f"[TTS fallback] Gemini failed ({str(last_tts_err)[:120]}) -> using edge-tts {edge_voice}", flush=True)
        tmp_mp3 = wav_path.with_suffix(".mp3")
        try:
            import asyncio, edge_tts
            async def _gen_edge() -> None:
                await edge_tts.Communicate(norm_text, voice=edge_voice, rate="+8%" if is_en else "+6%").save(str(tmp_mp3))
            asyncio.run(_gen_edge())
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(tmp_mp3), "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", str(wav_path)],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            tmp_mp3.unlink(missing_ok=True)
            return wav_path, False
        except Exception as edge_exc:
            tmp_mp3.unlink(missing_ok=True)
            raise RuntimeError(f"Gemini TTS & edge-tts both failed: {last_tts_err} | {edge_exc}") from edge_exc
    inline = res["candidates"][0]["content"]["parts"][0]["inlineData"]
    mime = inline.get("mimeType", "audio/L16;rate=24000")
    pcm = base64.b64decode(inline["data"])
    sr = int(mime.split("rate=")[1].split(";")[0]) if "rate=" in mime else 24000
    if mime.startswith("audio/wav") or pcm[:4] == b"RIFF":
        wav_path.write_bytes(pcm)
    else:
        with wave.open(str(wav_path), "wb") as wf:
            wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr); wf.writeframes(pcm)
    return wav_path, True


def analyze_audio_25fps(wav_path: Path) -> tuple[float, list[float], list[float], list[float]]:
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        raw = wf.readframes(wf.getnframes())
    samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    dur = len(samples) / sr
    hop = sr // FPS
    n_frames = max(1, int(math.ceil(len(samples) / hop)))
    rms_arr = np.zeros(n_frames, dtype=np.float32)
    zcr_arr = np.zeros(n_frames, dtype=np.float32)
    for i in range(n_frames):
        seg = samples[i * hop : (i + 1) * hop]
        if len(seg):
            rms_arr[i] = np.sqrt(np.mean(seg ** 2))
            zcr_arr[i] = np.mean(np.abs(np.diff(np.sign(seg))) > 0) / 2.0
    peak = max(1e-6, float(np.percentile(rms_arr, 97)))
    rms_smooth = np.convolve(np.clip(rms_arr / peak, 0.0, 1.0), np.array([0.2, 0.6, 0.2]), mode="same")

    silent = rms_smooth < 0.08
    pauses: list[tuple[float, float]] = []
    i = 0
    while i < len(silent):
        if silent[i]:
            j = i
            while j < len(silent) and silent[j]:
                j += 1
            if (j - i) >= 8 and i > 15 and j < len(silent) - 10:
                pauses.append(((i + j) / 2.0 / FPS, (j - i) / FPS))
            i = j
        else:
            i += 1
    pause_times = [round(p[0], 3) for p in sorted(pauses, key=lambda x: -x[1])]
    return dur, [round(float(x), 3) for x in rms_smooth], [round(float(x), 3) for x in zcr_arr], pause_times


def _clean_display_word(w: str) -> str:
    # Keep letters, digits, ZWNJ, dots inside numbers/versions (e.g. 5.6, ۹.۳), hyphens; drop noisy trailing punctuation
    s = str(w or "").strip()
    s = re.sub(r"^[«\"'“”\(\[\{]+", "", s)
    s = re.sub(r"[»\"'“”\)\]\},،؛;:!؟?]+$", "", s)
    return s.strip() or str(w or "").strip()


def _detect_speech_bounds(rms_env: list[float], total_dur: float) -> tuple[float, float]:
    if not rms_env:
        return 0.0, total_dur
    thresh = 0.065
    first_f = next((i for i, v in enumerate(rms_env) if v >= thresh), 0)
    last_f = max((i for i, v in enumerate(rms_env) if v >= thresh), default=len(rms_env) - 1)
    t_start = max(0.0, (first_f / FPS) - 0.04)
    t_end = min(total_dur, ((last_f + 1) / FPS) + 0.06)
    if t_end <= t_start + 1.0:
        return 0.0, total_dur
    return round(t_start, 3), round(t_end, 3)


def _snap_to_valley(t_sec: float, min_t: float, max_t: float, rms_env: list[float], win_frames: int = 6) -> float:
    f_mid = int(round(t_sec * FPS))
    f_lo = max(int(round(min_t * FPS)), f_mid - win_frames)
    f_hi = min(len(rms_env) - 1, int(round(max_t * FPS)), f_mid + win_frames)
    if f_hi <= f_lo:
        return round(max(min_t, min(max_t, t_sec)), 3)
    best_f = min(range(f_lo, f_hi + 1), key=lambda fi: rms_env[fi])
    return round(best_f / FPS, 3)


def _group_words_to_chunks(words_list: list[dict[str, Any]], max_words: int = 3) -> list[dict[str, Any]]:
    chunks: list[dict[str, Any]] = []
    cur: list[dict[str, Any]] = []
    for w in words_list:
        raw_txt = str(w["text"])
        clean_txt = _clean_display_word(raw_txt)
        item = {"text": clean_txt, "start": round(float(w["start"]), 3), "end": round(float(w["end"]), 3)}
        # Break subtitle chunk cleanly after strong punctuation or pause > 0.35s
        gap = (item["start"] - cur[-1]["end"]) if cur else 0.0
        if cur and (len(cur) >= max_words or gap > 0.35):
            chunks.append({"start": cur[0]["start"], "end": round(max(cur[-1]["end"] + 0.06, item["start"] - 0.01), 3), "words": cur})
            cur = []
        cur.append(item)
        if re.search(r"[.!?؟؛;:]", raw_txt) and len(cur) >= 2:
            chunks.append({"start": cur[0]["start"], "end": round(cur[-1]["end"] + 0.10, 3), "words": cur})
            cur = []
    if cur:
        chunks.append({"start": cur[0]["start"], "end": round(cur[-1]["end"] + 0.14, 3), "words": cur})
    return chunks


def _norm_align_tok(s: str) -> str:
    txt = str(s or "").strip().lower()
    txt = txt.replace("ي", "ی").replace("ك", "ک").replace("\u200c", "")
    txt = txt.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    return re.sub(r"[^a-z0-9\u0600-\u06ff]+", "", txt)


def _align_word_list_to_scenes(
    w_words: list[dict[str, Any]],
    scenes: list[dict[str, Any]],
    total_dur: float,
    rms_env: list[float],
    max_words: int = 4,
    label_prefix: str = "scribe_v2",
) -> tuple[str, list[dict[str, Any]]]:
    """Map real acoustic word timestamps onto our exact clean display script (zero spelling corruption!)."""
    import difflib
    t_sp_start, t_sp_end = _detect_speech_bounds(rms_env, total_dur)
    exp_flat: list[tuple[int, str, str]] = []
    for si, sc in enumerate(scenes):
        for tok in sc.get("text", "").split():
            exp_flat.append((si, tok, _norm_align_tok(tok)))
    if not w_words or len(w_words) < max(3, int(len(exp_flat) * 0.45)):
        return f"{label_prefix}_sparse({len(w_words)}/{len(exp_flat)})", []

    exp_norms = [x[2] for x in exp_flat]
    w_norms = [x["norm"] for x in w_words]
    sm = difflib.SequenceMatcher(None, exp_norms, w_norms, autojunk=False)
    assigned: list[tuple[float, float] | None] = [None] * len(exp_flat)
    exact_hits = 0

    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                assigned[i1 + k] = (w_words[j1 + k]["start"], w_words[j1 + k]["end"])
                exact_hits += 1
        elif tag == "replace" and (i2 > i1) and (j2 > j1):
            span_s = w_words[j1]["start"]
            span_e = max(span_s + 0.06 * (i2 - i1), w_words[j2 - 1]["end"])
            lens = [max(2, len(exp_norms[k])) for k in range(i1, i2)]
            tot_l = float(sum(lens))
            cur = span_s
            for offset, cl in enumerate(lens):
                dur_w = (span_e - span_s) * (cl / tot_l)
                assigned[i1 + offset] = (cur, cur + max(0.04, dur_w))
                cur += dur_w

    n = len(exp_flat)
    for i in range(n):
        if assigned[i] is not None:
            continue
        prev_i = next((p for p in range(i - 1, -1, -1) if assigned[p] is not None), -1)
        next_i = next((q for q in range(i + 1, n) if assigned[q] is not None), -1)
        lo_t = assigned[prev_i][1] if prev_i >= 0 else t_sp_start
        hi_t = assigned[next_i][0] if next_i >= 0 else t_sp_end
        gap_n = (next_i if next_i >= 0 else n) - (prev_i + 1)
        pos = i - (prev_i + 1)
        span = max(0.05 * gap_n, hi_t - lo_t)
        step = span / max(1, gap_n)
        assigned[i] = (lo_t + pos * step, lo_t + (pos + 1) * step)

    # Anti-loop guardrail: if TTS repeated the script and Scribe sees a big tail after the last matched script word,
    # cap total_dur right after the final script word (+0.55s) so silent/duplicate audio NEVER inflates the final scene!
    last_matched_end = max((se[1] for se in assigned if se is not None), default=t_sp_end)
    if len(w_words) > max(len(exp_flat) + 12, int(len(exp_flat) * 1.25)):
        last_w = min(w_words[-1]["end"], total_dur)
        # Find where the opening phrase starts repeating in the second half if present
        head_norms = [x for x in exp_norms[:3] if len(x) >= 2]
        cut_cand = None
        if len(head_norms) >= 2:
            search_from = max(8, int(len(w_words) * 0.45))
            for j in range(search_from, len(w_words) - 1):
                if w_words[j]["norm"] == head_norms[0] and w_words[j + 1]["norm"] == head_norms[1]:
                    cut_cand = w_words[j]["start"] - 0.12
                    break
        if cut_cand and cut_cand > 12.0:
            total_dur = min(total_dur, cut_cand)
            t_sp_end = min(t_sp_end, total_dur)
            print(f"[ALIGN GUARDRAIL] Duplicate TTS pass detected at {cut_cand:.2f}s (total {last_w:.2f}s) -> capping video!", flush=True)
        elif last_matched_end < total_dur - 4.0 and last_matched_end > 12.0:
            total_dur = min(total_dur, last_matched_end + 0.55)
            t_sp_end = min(t_sp_end, total_dur)
            print(f"[ALIGN GUARDRAIL] Capping excess trailing audio at {total_dur:.2f}s (last word {last_matched_end:.2f}s)", flush=True)

    scene_words: list[list[dict[str, Any]]] = [[] for _ in scenes]
    prev_s = t_sp_start
    for (si, raw_tok, _nm), se in zip(exp_flat, assigned):
        ns, ne = se if se else (prev_s, prev_s + 0.12)
        ns = max(prev_s, min(t_sp_end - 0.04, ns))
        ne = max(ns + 0.04, min(t_sp_end, ne))
        prev_s = ns + 0.025
        scene_words[si].append({"text": raw_tok, "start": round(ns, 3), "end": round(ne, 3)})

    bounds = [0.0]
    for si in range(len(scenes) - 1):
        mid_guess = (scene_words[si][-1]["end"] + scene_words[si + 1][0]["start"]) / 2.0
        bounds.append(_snap_to_valley(mid_guess, bounds[-1] + 1.0, total_dur - 1.0, rms_env, win_frames=5))
    bounds.append(round(total_dur, 3))

    all_chunks: list[dict[str, Any]] = []
    for si, sc in enumerate(scenes):
        sc["start"] = bounds[si]
        sc["end"] = bounds[si + 1]
        sw = scene_words[si]
        for w in sw:
            w["start"] = round(max(sc["start"], min(sc["end"] - 0.05, w["start"])), 3)
            w["end"] = round(max(w["start"] + 0.04, min(sc["end"], w["end"])), 3)
        all_chunks.extend(_group_words_to_chunks(sw, max_words=max_words))

    cov = round(exact_hits / max(1, len(exp_flat)) * 100)
    return f"{label_prefix}({cov}%exact)", all_chunks


def align_scenes_and_words_with_scribe(
    wav_path: Path, scenes: list[dict[str, Any]], total_dur: float, rms_env: list[float], max_words: int = 4
) -> tuple[str, list[dict[str, Any]]]:
    """Primary ultra-fast (~4s) +-10ms word-level forced alignment via ElevenLabs Scribe v2 on AvalAI."""
    if all("start" in s and "end" in s for s in scenes):
        return "manual", build_energy_aligned_chunks(scenes, rms_env, max_words=max_words)
    key = load_env("DEEPSEEK_API_KEY") or load_env("AVALAI_API_KEY")
    if not key:
        return "avalai_key_missing", []
    base = (load_env("DEEPSEEK_BASE_URL") or "https://api.avalai.ir/v1").rstrip("/")
    tmp_mp3 = WORK_DIR / f"_scribe_{os.getpid()}.mp3"
    try:
        WORK_DIR.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(wav_path), "-ar", "16000", "-ac", "1", "-b:a", "32k", str(tmp_mp3)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        all_txt = " ".join(str(s.get("text") or "") for s in scenes)
        scribe_lang = "en" if (re.search(r"[A-Za-z]", all_txt) and not re.search(r"[\u0600-\u06FF]", all_txt)) else "fa"
        for mdl in ("scribe_v2", "scribe_v3"):
            cmd = [
                "curl", "-sS", "-m", "35", "-X", "POST", f"{base}/audio/transcriptions",
                "-H", f"Authorization: Bearer {key}",
                "-F", f"file=@{tmp_mp3}",
                "-F", f"model={mdl}",
                "-F", f"language={scribe_lang}",
                "-F", "response_format=verbose_json",
                "-F", "timestamp_granularities[]=word",
            ]
            res = subprocess.run(cmd, capture_output=True, text=True)
            if res.returncode != 0:
                print(f"[SCRIBE retry] {mdl} curl err: {res.stderr[:120]}", flush=True)
                continue
            try:
                data = json.loads(res.stdout)
            except Exception:
                print(f"[SCRIBE retry] {mdl} bad JSON: {res.stdout[:120]}", flush=True)
                continue
            if data.get("error"):
                print(f"[SCRIBE retry] {mdl} API err: {str(data['error'])[:120]}", flush=True)
                continue
            raw_words = data.get("words") or []
            w_words = []
            for rw in raw_words:
                tok = str(rw.get("word") or rw.get("text") or "").strip()
                try:
                    ws, we = float(rw.get("start", 0.0)), float(rw.get("end", 0.0))
                except Exception:
                    continue
                if tok and math.isfinite(ws) and math.isfinite(we) and we >= ws:
                    w_words.append({"text": tok, "norm": _norm_align_tok(tok), "start": ws, "end": max(ws + 0.04, we)})
            if w_words:
                try:
                    import usage_tracker
                    usage_tracker.record_stt_usage(mdl, total_dur)
                except Exception:
                    pass
                # Guardrail: detect & warn if TTS ever leaks leading English tokens before Persian narration (Persian scripts only!)
                exp_first = [_norm_align_tok(t) for t in scenes[0].get("text", "").split()[:3]]
                if scribe_lang == "fa":
                    lead_latin = sum(1 for w in w_words[:6] if re.fullmatch(r"[A-Za-z]+", w["text"]))
                    if lead_latin >= 3 and len(exp_first) >= 2:
                        for j in range(1, min(len(w_words) - 1, 65)):
                            if w_words[j]["norm"] == exp_first[0] and w_words[j + 1]["norm"] == exp_first[1]:
                                print(f"[SCRIBE GUARDRAIL] Detected leaked leading prompt ({j} tokens, {w_words[j]['start']:.2f}s)!", flush=True)
                                w_words = w_words[j:]
                                break
                # If Scribe hears a repeated second pass of the script, slice w_words cleanly BEFORE the repeat!
                exp_total = sum(len(s.get("text", "").split()) for s in scenes)
                if len(w_words) > max(exp_total + 12, int(exp_total * 1.25)) and len(exp_first) >= 2:
                    search_from = max(8, int(len(w_words) * 0.42))
                    for j in range(search_from, len(w_words) - 1):
                        if w_words[j]["norm"] == exp_first[0] and w_words[j + 1]["norm"] == exp_first[1]:
                            cut_t = max(10.0, w_words[j]["start"] - 0.10)
                            print(f"[SCRIBE GUARDRAIL] Trimmed repeated TTS pass at {cut_t:.2f}s (heard {len(w_words)} vs {exp_total} words)!", flush=True)
                            w_words = w_words[:j]
                            break
                return _align_word_list_to_scenes(w_words, scenes, total_dur, rms_env, max_words=max_words, label_prefix=mdl)
    except Exception as exc:
        print(f"[SCRIBE fallback] {str(exc)[:140]}", flush=True)
    finally:
        tmp_mp3.unlink(missing_ok=True)
    return "scribe_err", []


def align_scenes_and_words_with_gemini(
    wav_path: Path, scenes: list[dict[str, Any]], total_dur: float, rms_env: list[float], max_words: int = 3
) -> tuple[str, list[dict[str, Any]]]:
    """Single-call acoustic word-level alignment via Gemini 3.5 Flash + RMS waveform anchor-warp (zero cumulative drift!)."""
    if all("start" in s and "end" in s for s in scenes):
        return "manual", build_energy_aligned_chunks(scenes, rms_env, max_words=max_words)
    key = load_env("GEMINI_API_KEY")
    if not key:
        auto_align_scenes(scenes, total_dur, [])
        return "no_key_fallback", build_energy_aligned_chunks(scenes, rms_env, max_words=max_words)

    t_sp_start, t_sp_end = _detect_speech_bounds(rms_env, total_dur)
    tmp_16k = WORK_DIR / f"_align_{os.getpid()}.wav"
    try:
        WORK_DIR.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(wav_path), "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", str(tmp_16k)],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        audio_b64 = base64.b64encode(tmp_16k.read_bytes()).decode("ascii")
        brief_scenes = [
            {"id": s.get("id", f"s{i}"), "words": s.get("text", "").split()}
            for i, s in enumerate(scenes)
        ]
        all_sc_txt = " ".join(str(s.get("text") or "") for s in scenes)
        lang_name = "English" if (re.search(r"[A-Za-z]", all_sc_txt) and not re.search(r"[\u0600-\u06FF]", all_sc_txt)) else "Persian"
        prompt = (
            f"Listen carefully to this {lang_name} narration audio (speech runs roughly {t_sp_start:.2f}s to {t_sp_end:.2f}s, total {total_dur:.2f}s). "
            "Align EVERY EXACT word listed below in order and return its exact spoken start (`s`) and end (`e`) time in seconds (2 decimals). "
            "Do NOT skip, merge, or alter any word. Account accurately for long spoken English terms and numbers "
            "(e.g. 'AI', '3D', 'RPG', '۲۶', '۵.۶', '۹.۳', '۴۱۰۰', '۱۰۰', 'tyFlow') and natural pauses after punctuation.\n"
            f"SCENES_WORDS:\n{json.dumps(brief_scenes, ensure_ascii=False)}\n"
            'Return ONLY JSON: {"scenes":[{"id":"hook","start":0.0,"end":4.5,"words":[{"w":"یه","s":0.25,"e":0.40},...]}]}'
        )
        payload = {
            "contents": [{"parts": [{"inlineData": {"mimeType": "audio/wav", "data": audio_b64}}, {"text": prompt}]}],
            "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json"},
        }
        parsed_rows = None
        used_model = ""
        for gmdl in ("gemini-3.5-flash", "gemini-3.5-flash-lite"):
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{gmdl}:generateContent?key={key}"
                req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
                with urllib.request.urlopen(req, timeout=75) as r:
                    data = json.loads(r.read().decode("utf-8"))
                txt = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                obj = json.loads(txt)
                rows = obj.get("scenes") if isinstance(obj, dict) else (obj if isinstance(obj, list) else None)
                if isinstance(rows, list) and len(rows) == len(scenes):
                    parsed_rows = rows
                    used_model = gmdl
                    break
            except Exception as exc:
                print(f"[ALIGN retry] {gmdl} failed: {str(exc)[:120]}", flush=True)

        if parsed_rows:
            # 1) Check word coverage across all scenes
            raw_flat: list[tuple[int, str, float, float]] = []
            exact_words_ok = True
            for si, (sc, row) in enumerate(zip(scenes, parsed_rows)):
                expected = sc.get("text", "").split()
                rwords = row.get("words") if isinstance(row, dict) else None
                if not isinstance(rwords, list) or len(rwords) != len(expected):
                    exact_words_ok = False
                    break
                for exp_w, rw in zip(expected, rwords):
                    ws = float(rw.get("s", 0.0))
                    we = float(rw.get("e", ws + 0.08))
                    if not (math.isfinite(ws) and math.isfinite(we)) or we < ws:
                        exact_words_ok = False
                        break
                    raw_flat.append((si, exp_w, ws, max(ws + 0.05, we)))
                if not exact_words_ok:
                    break

            if exact_words_ok and raw_flat:
                # 2) Linearly anchor-warp reported word span [m0, m1] onto TRUE acoustic speech bounds [t_sp_start, t_sp_end]!
                m0 = raw_flat[0][2]
                m1 = max(m0 + 1.0, raw_flat[-1][3])
                scale = (t_sp_end - t_sp_start) / (m1 - m0)
                # Guard against crazy scaling (only apply when reasonable 0.65x..1.45x)
                use_warp = 0.65 <= scale <= 1.45

                all_chunks: list[dict[str, Any]] = []
                scene_words: list[list[dict[str, Any]]] = [[] for _ in scenes]
                prev_end = t_sp_start
                for si, exp_w, ws, we in raw_flat:
                    if use_warp:
                        ns = t_sp_start + (ws - m0) * scale
                        ne = t_sp_start + (we - m0) * scale
                    else:
                        ns, ne = ws, we
                    ns = max(prev_end, min(t_sp_end - 0.05, ns))
                    ne = max(ns + 0.05, min(t_sp_end, ne))
                    prev_end = ns + 0.03
                    scene_words[si].append({"text": exp_w, "start": round(ns, 3), "end": round(ne, 3)})

                # 3) Derive exact scene boundaries from warped words + snap internal cuts to quietest local RMS valley!
                bounds = [0.0]
                for si in range(len(scenes) - 1):
                    mid_guess = (scene_words[si][-1]["end"] + scene_words[si + 1][0]["start"]) / 2.0
                    min_b = bounds[-1] + 1.0
                    max_b = total_dur - 1.0
                    bounds.append(_snap_to_valley(mid_guess, min_b, max_b, rms_env, win_frames=6))
                bounds.append(round(total_dur, 3))

                for si, sc in enumerate(scenes):
                    sc["start"] = bounds[si]
                    sc["end"] = bounds[si + 1]
                    # Keep every word cleanly monotonic & inside its scene
                    sw = scene_words[si]
                    for w in sw:
                        w["start"] = round(max(sc["start"], min(sc["end"] - 0.06, w["start"])), 3)
                        w["end"] = round(max(w["start"] + 0.05, min(sc["end"], w["end"])), 3)
                    all_chunks.extend(_group_words_to_chunks(sw, max_words=max_words))
                return f"word_acoustic:{used_model}" + ("+warp" if use_warp else ""), all_chunks

            # Scene-only fallback if Gemini didn't return exact 1:1 word counts
            raw_bounds = [0.0]
            valid = True
            for i in range(len(scenes) - 1):
                end_t = float(parsed_rows[i].get("end", 0.0))
                if not math.isfinite(end_t) or end_t <= raw_bounds[-1] + 1.0 or end_t >= total_dur - 1.0:
                    valid = False
                    break
                raw_bounds.append(_snap_to_valley(end_t, raw_bounds[-1] + 1.2, total_dur - 1.2, rms_env, win_frames=6))
            raw_bounds.append(round(total_dur, 3))
            if valid:
                for i, sc in enumerate(scenes):
                    sc["start"] = raw_bounds[i]
                    sc["end"] = raw_bounds[i + 1]
                return f"scene_acoustic:{used_model}", build_energy_aligned_chunks(scenes, rms_env, max_words=max_words)
    except Exception as exc:
        print(f"[ALIGN fallback] {str(exc)[:140]}", flush=True)
    finally:
        tmp_16k.unlink(missing_ok=True)
    return "fallback", []


def auto_align_scenes(scenes: list[dict[str, Any]], total_dur: float, pause_times: list[float]) -> None:
    if all("start" in s and "end" in s for s in scenes):
        return
    n = len(scenes)
    weights = [max(4, len(s.get("text", "").split())) for s in scenes]
    total_w = sum(weights)
    cum = 0.0
    boundaries = [0.0]
    for k in range(n - 1):
        cum += weights[k] / total_w
        est = cum * (total_dur - 0.5)
        near = [pt for pt in pause_times if abs(pt - est) <= 1.5 and pt > boundaries[-1] + 1.8]
        boundaries.append(min(near, key=lambda x: abs(x - est)) if near else round(est, 2))
    boundaries.append(round(total_dur, 2))
    for i, sc in enumerate(scenes):
        sc["start"] = boundaries[i]
        sc["end"] = boundaries[i + 1]


def build_energy_aligned_chunks(
    scenes: list[dict[str, Any]], rms_env: list[float], max_words: int = 3
) -> list[dict[str, Any]]:
    """Distribute word timings across ACTUAL active speech energy (skips leading/internal silences!)."""
    chunks: list[dict[str, Any]] = []
    n_rms = len(rms_env)
    for sc in scenes:
        words = sc.get("text", "").split()
        if not words:
            continue
        f0 = max(0, min(n_rms - 1, int(round(sc["start"] * FPS))))
        f1 = max(f0 + 2, min(n_rms, int(round(sc["end"] * FPS))))
        seg = np.array(rms_env[f0:f1], dtype=np.float32)

        # Weight active speech frames heavily so words align tightly to real vocalization
        active_w = np.where(seg >= 0.075, np.clip(seg, 0.15, 1.0), 0.03)
        cum_e = np.cumsum(active_w)
        total_e = float(cum_e[-1]) if len(cum_e) else 1.0

        # Cumulative target energy fraction for each word (weighted by spoken character length)
        char_lens = [max(2, len(re.sub(r"[^\w\u0600-\u06FF]", "", w))) for w in words]
        total_c = float(sum(char_lens))
        c_cursor = 0.0
        wl: list[dict[str, Any]] = []
        for w, cl in zip(words, char_lens):
            f_st_frac = c_cursor / total_c
            c_cursor += cl
            f_en_frac = c_cursor / total_c
            idx_st = int(np.searchsorted(cum_e, f_st_frac * total_e))
            idx_en = int(np.searchsorted(cum_e, f_en_frac * total_e))
            t_st = (f0 + min(len(seg) - 1, idx_st)) / FPS
            t_en = (f0 + max(idx_st + 1, min(len(seg), idx_en))) / FPS
            wl.append({"text": w, "start": round(t_st, 3), "end": round(max(t_st + 0.10, t_en), 3)})

        for i in range(0, len(wl), max_words):
            g = wl[i : i + max_words]
            chunks.append({
                "start": g[0]["start"],
                "end": g[-1]["end"] + 0.10,
                "words": [{"text": _clean_display_word(x["text"]), "start": x["start"], "end": x["end"]} for x in g],
            })
    return chunks


def build_music_bed(duration_sec: float, cuts: list[float], beat_ticks: list[float], out_wav: Path, sr: int = 44100) -> None:
    n = int(duration_sec * sr)
    t = np.linspace(0.0, duration_sec, n, endpoint=False)
    beat_hz = 124.0 / 60.0
    bass = 0.24 * np.sin(2*np.pi*55*t) * np.exp(-((t*beat_hz)%1.0)*8.0)
    lfo = 0.5 + 0.5 * np.sin(2*np.pi*0.22*t)
    pad = 0.14 * np.sin(2*np.pi*110*t) + 0.09 * np.sin(2*np.pi*164.81*t)*lfo
    rng = np.random.default_rng(11)
    hat = 0.024 * rng.normal(0, 1, n) * np.exp(-((t*beat_hz*2)%1.0)*46.0)
    ml, mr = bass + pad + hat*0.9, bass + pad + hat*1.1

    # Cut whooshes
    for cut in cuts:
        i0, i1 = max(0, int((cut-0.16)*sr)), min(n, int((cut+0.14)*sr))
        if i1 - i0 > 10:
            env = np.hanning(i1 - i0) ** 1.5
            w = np.convolve(rng.normal(0, 1, i1 - i0), np.ones(12)/12, mode="same") * env * 0.62
            ml[i0:i1] += w; mr[i0:i1] += w

    # Subtle crisp digital phase micro-ticks inside scenes (~2.2s, ~4.6s)
    for bt in beat_ticks:
        i0 = max(0, int(bt * sr))
        seg = min(int(0.055 * sr), n - i0)
        if seg > 10:
            tt = np.linspace(0, seg / sr, seg, endpoint=False)
            tick = np.sin(2 * np.pi * np.cumsum(np.linspace(720, 1180, seg)) / sr) * np.exp(-tt * 65) * 0.18
            ml[i0:i0+seg] += tick; mr[i0:i0+seg] += tick

    # Final CTA chime
    if cuts:
        c0 = int(cuts[-1]*sr); seg = min(int(0.7*sr), n-c0)
        if seg > 10:
            tt = np.linspace(0, seg/sr, seg, endpoint=False)
            ch = (0.20*np.sin(2*np.pi*523.25*tt)+0.16*np.sin(2*np.pi*659.25*tt)+0.12*np.sin(2*np.pi*783.99*tt))*np.exp(-tt*5)
            ml[c0:c0+seg] += ch; mr[c0:c0+seg] += ch

    fi, fo = min(n, int(0.35*sr)), min(n, int(1.0*sr))
    ml[:fi]*=np.linspace(0,1,fi); mr[:fi]*=np.linspace(0,1,fi)
    ml[-fo:]*=np.linspace(1,0,fo); mr[-fo:]*=np.linspace(1,0,fo)
    pk = max(1e-6, float(max(np.max(np.abs(ml)), np.max(np.abs(mr)))))
    pcm = np.clip(np.stack([ml*0.80/pk, mr*0.80/pk], axis=1)*32767, -32767, 32767).astype(np.int16)
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(sr); wf.writeframes(pcm.tobytes())


def render_plan(plan_path: Path, out_mp4: Path, force_tts: bool = False, reuse_audio_path: Path | None = None) -> dict[str, Any]:
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    # Isolated per-run working directory prevents concurrent launchd + dashboard renders from clobbering each other!
    run_dir = WORK_DIR / "runs" / f"{plan_path.stem}_{os.getpid()}"
    run_dir.mkdir(parents=True, exist_ok=True)
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    pose_catalog = json.loads(POSE_CATALOG_PATH.read_text(encoding="utf-8")) if POSE_CATALOG_PATH.exists() else {}

    scenes = plan["scenes"]
    js_report = {}
    og_count = 0
    for i, sc in enumerate(scenes):
        raw_cjs = sc.get("custom_canvas_js") or sc.get("custom_js")
        if raw_cjs:
            sc["custom_canvas_js"] = raw_cjs
            ok, reason = validate_custom_js(raw_cjs)
            js_report[sc.get("id", f"s{i}")] = reason
            if not ok:
                print(f"[GUARDRAIL] Rejected custom_canvas_js on scene '{sc.get('id')}' ({reason}) -> widget '{sc.get('widget', 'signal')}'")
                sc.pop("custom_canvas_js", None)
        if sc.get("custom_threejs_js"):
            ok3, reason3 = validate_threejs_js(sc["custom_threejs_js"])
            js_report[sc.get("id", f"s{i}") + "_3d"] = reason3
            if not ok3:
                print(f"[GUARDRAIL] Rejected custom_threejs_js on scene '{sc.get('id')}' ({reason3}) -> canvas2d fallback")
                sc.pop("custom_threejs_js", None)
        # Extract real OG image locally if scene provides a direct article link
        if sc.get("layout") == "news" and not sc.get("og_image_uri") and sc.get("link"):
            uri = fetch_og_image(sc["link"])
            if uri:
                sc["og_image_uri"] = uri
                og_count += 1
        elif sc.get("og_image_uri"):
            og_count += 1

    # Feed Ravan-prepared `tts_text` ONLY to TTS; keep `scene["text"]` clean for kinetic typography & captions!
    tts_lines = []
    for s in scenes:
        t_src = (s.get("tts_text") or s.get("text") or "").strip()
        if t_src:
            tts_lines.append(t_src)
    narration = "\n".join(tts_lines)
    reuse_p = reuse_audio_path or (Path(plan["audio_cache_path"]) if plan.get("audio_cache_path") else None)
    # Lock consistent voice & primary model (`gemini-3.8-flash-tts` + `Puck`) across every reel!
    locked_voice = load_env("LOCKED_TTS_VOICE") or "Puck"
    locked_model = load_env("LOCKED_TTS_MODEL") or "gemini-3.8-flash-tts"
    plan["voice"] = locked_voice
    plan["tts_model"] = locked_model
    wav_path, made_tts_call = get_or_synth_tts(
        narration,
        voice=locked_voice,
        model=locked_model,
        force=force_tts,
        reuse_path=reuse_p,
    )
    plan["audio_cache_path"] = str(wav_path)
    plan_path.write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")

    vo_dur, rms_env, zcr_env, pauses = analyze_audio_25fps(wav_path)
    try:
        import usage_tracker
        usage_tracker.record_tts_usage(plan.get("tts_model", "gemini-2.5-flash-preview-tts"), vo_dur, cached=not made_tts_call)
    except Exception:
        pass
    total_dur = vo_dur + 0.50
    align_method, chunks = align_scenes_and_words_with_scribe(wav_path, scenes, total_dur, rms_env, max_words=4)
    if not chunks:
        print(f"      [ALIGN] Scribe unavailable/skipped ({align_method}) -> falling back to Gemini 3.5 Flash...", flush=True)
        align_method, chunks = align_scenes_and_words_with_gemini(wav_path, scenes, total_dur, rms_env, max_words=4)
    if align_method == "fallback" or not chunks:
        auto_align_scenes(scenes, total_dur, pauses)
        chunks = build_energy_aligned_chunks(scenes, rms_env, max_words=4)
        align_method = "weighted_fallback"
    print(f"      Alignment ({align_method}, {len(chunks)} chunks): " + ", ".join(f"{s['id']}={s['start']:.1f}-{s['end']:.1f}s" for s in scenes), flush=True)
    # If alignment trimmed a duplicate TTS tail, honor the shortened final scene end so video stops cleanly!
    if scenes and "end" in scenes[-1] and scenes[-1]["end"] < total_dur - 0.8 and scenes[-1]["end"] > 10.0:
        print(f"      [TRIM] Shortening render duration {total_dur:.2f}s -> {scenes[-1]['end']:.2f}s", flush=True)
        total_dur = float(scenes[-1]["end"])
    cuts = [s["start"] for s in scenes[1:]]
    # Micro-beat SFX cues synced to 3-phase animation beats
    beat_ticks: list[float] = []
    for s in scenes:
        if s.get("layout") == "news":
            sd = s["end"] - s["start"]
            if sd > 3.5:
                beat_ticks.append(s["start"] + sd * 0.32)
            if sd > 5.0:
                beat_ticks.append(s["start"] + sd * 0.72)

    bed_wav = run_dir / "bed.wav"
    build_music_bed(total_dur, cuts, beat_ticks, bed_wav)
    final_audio = run_dir / "final_audio.m4a"
    # FFmpeg Sidechain Compression + stereo 48kHz AAC (universal playback in QuickTime, Chrome, Safari, Telegram & IG!)
    subprocess.run([
        "ffmpeg", "-y", "-i", str(wav_path), "-i", str(bed_wav),
        "-filter_complex",
        "[0:a]aresample=48000,aformat=channel_layouts=stereo,volume=1.18,apad=pad_dur=1.0,asplit=2[vo][vo_sc];"
        "[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.22[bed];"
        "[bed][vo_sc]sidechaincompress=threshold=0.04:ratio=6:attack=35:release=260[bed_duck];"
        "[vo][bed_duck]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95[outa]",
        "-map", "[outa]", "-t", f"{total_dur:.3f}", "-c:a", "aac", "-ac", "2", "-ar", "48000", "-b:a", "192k", str(final_audio),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    plan_theme = str(plan.get("theme") or "").strip().lower()
    plan_accent = str(plan.get("accent") or "").strip()
    if not (plan_accent.startswith("#") and len(plan_accent) == 7):
        plan_accent = "#FF3B30"
    for sc in scenes:
        sc["accent"] = str(sc.get("accent") or plan_accent) if plan_theme == "edu" else "#FF3B30"
    payload = {
        "fps": FPS, "brand_handle": "CGIMANI",
        "theme": plan_theme, "accent": plan_accent,
        "scenes": scenes, "chunks": chunks, "rms": rms_env, "zcr": zcr_env,
        "pose_catalog": pose_catalog, "auto_frame": {},
    }
    html_src = TEMPLATE_PATH.read_text(encoding="utf-8")
    base_href = BASE_DIR.resolve().as_uri() + "/"
    render_html = run_dir / "render_auto.html"
    render_html.write_text(
        html_src.replace("<head>", f'<head>\n<base href="{base_href}" />', 1).replace("__REEL_DATA__", json.dumps(payload, ensure_ascii=False)),
        encoding="utf-8",
    )

    total_frames = max(1, int(round(total_dur * FPS)))
    qa_sheet = WORK_DIR / "preview_auto.jpg"
    snaps = []
    runtime_fallbacks = {}
    auto_framed: dict[str, float] = {}

    ff_cmd = [
        "ffmpeg", "-y", "-f", "image2pipe", "-vcodec", "png", "-framerate", str(FPS),
        "-i", "-", "-i", str(final_audio),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "19",
        "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
        "-t", f"{total_dur:.3f}", "-c:a", "copy", str(out_mp4),
    ]
    proc = subprocess.Popen(ff_cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    assert proc.stdin is not None

    with sync_playwright() as pw:
        chrome_path = resolve_chrome_path()
        launch_kwargs = {
            "headless": True,
            "args": [
                "--disable-gpu-sandbox",
                "--no-sandbox",
                "--font-render-hinting=none",
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
            ],
        }
        if chrome_path:
            launch_kwargs["executable_path"] = chrome_path
        browser = pw.chromium.launch(**launch_kwargs)
        page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
        page.goto(render_html.resolve().as_uri(), wait_until="load")
        page.evaluate("() => document.fonts.ready")
        page.wait_for_timeout(200)

        # Layer 3 Guardrail + 3-point QA + Auto-Framing (samples AFTER 1.05s cover photo intro!)
        for i, sc in enumerate(scenes):
            sd = max(1.0, sc["end"] - sc["start"])
            has_og = bool(sc.get("og_image_uri"))
            offset = 1.05 if has_og else 0.0
            probe_ts = [
                sc["start"] + offset + max(0.3, (sd - offset) * frac)
                for frac in (0.22, 0.55, 0.86)
            ]
            # Validate bespoke Three.js WebGL scene first (if present)
            if sc.get("custom_threejs_js"):
                three_ok = True
                for p_idx, pt in enumerate(probe_ts):
                    page.evaluate(f"window.renderAt({pt:.4f})")
                    t_err = page.evaluate(f"() => window.__threeErrors[{i}] || ''")
                    if t_err:
                        print(f"[GUARDRAIL] Three.js '{sc.get('id')}' error at probe {p_idx} ({pt:.2f}s): {t_err} -> Canvas 2D fallback", flush=True)
                        runtime_fallbacks[sc.get("id", f"s{i}") + "_3d"] = t_err
                        three_ok = False
                        break
                    if p_idx == 1:
                        lit3 = page.evaluate(f"""() => {{
                            const cv = document.getElementById('slot-gl-{i}');
                            if (!cv) return 0;
                            const tmp = document.createElement('canvas');
                            tmp.width = 110; tmp.height = 48;
                            const ctx = tmp.getContext('2d');
                            ctx.drawImage(cv, 0, 0, 110, 48);
                            const d = ctx.getImageData(0, 0, 110, 48).data;
                            let lit = 0;
                            for (let k = 0; k < d.length; k += 4) {{
                                if (d[k] + d[k+1] + d[k+2] > 40) lit++;
                            }}
                            return lit / (110 * 48);
                        }}""")
                        if lit3 < 0.008:
                            print(f"[GUARDRAIL] Three.js '{sc.get('id')}' blank ({lit3:.4f}) -> Canvas 2D fallback", flush=True)
                            page.evaluate(f"window.__threeErrors[{i}] = 'blank_webgl';")
                            runtime_fallbacks[sc.get("id", f"s{i}") + "_3d"] = "blank_webgl"
                            three_ok = False
                            break
                if three_ok:
                    continue
            if sc.get("custom_canvas_js"):
                qa = None
                for p_idx, pt in enumerate(probe_ts):
                    page.evaluate(f"window.renderAt({pt:.4f})")
                    err_now = page.evaluate(f"() => window.__customErrors[{i}] || ''")
                    if err_now:
                        print(f"[GUARDRAIL] Custom canvas '{sc.get('id')}' crashed at probe {p_idx} ({pt:.2f}s): {err_now} -> orbital fallback", flush=True)
                        runtime_fallbacks[sc.get("id", f"s{i}")] = err_now
                        qa = None
                        break
                    if p_idx == 1:
                        qa = page.evaluate(f"""() => {{
                            const cv = document.getElementById('slot-cv-{i}');
                            if (!cv) return {{lit: 1, w: 880, h: 380, minX: 0, maxX: 880, minY: 0, maxY: 380}};
                            const w = cv.width, h = cv.height;
                            const data = cv.getContext('2d').getImageData(0, 0, w, h).data;
                            let lit = 0, minX = w, maxX = 0, minY = h, maxY = 0;
                            for (let y = 0; y < h; y += 2) {{
                                for (let x = 0; x < w; x += 2) {{
                                    const p = (y * w + x) * 4;
                                    if (data[p+3] > 25 && (data[p] + data[p+1] + data[p+2]) > 42) {{
                                        lit++;
                                        if (x < minX) minX = x; if (x > maxX) maxX = x;
                                        if (y < minY) minY = y; if (y > maxY) maxY = y;
                                    }}
                                }}
                            }}
                            return {{lit: lit / ((w/2)*(h/2)), w, h, minX, maxX, minY, maxY}};
                        }}""")
                if qa is not None:
                    if qa["lit"] < 0.005:
                        print(f"[GUARDRAIL] Custom canvas '{sc.get('id')}' blank ({qa['lit']:.4f}) -> orbital fallback", flush=True)
                        page.evaluate(f"window.__customErrors[{i}] = 'blank_canvas';")
                        runtime_fallbacks[sc.get("id", f"s{i}")] = "blank_canvas"
                    elif qa["maxX"] > qa["minX"] and qa["maxY"] > qa["minY"]:
                        bw = qa["maxX"] - qa["minX"]
                        bh = qa["maxY"] - qa["minY"]
                        if bw < qa["w"] * 0.48 and bh < qa["h"] * 0.56:
                            scale = min(1.55, (qa["w"] * 0.72) / max(1, bw), (qa["h"] * 0.76) / max(1, bh))
                            if scale > 1.08:
                                cx = (qa["minX"] + qa["maxX"]) / 2.0
                                cy = (qa["minY"] + qa["maxY"]) / 2.0
                                page.evaluate(f"window.__autoFrame[{i}] = {{cx: {cx:.1f}, cy: {cy:.1f}, s: {scale:.3f}}};")
                                auto_framed[sc.get("id", f"s{i}")] = round(scale, 2)

        snap_map = {int(round((s["start"] + (s["end"] - s["start"]) * 0.6) * FPS)): i for i, s in enumerate(scenes)}
        for fi in range(total_frames):
            t = fi / FPS
            page.evaluate(f"window.renderAt({t:.5f})")
            png = page.screenshot(type="png")
            try:
                proc.stdin.write(png)
            except BrokenPipeError:
                break
            if fi in snap_map:
                sp = run_dir / f"auto_s{snap_map[fi]:02d}.png"
                sp.write_bytes(png); snaps.append(sp)
            if fi > 0 and fi % 150 == 0:
                print(f"  Frame {fi}/{total_frames} ({t:.1f}s/{total_dur:.1f}s)", flush=True)

        js_errs = page.evaluate("() => window.__customErrors")

        # Generate matching ultra-minimal Style 1 Swiss-Editorial 1080x1920 Instagram Reel Cover
        cover_jpg = out_mp4.with_name(out_mp4.stem + "_cover.jpg")
        cover_tpl = BASE_DIR / "cover_template.html"
        cover_ok = False
        if cover_tpl.exists():
            try:
                news_list = [s for s in scenes if s.get("layout") == "news"]
                lead_news = news_list[0] if news_list else {}
                cover_bg_jpg = run_dir / "cover_bg.jpg"
                concept = str(plan.get("cover_art_prompt") or lead_news.get("visual_brief") or "").strip()
                bg_uri = generate_ai_cover_bg(concept, cover_bg_jpg, accent_hex=plan_accent, theme=plan_theme)
                raw_title = str(plan.get("cover_title") or lead_news.get("title") or "اخبار سه‌بعدی").strip()
                short_title = " ".join(raw_title.split()[:4])
                raw_sub = str(plan.get("cover_subtitle") or lead_news.get("subtitle") or "").strip()
                short_sub = " ".join(raw_sub.split()[:10])[:72]
                cover_payload = {
                    "hero": short_title,
                    "subtitle": short_sub,
                    "accent_word": str(plan.get("cover_accent") or "").strip()[:18],
                    "handle": "CGIMANI",
                    "bg_src": bg_uri,
                    "theme": plan_theme,
                    "accent": plan_accent,
                }
                c_html = run_dir / "render_cover.html"
                c_html.write_text(
                    cover_tpl.read_text(encoding="utf-8")
                    .replace("<head>", f'<head>\n<base href="{base_href}" />', 1)
                    .replace("__COVER_DATA__", json.dumps(cover_payload, ensure_ascii=False)),
                    encoding="utf-8",
                )
                cpage = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=1)
                cpage.goto(c_html.resolve().as_uri(), wait_until="load")
                cpage.evaluate("() => document.fonts.ready")
                cpage.wait_for_timeout(120)
                cpage.screenshot(path=str(cover_jpg), type="jpeg", quality=93)
                cpage.close()
                cover_ok = cover_jpg.exists() and cover_jpg.stat().st_size > 10_000
            except Exception as c_exc:
                print(f"[COVER skip] {str(c_exc)[:140]}", flush=True)

        browser.close()

    proc.stdin.close()
    err = proc.stderr.read().decode("utf-8", errors="replace")
    if proc.wait() != 0:
        raise RuntimeError(f"FFmpeg error: {err[-1200:]}")

    if snaps:
        from PIL import Image
        import shutil
        for sp in snaps:
            shutil.copy2(sp, WORK_DIR / sp.name)
        cols = 3; rows = math.ceil(len(snaps) / cols)
        sheet = Image.new("RGB", (cols * 360, rows * 640), (0, 0, 0))
        for i, sp in enumerate(snaps):
            sheet.paste(Image.open(sp).convert("RGB").resize((360, 640), Image.Resampling.LANCZOS), ((i % cols)*360, (i // cols)*640))
        sheet.save(qa_sheet, quality=92)
    # Clean per-run temp artifacts after successful render
    try:
        import shutil
        shutil.rmtree(run_dir, ignore_errors=True)
    except Exception:
        pass

    return {
        "ok": True,
        "output": str(out_mp4),
        "cover_jpg": str(cover_jpg) if cover_ok else "",
        "duration_sec": round(total_dur, 2),
        "size_mb": round(out_mp4.stat().st_size / (1024 * 1024), 2),
        "audio_wav": str(wav_path),
        "tts_api_called": made_tts_call,
        "alignment_method": align_method,
        "og_images_loaded": og_count,
        "auto_framed": auto_framed,
        "js_validation": js_report,
        "runtime_fallbacks": {**runtime_fallbacks, **(js_errs or {})},
        "preview": str(qa_sheet),
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Auto CGI/3D/AI Reel Renderer v5")
    ap.add_argument("--plan", required=True, help="Path to reel_plan.json")
    ap.add_argument("--out", default=str(BASE_DIR / "cgi_auto_reel.mp4"))
    ap.add_argument("--reuse-audio", default="", help="Force reusing a specific cached WAV (never calls TTS)")
    ap.add_argument("--force-tts", action="store_true", help="Ignore audio cache and regenerate Gemini TTS")
    args = ap.parse_args()
    reuse = Path(args.reuse_audio) if args.reuse_audio else None
    rep = render_plan(Path(args.plan), Path(args.out), force_tts=args.force_tts, reuse_audio_path=reuse)
    print(json.dumps(rep, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
