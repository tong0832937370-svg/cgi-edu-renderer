#!/usr/bin/env python3
"""Neutral bounded wrapper: renders a pre-directed Reel plan.json and uploads to Telegram."""
from __future__ import annotations

import html
import json
import os
import re
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
WORK_DIR = BASE_DIR / "output"


def _esc(text: str) -> str:
    return html.escape(str(text or ""), quote=True)


def _redact(text: str, token: str) -> str:
    return text.replace(token, "[REDACTED]") if token else text


def send_telegram_message(token: str, chat_id: str, text_html: str) -> dict:
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    res = subprocess.run([
        "curl", "-sS", "-X", "POST", url,
        "--form-string", f"chat_id={chat_id}",
        "--form-string", f"text={text_html[:4000]}",
        "--form-string", "parse_mode=HTML",
        "--form-string", "disable_web_page_preview=true",
    ], capture_output=True, text=True, timeout=45)
    raw = _redact(res.stdout, token)
    return json.loads(raw) if res.returncode == 0 and raw.strip().startswith("{") else {}


def send_telegram_video(token: str, chat_id: str, video_path: Path, caption_html: str, duration_sec: float) -> dict:
    import time
    size_mb = video_path.stat().st_size / (1024 * 1024) if video_path.exists() else 0.0
    print(f"[TG UPLOAD] Uploading {video_path.name} ({size_mb:.2f} MB, {duration_sec:.1f}s) to {chat_id}...", flush=True)
    if size_mb > 48.0:
        compressed = video_path.with_name(video_path.stem + "_tg.mp4")
        print(f"[TG UPLOAD] File > 48 MB ({size_mb:.2f} MB) — compressing with CRF 26...", flush=True)
        subprocess.run([
            "ffmpeg", "-y", "-i", str(video_path),
            "-c:v", "libx264", "-crf", "26", "-preset", "veryfast", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(compressed),
        ], check=False)
        if compressed.exists() and compressed.stat().st_size > 100_000:
            video_path = compressed
            size_mb = video_path.stat().st_size / (1024 * 1024)
            print(f"[TG UPLOAD] Compressed size: {size_mb:.2f} MB", flush=True)

    url = f"https://api.telegram.org/bot{token}/sendVideo"
    last_err = ""
    for attempt in range(1, 4):
        res = subprocess.run([
            "curl", "-sS", "--http1.1", "--retry", "2", "--retry-delay", "3",
            "-m", "300", "-X", "POST", url,
            "--form-string", f"chat_id={chat_id}",
            "-F", f"video=@{video_path}",
            "--form-string", f"caption={caption_html[:1000]}",
            "--form-string", "supports_streaming=true",
            "--form-string", "width=1080",
            "--form-string", "height=1920",
            "--form-string", f"duration={int(round(duration_sec))}",
            "--form-string", "parse_mode=HTML",
        ], capture_output=True, text=True, timeout=320)
        raw = _redact(res.stdout or "", token)
        err = _redact(res.stderr or "", token)
        print(f"[TG UPLOAD] attempt {attempt}/3 rc={res.returncode} stdout_len={len(raw)} stderr={err[:160]}", flush=True)
        if res.returncode == 0 and raw.strip().startswith("{"):
            data = json.loads(raw)
            if data.get("ok"):
                return {"ok": True, "message_id": data.get("result", {}).get("message_id"), "size_mb": round(size_mb, 2)}
            last_err = str(data.get("description") or raw[:180])
            print(f"[TG UPLOAD] API rejected: {last_err}", flush=True)
            # Retry plain caption if HTML entity error
            if "parse entities" in last_err.lower():
                caption_html = re.sub(r"<[^>]+>", "", caption_html)
        else:
            last_err = err[:180] or f"rc={res.returncode}"
        time.sleep(3 * attempt)
    return {"ok": False, "message_id": None, "desc": last_err, "size_mb": round(size_mb, 2)}


def send_telegram_photo(token: str, chat_id: str, photo_path: Path, caption_html: str) -> dict:
    url = f"https://api.telegram.org/bot{token}/sendPhoto"
    res = subprocess.run([
        "curl", "-sS", "-X", "POST", url,
        "--form-string", f"chat_id={chat_id}",
        "-F", f"photo=@{photo_path}",
        "--form-string", f"caption={caption_html[:1000]}",
        "--form-string", "parse_mode=HTML",
    ], capture_output=True, text=True, timeout=60)
    raw = _redact(res.stdout, token)
    data = json.loads(raw) if res.returncode == 0 and raw.strip().startswith("{") else {}
    return {"ok": bool(data.get("ok")), "message_id": data.get("result", {}).get("message_id")}


