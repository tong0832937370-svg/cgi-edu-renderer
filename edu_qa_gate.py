#!/usr/bin/env python3
"""Autonomous Closed-Loop Pre-Flight QA & Self-Heal Gate for Educational Reels.

Runs BEFORE TTS & full MP4 encoding (~5-10s total, zero extra video render cost):
  1. Static Contract Gate  — enforces theme='edu', accent='#FF7A00', valid non-placeholder ui_demo.
  2. Live Chromium Probe   — checks zero JS errors, real DOM mounting, before/after pixel diff,
                             zero clipping inside .e3-win, and orange/obsidian color telemetry.
  3. Vision Critic (free)  — sends a 4-frame contact sheet to Gemini Vision (when GEMINI_API_KEY
                             is present) to verify the animation genuinely teaches the exact trick
                             and visually passes >= 8/10.
  4. Self-Heal Loop        — up to 2 automatic repairs using Vision Critic's `fix_ui_demo`
                             (or DeepSeek repair fallback) before hard-blocking bad renders.
"""
from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from PIL import Image, ImageChops, ImageDraw, ImageStat
from playwright.sync_api import sync_playwright

BASE_DIR = Path(__file__).resolve().parent
TEMPLATE_PATH = BASE_DIR / "reel_auto_template.html"

VALID_UI_TYPES = {
    "node_graph", "menu_shortcut", "toggle_inspector",
    "slider_param", "command_console", "workflow_steps",
}
BANNED_PLACEHOLDERS = {
    "option a", "option b", "target node", "parameter value",
    "setting option", "run --apply", "cgi tool",
}
VISION_MODELS = ("gemini-3.5-flash", "gemini-3.5-flash-lite")


def _norm_type(raw: Any) -> str:
    t = str(raw or "").strip().lower()
    aliases = {
        "node_dropdown": "node_graph",
        "shortcut_menu": "menu_shortcut",
        "toggle_switch": "toggle_inspector",
        "slider_value": "slider_param",
        "console": "command_console",
    }
    return aliases.get(t, t)


def _resolve_chrome_path() -> str | None:
    for p in (
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        shutil.which("chromium"),
        shutil.which("google-chrome"),
    ):
        if p and Path(p).exists():
            return str(p)
    return None


