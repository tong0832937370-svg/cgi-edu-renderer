#!/usr/bin/env python3
"""Generate 16:9 (1280x720) YouTube Thumbnail + SEO Title/Description/Tags for CGIMANI Edu Reels."""
from __future__ import annotations

import html
import re
from pathlib import Path
from typing import Any


def _strip_html(s: str) -> str:
    txt = re.sub(r"<br\s*/?>", "\n", str(s or ""), flags=re.IGNORECASE)
    return re.sub(r"<[^>]+>", "", txt).strip()


def _esc(s: str) -> str:
    return html.escape(str(s or ""), quote=True)


def build_youtube_seo(plan: dict[str, Any], is_edu: bool = True) -> dict[str, str]:
    cover_title = _strip_html(plan.get("cover_title") or "")
    cover_sub = _strip_html(plan.get("cover_subtitle") or "")
    news_scenes = [s for s in (plan.get("scenes") or []) if s.get("layout") == "news"]
    edu_tool = _strip_html(plan.get("edu_tool") or "")
    src_url = str(plan.get("edu_source_url") or "").strip()

    prefix = f"{edu_tool} | " if edu_tool and edu_tool.lower() not in cover_title.lower() else ""
    base_title = f"{prefix}{cover_title or 'ترفند کاربردی سه‌بعدی'}"
    yt_title = (f"{base_title} — {cover_sub}" if cover_sub and len(base_title) + len(cover_sub) < 78 else base_title)
    yt_title = (yt_title[:86].rstrip(" —-") + " | آموزش سریع 3D #Shorts")[:100]

    lines = [
        f"🎓 {cover_title or 'ترفند سریع سه‌بعدی'} — {cover_sub or 'آموزش کوتاه و کاربردی برای تولید سریع‌تر'}",
        "",
    ]
    if news_scenes:
        lines.append("مراحل و نکات این ویدیو:")
        for i, s in enumerate(news_scenes, 1):
            st = _strip_html(s.get("title") or "")
            ss = _strip_html(s.get("subtitle") or "")
            lines.append(f"{i}. {st}" + (f" — {ss}" if ss else ""))
        lines.append("")
    if src_url.startswith(("http://", "https://")):
        lines.append(f"🔗 منبع رسمی: {src_url}")
        lines.append("")
    lines += [
        "━━━━━━━━━━━━━━━━━━━━",
        "📌 سابسکرایب کن تا هر روز ترفندها و اخبار داغ CGI، Blender، Unreal و AI رو کوتاه و بی‌حاشیه بگیری!",
        "تلگرام و اینستاگرام: @CGImani",
        "",
        "#CGIMANI #CGI #3D #Tutorial #Shorts" + (f" #{re.sub(r'[^A-Za-z0-9]', '', edu_tool)}" if edu_tool else ""),
    ]
    tags_list = [t for t in [edu_tool, "آموزش سه‌بعدی", "CGI", "3D", "CGIMANI", "Shorts", "ترفند", "Blender", "AI"] if t]
    return {"title": yt_title, "description": "\n".join(lines)[:4500], "tags": ", ".join(tags_list[:15])}


