#!/usr/bin/env python3
"""Generate crisp, high-CTR English YouTube Shorts Title/Description/Tags (<= 55 char title, zero '|' bloat)."""
from __future__ import annotations

import html
import re
from typing import Any


def _strip_html(s: str) -> str:
    txt = re.sub(r"<br\s*/?>", "\n", str(s or ""), flags=re.IGNORECASE)
    return re.sub(r"<[^>]+>", "", txt).strip()


def build_youtube_seo(plan: dict[str, Any], is_edu: bool = True) -> dict[str, str]:
    cover_title = _strip_html(plan.get("cover_title") or "")
    cover_sub = _strip_html(plan.get("cover_subtitle") or "")
    news_scenes = [s for s in (plan.get("scenes") or []) if s.get("layout") == "news"]
    edu_tool = _strip_html(plan.get("edu_tool") or "")
    src_url = str(plan.get("edu_source_url") or "").strip()

    raw = cover_title or (news_scenes[0].get("title") if news_scenes else "Fast 3D Workflow Trick")
    tool_short = edu_tool.split()[0] if edu_tool else ""
    if tool_short and tool_short.lower() not in raw.lower() and len(raw) + len(tool_short) < 38:
        raw = f"{tool_short} Trick: {raw}"
    yt_title = f"{raw[:46].rstrip(' .-|')} #Shorts"

    lines = [
        f"{cover_title or 'Quick 3D Trick'}" + (f" — {cover_sub}" if cover_sub else ""),
        "",
    ]
    if news_scenes:
        lines.append("Steps covered:")
        for i, s in enumerate(news_scenes, 1):
            st = _strip_html(s.get("title") or "")
            ss = _strip_html(s.get("subtitle") or "")
            lines.append(f"{i}. {st}" + (f" — {ss}" if ss else ""))
        lines.append("")
    if src_url.startswith(("http://", "https://")):
        lines.append(f"Official source: {src_url}")
        lines.append("")
    tool_tag = f" #{re.sub(r'[^A-Za-z0-9]', '', tool_short)}" if tool_short else ""
    lines += [
        "Subscribe for daily 3D, CGI, Blender, Unreal Engine & AI tips — zero fluff.",
        "Instagram & Telegram: @CGImani",
        "",
        f"#Shorts #3D #CGI #Tutorial #CGIMANI{tool_tag}",
    ]
    tags_list = [t for t in [tool_short, "3D", "CGI", "Blender", "Unreal Engine", "3D Tutorial", "VFX", "AI 3D", "CGIMANI", "Shorts"] if t]
    return {"title": yt_title, "description": "\n".join(lines)[:4500], "tags": ", ".join(tags_list[:15])}