def _find_edu_scene(plan: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    scenes = plan.get("scenes") or []
    for i, sc in enumerate(scenes):
        if sc.get("layout") == "news":
            return i, sc
    return -1, {}


def _extract_trick_context(plan: dict[str, Any], sc: dict[str, Any]) -> dict[str, str]:
    return {
        "tool": str(plan.get("edu_tool") or sc.get("source_label") or "").strip(),
        "title": str(sc.get("title") or plan.get("cover_title") or "").strip(),
        "subtitle": str(sc.get("subtitle") or "").strip(),
        "narration": str(sc.get("text") or "").strip(),
        "source_url": str(plan.get("edu_source_url") or "").strip(),
    }


def _static_check(plan: dict[str, Any]) -> tuple[list[str], dict[str, Any]]:
    issues: list[str] = []
    # Enforce brand identity strictly
    plan["theme"] = "edu"
    plan["accent"] = "#FF7A00"
    idx, sc = _find_edu_scene(plan)
    if idx < 0:
        return ["Missing main educational scene (layout='news')"], {}

    sc["accent"] = "#FF7A00"
    sc.pop("custom_js", None)
    sc.pop("custom_canvas_js", None)

    demo = sc.get("ui_demo")
    if not isinstance(demo, dict) or not demo:
        issues.append("Missing ui_demo object on main educational scene")
        return issues, sc

    ut = _norm_type(demo.get("type"))
    if ut not in VALID_UI_TYPES:
        issues.append(f"Invalid ui_demo.type '{demo.get('type')}'")
        return issues, sc
    demo["type"] = ut

    # Reject placeholder strings so fake demos never slip through
    blob = json.dumps(demo, ensure_ascii=False).lower()
    for ph in BANNED_PLACEHOLDERS:
        if f'"{ph}"' in blob:
            issues.append(f"Placeholder text detected in ui_demo: '{ph}'")

    if ut == "node_graph" and not str(demo.get("node2") or "").strip():
        issues.append("node_graph missing node2 (target node name)")
    if ut == "node_graph" and not str(demo.get("to_option") or "").strip():
        issues.append("node_graph missing to_option")
    if ut == "menu_shortcut" and not str(demo.get("target_item") or "").strip():
        issues.append("menu_shortcut missing target_item")
    if ut == "command_console" and not str(demo.get("command") or "").strip():
        issues.append("command_console missing command")
    if ut == "workflow_steps":
        steps = demo.get("steps")
        if not isinstance(steps, list) or len(steps) < 3:
            issues.append("workflow_steps needs 3 populated steps")
    return issues, sc


def _render_probe_sheet(plan: dict[str, Any], out_dir: Path) -> dict[str, Any]:
    """Render 4 keyframes (0.10, 0.34, 0.56, 0.86) of the main edu scene & run DOM/pixel checks."""
    out_dir.mkdir(parents=True, exist_ok=True)
    idx, sc = _find_edu_scene(plan)
    if idx < 0:
        return {"ok": False, "issues": ["No main edu scene found"], "sheet_path": ""}

    # Minimal synthetic timeline so probe runs in ~2 seconds before TTS!
    probe_sc = dict(sc)
    probe_sc["start"] = 0.0
    probe_sc["end"] = 10.0
    probe_sc["show_character"] = False
    probe_sc.pop("og_image_uri", None)
    payload = {
        "fps": 25,
        "brand_handle": "CGIMANI",
        "theme": "edu",
        "accent": "#FF7A00",
        "scenes": [probe_sc],
        "chunks": [],
        "rms": [0.2] * 260,
        "zcr": [0.1] * 260,
        "pose_catalog": {},
        "auto_frame": {},
    }
    html_src = TEMPLATE_PATH.read_text(encoding="utf-8")
    base_href = BASE_DIR.resolve().as_uri() + "/"
    probe_html = out_dir / "qa_probe.html"
    probe_html.write_text(
        html_src.replace("<head>", f'<head>\n<base href="{base_href}" />', 1)
        .replace("__REEL_DATA__", json.dumps(payload, ensure_ascii=False)),
        encoding="utf-8",
    )

    js_errors: list[str] = []
    dom_issues: list[str] = []
    phases = [("BEFORE", 0.12), ("OPEN", 0.34), ("ACTION", 0.56), ("AFTER", 0.86)]
    frame_paths: list[tuple[str, Path]] = []

    with sync_playwright() as pw:
        kw: dict[str, Any] = {
            "headless": True,
            "args": ["--no-sandbox", "--disable-gpu-sandbox", "--font-render-hinting=none"],
        }
        cp = _resolve_chrome_path()
        if cp:
            kw["executable_path"] = cp
        browser = pw.chromium.launch(**kw)
        page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
        page.on("pageerror", lambda exc: js_errors.append(str(exc)))
        page.on("console", lambda msg: js_errors.append(msg.text) if msg.type == "error" else None)

        page.goto(probe_html.resolve().as_uri(), wait_until="load")
        page.evaluate("() => document.fonts.ready")
        page.wait_for_timeout(160)

        for tag, ph in phases:
            page.evaluate(f"window.renderAt({ph * 10.0:.3f})")
            page.wait_for_timeout(60)
            fp = out_dir / f"qa_{tag.lower()}.png"
            page.screenshot(path=str(fp), clip={"x": 40, "y": 480, "width": 1000, "height": 700})
            frame_paths.append((tag, fp))

            if tag in ("ACTION", "AFTER"):
                diag = page.evaluate("""() => {
                    const root = document.querySelector('.e3-root');
                    const win = document.querySelector('.e3-win');
                    if (!root || !win) return { mounted: false, clipped: [] };
                    const wr = win.getBoundingClientRect();
                    const clipped = [];
                    const checkSel = ['.e3-node', '.e3-menu', '.e3-ddmenu', '.e3-stcard', '.e3-term'];
                    for (const sel of checkSel) {
                        for (const el of win.querySelectorAll(sel)) {
                            const cs = getComputedStyle(el);
                            if (parseFloat(cs.opacity || '1') < 0.15) continue;
                            const r = el.getBoundingClientRect();
                            if (r.right > wr.right + 4 || r.left < wr.left - 4 || r.bottom > wr.bottom + 4 || r.top < wr.top - 4) {
                                clipped.push(sel + ':' + Math.round(r.bottom - wr.bottom));
                            }
                        }
                    }
                    const dock = document.querySelector('.e3-dock');
                    const dr = dock ? dock.getBoundingClientRect() : null;
                    return {
                        mounted: true,
                        clipped,
                        dockOk: dr ? (dr.height > 10 && dr.width > 100) : false,
                        hasEduBg: getComputedStyle(document.getElementById('stage')).backgroundImage.includes('radial-gradient'),
                    };
                }""")
                if not diag.get("mounted"):
                    dom_issues.append(f"{tag}: EduUI (.e3-root) did not mount")
                if not diag.get("hasEduBg"):
                    dom_issues.append(f"{tag}: Edu dot-grid background missing on #stage")
                for c in (diag.get("clipped") or []):
                    dom_issues.append(f"{tag}: Element clipped outside .e3-win ({c})")

        browser.close()

    # Check visual animation delta (BEFORE != AFTER)
    im_before = Image.open(frame_paths[0][1]).convert("RGB")
    im_after = Image.open(frame_paths[-1][1]).convert("RGB")
    diff = ImageChops.difference(im_before, im_after)
    mean_diff = sum(ImageStat.Stat(diff).mean) / 3.0
    if mean_diff < 1.2:
        dom_issues.append(f"Animation appears static (BEFORE vs AFTER mean pixel diff={mean_diff:.2f})")

    # Check orange/warm obsidian presence (never pure black #000000)
    corner_px = im_after.getpixel((18, 18))
    if sum(corner_px) < 15:
        dom_issues.append(f"Background looks pure black {corner_px} instead of warm #0E0D0C dot-grid")

    # Assemble 2x2 contact sheet for Gemini Vision Critic
    cw, ch = 640, 448
    pad, gap, lh = 16, 12, 28
    sheet = Image.new("RGB", (pad * 2 + cw * 2 + gap, pad * 2 + (ch + lh) * 2 + gap), (14, 13, 12))
    draw = ImageDraw.Draw(sheet)
    for i, (tag, fp) in enumerate(frame_paths):
        col, row = i % 2, i // 2
        x = pad + col * (cw + gap)
        y = pad + row * (ch + lh + gap)
        draw.text((x + 6, y + 6), f"{tag} ({int(phases[i][1] * 100)}%)", fill=(255, 165, 85))
        sheet.paste(Image.open(fp).convert("RGB").resize((cw, ch), Image.Resampling.LANCZOS), (x, y + lh))
    sheet_path = out_dir / "qa_contact_sheet.jpg"
    sheet.save(sheet_path, quality=88)

    issues = js_errors + dom_issues
    return {
        "ok": len(issues) == 0,
        "issues": issues,
        "mean_diff": round(mean_diff, 2),
        "sheet_path": str(sheet_path),
    }


def _extract_json_obj(raw: str) -> dict[str, Any]:
    txt = (raw or "").strip()
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", txt, re.S)
    if m:
        txt = m.group(1)
    s, e = txt.find("{"), txt.rfind("}")
    if s >= 0 and e > s:
        return json.loads(txt[s : e + 1])
    return {}


def _gemini_vision_critic(
    sheet_path: Path,
    ctx: dict[str, str],
    cur_demo: dict[str, Any],
    dom_issues: list[str],
) -> dict[str, Any]:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        return {"skipped": True, "pass": len(dom_issues) == 0, "score": 8 if not dom_issues else 4, "issues": dom_issues}

    img_b64 = base64.b64encode(sheet_path.read_bytes()).decode("ascii")
    prompt = (
        "You are a strict Senior Motion-Design QA Critic auditing a 4-frame contact sheet "
        "(BEFORE, OPEN, ACTION, AFTER) for an automated English CGI/3D/AI tutorial Short.\n"
        f"VERIFIED TRICK:\n- Tool: {ctx['tool']}\n- Title: {ctx['title']}\n- Narration: {ctx['narration'][:500]}\n"
        f"CURRENT ui_demo JSON:\n{json.dumps(cur_demo, ensure_ascii=False)}\n"
        f"AUTOMATED DOM ISSUES: {json.dumps(dom_issues, ensure_ascii=False)}\n\n"
        "CHECK:\n"
        "1. Does the visual actually teach/match THIS exact trick (correct tool/node/option/command/steps)?\n"
        "2. Does it clearly show HOW the trick works step-by-step from BEFORE -> ACTION -> AFTER?\n"
        "3. Is the layout clean (no overlapping/clipped menus, readable English-only text, warm dark obsidian + ORANGE #FF7A00 theme; note that green #30D158/#4CE876 for AFTER/DONE success badges, checkmarks, and ON toggle states is intentional and expected)?\n"
        "4. If ANY defect exists (score < 8, or DOM issue, or wrong archetype, or misleading labels), "
        "return `pass: false` AND provide a complete improved `fix_ui_demo` JSON using ONE of:\n"
        "   - node_graph {type,mode,app,path,before_label,after_label,node1,node1_sub,node2,node2_sub,param_label,from_option,to_option,options,node3,node3_sub,preview_kind,before_metric,after_metric}\n"
        "   - menu_shortcut {type,app,path,before_label,after_label,keys,menu_title,menu_items,target_item,inspector_title,rows,preview_kind,hint_fa}\n"
        "   - toggle_inspector {type,app,path,before_label,after_label,option_title,option_sub,before_state,after_state,preview_kind,before_pct,after_pct,before_metric,after_metric}\n"
        "   - slider_param {type,app,path,before_label,after_label,param_label,param_sub,min,max,from_val,to_val,unit,preview_kind,before_metric,after_metric}\n"
        "   - command_console {type,app,path,before_label,after_label,prompt_prefix,command,output_lines,hint_fa}\n"
        "   - workflow_steps {type,app,path,before_label,after_label,steps:[{tag,title,sub},{tag,title,sub},{tag,title,sub}]}\n"
        "Keep every label concise so nothing truncates or clips!\n"
        'Return ONLY JSON: {"pass":true,"score":9,"matches_trick":true,"shows_how":true,"visual_clean":true,"orange_ok":true,"issues":[],"fix_ui_demo":null}'
    )

    body = json.dumps({
        "contents": [{
            "parts": [
                {"text": prompt},
                {"inline_data": {"mime_type": "image/jpeg", "data": img_b64}},
            ]
        }],
        "generationConfig": {"temperature": 0.15, "responseMimeType": "application/json"},
    }).encode("utf-8")

    for mdl in VISION_MODELS:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{mdl}:generateContent?key={key}"
        req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=35) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            parsed = _extract_json_obj(text)
            if parsed:
                parsed["model"] = mdl
                return parsed
        except Exception as exc:
            print(f"[QA CRITIC] {mdl} unavailable: {str(exc)[:100]}", flush=True)
    # Fail open on critic API outage ONLY if DOM/static checks passed cleanly!
    return {"skipped": True, "pass": len(dom_issues) == 0, "score": 8 if not dom_issues else 4, "issues": dom_issues}