def render_youtube_thumbnail(
    plan: dict[str, Any],
    out_jpg: Path,
    cover_jpg: Path | str | None = None,
    is_edu: bool = True,
    fonts_dir: Path | None = None,
) -> bool:
    from PIL import Image
    from playwright.sync_api import sync_playwright

    accent = "#FF7A00" if is_edu else "#FF3B30"
    bg_hex = "#0E0D0C" if is_edu else "#050505"
    badge_txt = "آموزش سریع 3D" if is_edu else "خبر داغ CGI & AI"
    raw_title = _strip_html(plan.get("cover_title") or "ترفند کاربردی 3D")
    raw_accent = _strip_html(plan.get("cover_accent") or "")
    raw_sub = _strip_html(plan.get("cover_subtitle") or "")

    title_html = _esc(raw_title)
    if raw_accent and raw_accent in raw_title:
        title_html = title_html.replace(_esc(raw_accent), f'<span class="acc">{_esc(raw_accent)}</span>', 1)

    art_uri = ""
    if cover_jpg:
        cp = Path(cover_jpg)
        if cp.exists() and cp.stat().st_size > 8000:
            art_crop = out_jpg.with_name(out_jpg.stem + "_art_src.jpg")
            im = Image.open(cp).convert("RGB")
            w, h = im.size
            im.crop((0, int(h * 0.34), w, int(h * 0.90))).resize((760, 720), Image.Resampling.LANCZOS).save(art_crop, quality=92)
            art_uri = art_crop.resolve().as_uri()

    font_css = ""
    if fonts_dir and fonts_dir.exists():
        for fname, fam, wt in [
            ("Estedad-ExtraBold.ttf", "Est", "800"),
            ("Estedad-Bold.ttf", "Est", "700"),
            ("Vazirmatn-ExtraBold.ttf", "Vz", "800"),
            ("Vazirmatn-Bold.ttf", "Vz", "700"),
        ]:
            fp = fonts_dir / fname
            if fp.exists():
                font_css += f"@font-face{{font-family:'{fam}';src:url('{fp.resolve().as_uri()}');font-weight:{wt};}}\n"

    art_block = f'<img class="art" src="{art_uri}"/>' if art_uri else '<div class="art-fallback"></div>'
    html_doc = f"""<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"/>
    <style>
      {font_css}
      *{{box-sizing:border-box;margin:0;padding:0;}}
      body{{width:1280px;height:720px;overflow:hidden;position:relative;background-color:{bg_hex};
        background-image:radial-gradient(rgba(255,122,0,0.24) 2px, transparent 2px);background-size:34px 34px;
        font-family:'Est','Vz',Vazirmatn,Tahoma,sans-serif;color:#FFFFFF;}}
      .art{{position:absolute;left:0;top:0;width:720px;height:720px;object-fit:cover;filter:contrast(1.08) saturate(1.12);}}
      .art-fallback{{position:absolute;left:-60px;top:60px;width:620px;height:620px;border-radius:50%;
        background:radial-gradient(circle,{accent}55 0%,{accent}18 42%,transparent 72%);border:2px solid {accent}55;}}
      .fade{{position:absolute;inset:0;
        background:linear-gradient(270deg,{bg_hex} 0%,{bg_hex} 40%,rgba(14,13,12,0.84) 56%,rgba(14,13,12,0.12) 78%,rgba(14,13,12,0.22) 100%),
          linear-gradient(180deg,rgba(14,13,12,0.88) 0%,rgba(14,13,12,0.0) 18%,rgba(14,13,12,0.0) 84%,rgba(14,13,12,0.68) 100%),
          radial-gradient(circle at 84% 50%,{accent}26 0%,transparent 45%);}}
      .bar{{position:absolute;right:0;top:0;bottom:0;width:12px;background:linear-gradient(180deg,{accent},#FFB057 100%);}}
      .content{{position:relative;z-index:3;width:690px;height:100%;margin-right:58px;display:flex;flex-direction:column;justify-content:center;gap:26px;}}
      .pill{{align-self:flex-start;display:inline-flex;align-items:center;gap:12px;padding:10px 24px;border-radius:99px;font-size:26px;font-weight:800;
        background:{accent}24;border:2px solid {accent};color:#FFF;box-shadow:0 0 32px {accent}44;}}
      .dot{{width:14px;height:14px;border-radius:50%;background:{accent};box-shadow:0 0 14px {accent};}}
      h1{{font-size:92px;font-weight:800;line-height:1.18;letter-spacing:-1px;text-shadow:0 10px 36px rgba(0,0,0,0.75);}}
      .acc{{color:{accent};text-shadow:0 0 42px {accent}88;}}
      p.sub{{font-size:32px;font-weight:700;line-height:1.45;color:#DDD7D0;max-width:620px;}}
      .brand{{position:absolute;left:36px;bottom:28px;z-index:4;direction:ltr;font-family:Inter,system-ui,sans-serif;
        font-size:22px;font-weight:800;letter-spacing:3px;padding:8px 18px;border-radius:10px;
        background:rgba(12,12,12,0.78);border:1.5px solid rgba(255,255,255,0.16);color:#F7F4F0;}}
    </style></head><body>
      {art_block}<div class="fade"></div><div class="bar"></div>
      <div class="content">
        <div class="pill"><span class="dot"></span><span>{_esc(badge_txt)}</span></div>
        <h1>{title_html}</h1>
        {f'<p class="sub">{_esc(raw_sub)}</p>' if raw_sub else ''}
      </div>
      <div class="brand">CGIMANI</div>
    </body></html>"""

    tmp_html = out_jpg.with_name(out_jpg.stem + ".html")
    tmp_html.write_text(html_doc, encoding="utf-8")
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-gpu-sandbox"])
            page = b.new_page(viewport={"width": 1280, "height": 720})
            page.goto(tmp_html.resolve().as_uri(), wait_until="load")
            page.wait_for_timeout(120)
            page.screenshot(path=str(out_jpg), type="jpeg", quality=93)
            b.close()
    finally:
        for f in (tmp_html, out_jpg.with_name(out_jpg.stem + "_art_src.jpg")):
            try:
                if f.exists():
                    f.unlink()
            except Exception:
                pass
    return out_jpg.exists() and out_jpg.stat().st_size > 10_000