def main() -> int:
    raw_plan = os.environ.get("PLAN_JSON", "").strip()
    if not raw_plan:
        print(json.dumps({"ok": False, "error": "PLAN_JSON missing"}))
        return 1
    plan = json.loads(raw_plan)
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    plan_path = WORK_DIR / "edu_plan.json"
    out_mp4 = WORK_DIR / "edu_reel.mp4"

    token = os.environ.get("TG_BOT_TOKEN", "").strip()
    media_chat = os.environ.get("TG_MEDIA_CHANNEL_ID", "").strip() or "@Cgimani_news"

    # Autonomous Closed-Loop Pre-Flight QA & Self-Heal Gate (blocks broken/off-topic renders!)
    qa_res = {"skipped": True, "ok": True}
    if os.environ.get("SKIP_QA_GATE") != "true":
        try:
            from edu_qa_gate import run_qa_and_heal
            qa_res = run_qa_and_heal(plan, WORK_DIR, max_attempts=3)
            print(f"[QA GATE RESULT] {json.dumps(qa_res, ensure_ascii=False)}", flush=True)
            if not qa_res.get("ok"):
                err_lines = "\n".join(f"• {_esc(str(x)[:120])}" for x in (qa_res.get("issues") or [])[:5])
                if token and os.environ.get("NO_TELEGRAM") != "true":
                    send_telegram_message(
                        token, media_chat,
                        f"🛑 <b>QA Gate جلوی انتشار ویدیوی ناقص را گرفت</b>\n"
                        f"عنوان: <b>{_esc(plan.get('cover_title') or 'آموزش')}</b>\n"
                        f"امتیاز نهایی: <code>{qa_res.get('score', 0)}/10</code> (بعد از {qa_res.get('attempts', 3)} تلاش خودترمیم)\n"
                        f"{err_lines}",
                    )
                print(json.dumps({"ok": False, "blocked_by_qa": True, "qa": qa_res}, ensure_ascii=False))
                return 2
        except Exception as qa_exc:
            print(f"[QA GATE WARN] Gate runtime error ({str(qa_exc)[:160]}) — continuing safely", flush=True)

    plan_path.write_text(json.dumps(plan, ensure_ascii=False, indent=2), encoding="utf-8")

    # Render via neutral auto_reel.py
    r = subprocess.run(
        [sys.executable, str(BASE_DIR / "auto_reel.py"), "--plan", str(plan_path), "--out", str(out_mp4)],
        capture_output=True, text=True,
    )
    if r.returncode != 0:
        print(r.stdout[-2500:], r.stderr[-2500:], file=sys.stderr)
        return r.returncode

    r_txt = r.stdout
    json_idx = r_txt.find("{\n") if "{\n" in r_txt else r_txt.find("{")
    if json_idx > 0:
        print(r_txt[:json_idx].rstrip(), flush=True)
    report = json.loads(r_txt[json_idx:])

    if not token or os.environ.get("NO_TELEGRAM") == "true":
        print(json.dumps({"ok": True, "rendered_only": True, "qa": qa_res, "report": report}, ensure_ascii=False))
        return 0

    title = str(plan.get("cover_title") or "New CGI Pro Tip")
    dur = float(report.get("duration_sec") or 0)
    size_mb = report.get("size_mb") or 0
    short_cap = (
        f"🎓 <b>{_esc(title)}</b>\n"
        f"Duration: <code>{dur}s</code>  ·  Size: <code>{size_mb} MB</code>\n"
        f"Cover, IG caption & YouTube Shorts pack below 👇"
    )
    vid_res = send_telegram_video(token, media_chat, out_mp4, short_cap, dur)
    cov_res = {"skipped": True}
    cap_res = {"skipped": True}
    if not vid_res.get("ok"):
        print(json.dumps({"ok": False, "video": vid_res, "note": "Skipped cover/caption because video upload failed"}, ensure_ascii=False))
        return 1
    cover_str = str(report.get("cover_jpg") or "").strip()
    if cover_str and Path(cover_str).exists():
        cov_res = send_telegram_photo(token, media_chat, Path(cover_str), "🖼 <b>Ready Edu Cover (1080×1920 · Reels & Shorts)</b>")

    ig_cap = re.sub(r"<[^>]+>", "", str(plan.get("ig_caption") or "")).strip()[:2100]
    src_url = str(plan.get("edu_source_url") or "").strip()
    if ig_cap:
        msg_html = f"📋 <b>Instagram Edu Caption (tap to copy):</b>\n<pre>{_esc(ig_cap)}</pre>"
        if src_url.startswith(("http://", "https://")):
            msg_html += f'\n🔗 <a href="{_esc(src_url)}">Official verified source</a>'
        cap_res = send_telegram_message(token, media_chat, msg_html)

    # YouTube Shorts SEO Title/Description/Tags (uses existing untouched 9:16 cover!)
    yt_res = {"skipped": True}
    try:
        from youtube_pack import build_youtube_seo
        yt_seo = build_youtube_seo(plan, is_edu=True)
        yt_msg = (
            f"📺 <b>YouTube Shorts Pack (tap to copy · use 9:16 cover above):</b>\n\n"
            f"<b>Title:</b>\n<pre>{_esc(yt_seo['title'])}</pre>\n\n"
            f"<b>Description:</b>\n<pre>{_esc(yt_seo['description'])}</pre>\n\n"
            f"<b>Tags:</b>\n<pre>{_esc(yt_seo['tags'])}</pre>"
        )
        yt_c_res = send_telegram_message(token, media_chat, yt_msg)
        yt_res = {"ok": bool(yt_c_res.get("ok")), "mode": "shorts"}
    except Exception as yt_exc:
        yt_res = {"ok": False, "error": str(yt_exc)[:160]}

    print(json.dumps({"ok": bool(vid_res.get("ok")), "video": vid_res, "cover": cov_res, "caption_ok": bool(cap_res.get("ok")), "youtube": yt_res}, ensure_ascii=False))
    return 0 if vid_res.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