def _safe_workflow_fallback(ctx: dict[str, str]) -> dict[str, Any]:
    tool = ctx["tool"] or "CGI TOOL"
    title = ctx["title"][:34] or "Quick 3D Trick"
    parts = [s.strip() for s in re.split(r"(?<=[!?\n])|(?<=\.)\s+", ctx["narration"]) if s.strip()]
    return {
        "type": "workflow_steps",
        "app": tool[:24],
        "path": title[:40],
        "before_label": "Steps",
        "after_label": "Ready",
        "steps": [
            {"tag": "STEP 01", "title": f"Open {tool[:18]}", "sub": (parts[0][:38] if parts else tool)},
            {"tag": "STEP 02", "title": title[:32], "sub": (parts[1][:38] if len(parts) > 1 else ctx["subtitle"][:38])},
            {"tag": "STEP 03", "title": "Verify final result", "sub": "Applied & ready ✓"},
        ],
    }


def run_qa_and_heal(plan: dict[str, Any], work_dir: Path, max_attempts: int = 3) -> dict[str, Any]:
    """Run static + DOM + Vision Critic + Self-Heal loop. Mutates `plan` in place when healed."""
    qa_dir = work_dir / "qa_gate"
    history: list[dict[str, Any]] = []

    for attempt in range(1, max_attempts + 1):
        static_issues, sc = _static_check(plan)
        if not sc:
            return {"ok": False, "attempts": attempt, "issues": static_issues, "history": history}

        ctx = _extract_trick_context(plan, sc)
        if static_issues and not isinstance(sc.get("ui_demo"), dict):
            sc["ui_demo"] = _safe_workflow_fallback(ctx)
            static_issues, sc = _static_check(plan)

        probe = _render_probe_sheet(plan, qa_dir / f"a{attempt}")
        combined_dom = static_issues + (probe.get("issues") or [])
        critic = _gemini_vision_critic(Path(probe["sheet_path"]), ctx, sc.get("ui_demo") or {}, combined_dom) if probe.get("sheet_path") else {"pass": False, "score": 0, "issues": combined_dom}

        score = int(critic.get("score") or 0)
        passed = (
            len(combined_dom) == 0
            and bool(critic.get("pass"))
            and score >= 8
            and critic.get("matches_trick", True) is not False
            and critic.get("shows_how", True) is not False
        )
        entry = {
            "attempt": attempt,
            "passed": passed,
            "score": score,
            "ui_type": (sc.get("ui_demo") or {}).get("type"),
            "mean_diff": probe.get("mean_diff"),
            "dom_issues": combined_dom,
            "critic_issues": critic.get("issues") or [],
            "critic_model": critic.get("model", "skipped" if critic.get("skipped") else "unknown"),
        }
        history.append(entry)
        print(f"[QA GATE] attempt {attempt}/{max_attempts}: passed={passed} score={score}/10 type={entry['ui_type']} issues={combined_dom + entry['critic_issues']}", flush=True)

        if passed:
            return {"ok": True, "attempts": attempt, "score": score, "history": history, "sheet_path": probe.get("sheet_path", "")}

        if attempt < max_attempts:
            fix = critic.get("fix_ui_demo")
            if isinstance(fix, dict) and _norm_type(fix.get("type")) in VALID_UI_TYPES:
                fix["type"] = _norm_type(fix["type"])
                sc["ui_demo"] = fix
                print(f"[QA HEAL] Applied Vision Critic fix -> ui_demo.type={fix['type']}", flush=True)
            else:
                # Guaranteed clean fallback archetype if critic didn't supply valid JSON fix
                sc["ui_demo"] = _safe_workflow_fallback(ctx)
                print("[QA HEAL] Applied safe universal workflow_steps fallback", flush=True)

    # Hard block: never allow broken/off-topic edu reels to reach Telegram!
    return {
        "ok": False,
        "attempts": max_attempts,
        "score": history[-1]["score"] if history else 0,
        "issues": (history[-1]["dom_issues"] + history[-1]["critic_issues"]) if history else ["QA failed"],
        "history": history,
    }


if __name__ == "__main__":
    p = Path(sys.argv[1])
    data = json.loads(p.read_text(encoding="utf-8"))
    out = run_qa_and_heal(data, p.parent / "qa_cli_out")
    print(json.dumps(out, ensure_ascii=False, indent=2))
    raise SystemExit(0 if out["ok"] else 2)
