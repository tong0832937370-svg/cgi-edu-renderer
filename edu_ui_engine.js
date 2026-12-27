/* CGIMANI Universal Edu UI Engine v3 — Studio Glass Step-by-Step Trick Visualizer (880x380)
 * Data-driven, app-agnostic motion graphics engine covering ANY CGI/3D/AI tutorial or trick:
 *   1. node_graph       — Nodes + animated cables + parameter dropdown/badge click + pixel/result preview
 *   2. menu_shortcut    — Breadcrumb + tactile 3D keycaps + popup menu click + inspector rows + viewport
 *   3. toggle_inspector — Settings panel + checkbox/toggle/select flip + before/after result card
 *   4. slider_param     — Interactive numeric slider drag + live readout + before/after visual meter
 *   5. command_console  — Terminal/console command typing + Enter keycap flash + verified output log
 *   6. workflow_steps   — Universal 3-step animated glass timeline synced with narration
 *
 * Legacy aliases preserved: node_dropdown -> node_graph, shortcut_menu -> menu_shortcut,
 *   toggle_switch -> toggle_inspector, slider_value -> slider_param.
 * Zero external deps. Respects window.__EDU_ACCENT (default #FF7A00 for Edu Reels).
 */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutQuint = (t) => 1 - Math.pow(1 - clamp(t), 5);
  const easeOutBack = (t) => {
    t = clamp(t);
    const c1 = 1.45, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const easeInOutCubic = (t) => {
    t = clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const esc = (s) => String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const cut = (s, n) => {
    const t = String(s ?? "").trim();
    return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
  };

  function getAcc() {
    const raw = String(window.__EDU_ACCENT || "#FF7A00").trim();
    const acc = /^#[0-9a-f]{6}$/i.test(raw) ? raw : "#FF7A00";
    const h = acc.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return {
      hex: acc,
      r, g, b,
      rgba: (a) => `rgba(${r},${g},${b},${a})`,
      lite: `rgb(${Math.min(255, r + 52)},${Math.min(255, g + 52)},${Math.min(255, b + 52)})`,
      dark: `rgb(${Math.floor(r * 0.48)},${Math.floor(g * 0.48)},${Math.floor(b * 0.48)})`,
      deep: `rgb(${Math.floor(r * 0.34)},${Math.floor(g * 0.34)},${Math.floor(b * 0.34)})`,
    };
  }

  const STYLE_ID = "edu-ui-v3-styles";
  function ensureStyles() {
    const prev = document.getElementById(STYLE_ID);
    if (prev) prev.remove();
    const A = getAcc();
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = `
      .e3-root {
        position: relative; width: 880px; height: 380px;
        font-family: "Vazirmatn", "Estedad", sans-serif; color: #FFFFFF;
        direction: ltr; overflow: visible; user-select: none;
      }
      .e3-halo {
        position: absolute; inset: 12px 36px 22px; border-radius: 999px;
        background: radial-gradient(ellipse 68% 60% at 50% 50%, ${A.rgba(0.24)} 0%, ${A.rgba(0)} 76%);
        filter: blur(26px); pointer-events: none; z-index: 0;
      }
      .e3-top {
        position: absolute; top: 0; left: 0; right: 0; height: 34px;
        display: flex; align-items: center; justify-content: space-between; z-index: 6; gap: 12px;
      }
      .e3-crumb {
        display: inline-flex; align-items: center; gap: 8px; max-width: 620px;
        font-family: "SF Mono", Menlo, monospace; font-size: 12px; font-weight: 700;
        color: rgba(255,255,255,0.78); letter-spacing: 0.4px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        background: linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 100%);
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 8px 22px rgba(0,0,0,0.45);
        padding: 5px 13px; border-radius: 999px;
      }
      .e3-crumb i {
        width: 7px; height: 7px; border-radius: 50%; background: ${A.hex}; flex-shrink: 0;
        box-shadow: 0 0 10px ${A.hex}, 0 0 18px ${A.rgba(0.65)}; display: inline-block;
      }
      .e3-crumb b { color: ${A.lite}; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }
      .e3-pill {
        font-size: 13px; font-weight: 700; padding: 5px 13px; border-radius: 999px;
        direction: rtl; display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
        border: 1px solid rgba(255,155,70,0.45);
        background: linear-gradient(180deg, ${A.rgba(0.24)} 0%, ${A.rgba(0.10)} 100%);
        box-shadow: inset 0 1px 0 rgba(255,210,165,0.32), 0 6px 18px ${A.rgba(0.18)};
        color: ${A.lite};
      }
      .e3-pill.bad {
        border-color: rgba(255,75,64,0.48);
        background: linear-gradient(180deg, rgba(255,75,64,0.22) 0%, rgba(255,75,64,0.09) 100%);
        color: #FF877F;
      }
      .e3-pill.ok {
        border-color: rgba(48,209,88,0.52);
        background: linear-gradient(180deg, rgba(48,209,88,0.22) 0%, rgba(48,209,88,0.09) 100%);
        box-shadow: inset 0 1px 0 rgba(130,245,160,0.35), 0 6px 18px rgba(48,209,88,0.20);
        color: #4CE876;
      }
      .e3-win {
        position: absolute; top: 44px; left: 0; right: 0; height: 274px; z-index: 2;
        border-radius: 24px; overflow: hidden;
        background:
          radial-gradient(ellipse 90% 80% at 22% 0%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 58%),
          linear-gradient(168deg, rgba(26,23,21,0.94) 0%, rgba(13,12,11,0.97) 55%, rgba(9,8,8,0.99) 100%);
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow:
          0 30px 80px rgba(0,0,0,0.85),
          inset 0 1px 0 rgba(255,255,255,0.24),
          inset 0 -1px 0 rgba(255,255,255,0.05);
      }
      .e3-cam {
        position: absolute; inset: 0; width: 880px; height: 274px;
        transform-origin: center center;
      }
      .e3-win canvas { display: block; width: auto !important; height: auto !important; }
      .e3-glint {
        position: absolute; top: -40px; bottom: -40px; width: 140px;
        background: linear-gradient(105deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.055) 50%, rgba(255,255,255,0) 100%);
        transform: skewX(-18deg); pointer-events: none; z-index: 12;
      }
      .e3-dots {
        position: absolute; top: 13px; left: 16px; display: flex; gap: 6px; z-index: 8; opacity: 0.48;
      }
      .e3-dots span { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.34); }
      .e3-dots span:first-child { background: ${A.rgba(0.9)}; }

      .e3-dock {
        position: absolute; bottom: 0; left: 0; right: 0; height: 50px; z-index: 10;
        display: flex; align-items: center; justify-content: center; gap: 11px;
      }
      .e3-key {
        min-width: 72px; height: 42px; padding: 0 16px; border-radius: 12px;
        display: inline-flex; align-items: center; justify-content: center;
        font-family: "SF Mono", Menlo, monospace; font-size: 16.5px; font-weight: 800; color: #FFFFFF;
        background: linear-gradient(180deg, #2D2A28 0%, #171514 100%);
        border: 1px solid rgba(255,255,255,0.22);
        box-shadow: 0 6px 0 #090807, 0 14px 28px rgba(0,0,0,0.72), inset 0 1.5px 0 rgba(255,255,255,0.28);
      }
      .e3-key.on {
        background: linear-gradient(180deg, ${A.lite} 0%, ${A.dark} 100%);
        border-color: rgba(255,235,215,0.78); transform: translateY(4px);
        box-shadow: 0 2px 0 ${A.deep}, 0 0 28px ${A.rgba(0.75)}, inset 0 1.5px 0 rgba(255,255,255,0.45);
      }
      .e3-hint {
        font-size: 16px; font-weight: 700; color: rgba(255,255,255,0.88);
        direction: rtl; padding: 5px 14px; border-radius: 999px;
        background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12);
      }
      .e3-stepbar {
        display: flex; align-items: center; gap: 8px; direction: rtl;
      }
      .e3-sdot {
        padding: 4px 12px; border-radius: 999px; font-size: 12.5px; font-weight: 700;
        color: rgba(255,255,255,0.48); background: rgba(255,255,255,0.05);
        border: 1px solid rgba(255,255,255,0.10); direction: rtl;
      }
      .e3-sdot.on {
        color: #FFFFFF; background: ${A.rgba(0.24)}; border-color: ${A.rgba(0.70)};
        box-shadow: 0 0 16px ${A.rgba(0.35)};
      }
      .e3-sdot.done {
        color: #4CE876; background: rgba(48,209,88,0.14); border-color: rgba(48,209,88,0.42);
      }

      /* Nodes */
      .e3-node {
        position: absolute; border-radius: 15px; overflow: hidden;
        background: linear-gradient(180deg, rgba(32,29,27,0.96) 0%, rgba(16,15,14,0.98) 100%);
        border: 1px solid rgba(255,255,255,0.16);
        box-shadow: 0 22px 48px rgba(0,0,0,0.78), inset 0 1px 0 rgba(255,255,255,0.20);
      }
      .e3-node.active {
        border-color: ${A.rgba(0.68)};
        box-shadow: 0 22px 48px rgba(0,0,0,0.78), 0 0 28px ${A.rgba(0.22)}, inset 0 1px 0 rgba(255,255,255,0.26);
      }
      .e3-nhead {
        padding: 7px 12px; font-family: "SF Mono", Menlo, monospace; font-size: 11px; font-weight: 700;
        background: linear-gradient(90deg, ${A.rgba(0.38)} 0%, ${A.rgba(0.14)} 100%);
        border-bottom: 1px solid rgba(255,255,255,0.11);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .e3-nhead.src { background: linear-gradient(90deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 100%); }
      .e3-nhead.out { background: linear-gradient(90deg, rgba(48,209,88,0.32) 0%, rgba(48,209,88,0.10) 100%); }
      .e3-nbody {
        padding: 9px 12px; display: flex; flex-direction: column; gap: 6px;
        font-family: "SF Mono", Menlo, monospace; font-size: 11px; color: rgba(255,255,255,0.78);
      }
      .e3-nrow {
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
      }
      .e3-dd {
        padding: 6px 9px; border-radius: 9px; background: ${A.rgba(0.14)};
        border: 1px solid ${A.rgba(0.62)}; color: ${A.lite}; font-weight: 700;
        display: flex; justify-content: space-between; align-items: center; gap: 6px;
        font-size: 12px;
      }
      .e3-dd.ok {
        border-color: rgba(48,209,88,0.62); color: #4CE876; background: rgba(48,209,88,0.15);
        box-shadow: 0 0 18px rgba(48,209,88,0.24);
      }
      .e3-ddmenu {
        position: absolute; width: 178px; border-radius: 13px; padding: 6px;
        background: rgba(24,22,21,0.98); border: 1px solid rgba(255,255,255,0.24);
        box-shadow: 0 24px 56px rgba(0,0,0,0.92), inset 0 1px 0 rgba(255,255,255,0.22);
        z-index: 26; opacity: 0; transform-origin: top center;
      }
      .e3-mitem {
        padding: 7px 10px; border-radius: 8px; font-family: "SF Mono", Menlo, monospace;
        font-size: 12.5px; font-weight: 600; color: rgba(255,255,255,0.82);
        display: flex; justify-content: space-between; align-items: center;
      }
      .e3-mitem.on {
        background: linear-gradient(90deg, ${A.hex} 0%, ${A.dark} 100%); color: #FFFFFF;
        box-shadow: 0 6px 18px ${A.rgba(0.50)}, inset 0 1px 0 rgba(255,255,255,0.32);
      }
      .e3-defbadge {
        display: inline-block; font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 6px;
        background: rgba(48,209,88,0.22); border: 1px solid rgba(48,209,88,0.52); color: #4CE876;
        letter-spacing: 0.6px;
      }

      /* Sidebar / Inspector */
      .e3-side {
        position: absolute; right: 0; top: 0; width: 262px; height: 274px;
        border-left: 1px solid rgba(255,255,255,0.09);
        background: linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(12,11,10,0.75) 100%);
        padding: 16px 20px 14px 16px; display: flex; flex-direction: column; gap: 9px;
      }
      .e3-shead {
        display: flex; justify-content: space-between; align-items: center;
        font-family: "SF Mono", Menlo, monospace; font-size: 11px; font-weight: 700;
        color: rgba(255,255,255,0.56); letter-spacing: 1px; text-transform: uppercase;
        border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 7px;
      }
      .e3-ax {
        display: flex; align-items: center; justify-content: space-between;
        height: 38px; padding: 0 12px; border-radius: 11px;
        background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.09);
        font-family: "SF Mono", Menlo, monospace; font-size: 15px; font-weight: 700;
      }
      .e3-ax span:first-child { font-size: 11.5px; color: rgba(255,255,255,0.60); }
      .e3-ax.bad { border-color: ${A.rgba(0.55)}; background: ${A.rgba(0.14)}; color: ${A.lite}; }
      .e3-ax.good { border-color: rgba(48,209,88,0.52); background: rgba(48,209,88,0.14); color: #4CE876; }
      .e3-note {
        margin-top: auto; border-radius: 12px; padding: 10px 12px;
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.10);
        font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; color: rgba(255,255,255,0.72);
      }
      .e3-note b { display: block; color: #FFFFFF; font-size: 12.5px; margin-bottom: 2px; }
      .e3-menu {
        position: absolute; left: 196px; top: 34px; width: 224px; border-radius: 15px; padding: 7px;
        background: linear-gradient(180deg, rgba(32,29,27,0.97) 0%, rgba(18,16,15,0.98) 100%);
        border: 1px solid rgba(255,255,255,0.22);
        box-shadow: 0 28px 64px rgba(0,0,0,0.90), inset 0 1px 0 rgba(255,255,255,0.26);
        z-index: 20; opacity: 0; transform-origin: top center;
      }
      .e3-mtitle {
        padding: 4px 10px 6px; font-family: "SF Mono", Menlo, monospace; font-size: 10px;
        font-weight: 700; letter-spacing: 1.5px; color: rgba(255,255,255,0.44);
        border-bottom: 1px solid rgba(255,255,255,0.09); margin-bottom: 4px;
      }

      /* Toggle switch */
      .e3-sw {
        width: 62px; height: 34px; border-radius: 999px; background: rgba(255,255,255,0.14);
        border: 1px solid rgba(255,255,255,0.22); position: relative; flex-shrink: 0;
        box-shadow: inset 0 2px 6px rgba(0,0,0,0.45);
      }
      .e3-sw i {
        position: absolute; top: 3px; left: 3px; width: 26px; height: 26px; border-radius: 50%;
        background: linear-gradient(180deg, #FFFFFF 0%, #E0E2E8 100%);
        box-shadow: 0 3px 8px rgba(0,0,0,0.5);
      }
      .e3-sw.on {
        background: linear-gradient(90deg, ${A.hex} 0%, #34D058 100%);
        border-color: #6EF08E; box-shadow: 0 0 24px rgba(48,209,88,0.52);
      }

      /* Slider */
      .e3-track {
        position: relative; width: 100%; height: 14px; border-radius: 999px;
        background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.14);
      }
      .e3-fill {
        position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px;
        background: linear-gradient(90deg, ${A.hex} 0%, ${A.lite} 100%);
        box-shadow: 0 0 18px ${A.rgba(0.55)};
      }
      .e3-thumb {
        position: absolute; top: 50%; width: 28px; height: 28px; border-radius: 50%;
        transform: translate(-50%, -50%);
        background: #FFFFFF; border: 3px solid ${A.hex};
        box-shadow: 0 4px 14px rgba(0,0,0,0.6), 0 0 18px ${A.rgba(0.65)};
      }

      /* Console */
      .e3-term {
        position: absolute; inset: 34px 24px 22px; border-radius: 16px; padding: 18px 22px;
        background: rgba(6,6,7,0.88); border: 1px solid rgba(255,255,255,0.14);
        font-family: "SF Mono", Menlo, monospace; display: flex; flex-direction: column; gap: 12px;
      }
      .e3-cmd {
        font-size: 20px; font-weight: 700; color: #FFFFFF; display: flex; align-items: center; gap: 10px;
        white-space: nowrap; overflow: hidden;
      }
      .e3-cmd b { color: ${A.hex}; }
      .e3-caret {
        display: inline-block; width: 10px; height: 22px; background: ${A.hex};
        box-shadow: 0 0 10px ${A.hex}; vertical-align: middle;
      }
      .e3-out {
        font-size: 13.5px; line-height: 1.55; color: rgba(255,255,255,0.72);
        border-top: 1px solid rgba(255,255,255,0.09); padding-top: 10px;
        display: flex; flex-direction: column; gap: 5px;
      }
      .e3-out .okline { color: #4CE876; font-weight: 700; }

      /* Universal 3-Step Workflow Cards */
      .e3-steps {
        position: absolute; inset: 36px 26px 22px;
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;
        direction: rtl;
      }
      .e3-stcard {
        border-radius: 18px; padding: 18px 16px;
        background: linear-gradient(180deg, rgba(255,255,255,0.055) 0%, rgba(255,255,255,0.015) 100%);
        border: 1px solid rgba(255,255,255,0.12);
        display: flex; flex-direction: column; justify-content: space-between;
        position: relative; overflow: hidden;
      }
      .e3-stcard.on {
        border-color: ${A.rgba(0.76)};
        background: linear-gradient(180deg, ${A.rgba(0.20)} 0%, ${A.rgba(0.05)} 100%);
        box-shadow: 0 12px 32px rgba(0,0,0,0.5), 0 0 28px ${A.rgba(0.24)}, inset 0 1px 0 rgba(255,230,205,0.32);
      }
      .e3-stcard.done {
        border-color: rgba(48,209,88,0.48);
        background: linear-gradient(180deg, rgba(48,209,88,0.12) 0%, rgba(48,209,88,0.02) 100%);
      }
      .e3-stnum {
        width: 34px; height: 34px; border-radius: 10px;
        display: inline-flex; align-items: center; justify-content: center;
        font-family: "SF Mono", Menlo, monospace; font-size: 16px; font-weight: 800;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16); color: #FFFFFF;
      }
      .e3-stcard.on .e3-stnum { background: ${A.hex}; border-color: ${A.lite}; color: #0E0D0C; }
      .e3-stcard.done .e3-stnum { background: #34D058; border-color: #6EF08E; color: #0A140C; }
      .e3-sttag {
        font-family: "SF Mono", Menlo, monospace; font-size: 10.5px; font-weight: 700;
        color: rgba(255,255,255,0.52); direction: ltr; text-align: left;
      }
      .e3-sttitle {
        font-size: 19px; font-weight: 800; line-height: 1.38; color: #FFFFFF;
        margin-top: 10px; text-align: right;
      }
      .e3-stsub {
        font-size: 13px; line-height: 1.45; color: rgba(255,255,255,0.64);
        margin-top: 6px; text-align: right;
      }

      /* Cursor */
      .e3-cur {
        position: absolute; left: 0; top: 0; width: 28px; height: 28px;
        z-index: 50; pointer-events: none; opacity: 0;
        filter: drop-shadow(0 5px 12px rgba(0,0,0,0.92));
      }
      .e3-cur-glow {
        position: absolute; left: 0; top: 0; width: 44px; height: 44px; border-radius: 50%;
        background: radial-gradient(circle, ${A.rgba(0.38)} 0%, ${A.rgba(0)} 70%);
        transform: translate(-50%, -50%); z-index: 48; pointer-events: none; opacity: 0;
      }
      .e3-rip {
        position: absolute; width: 58px; height: 58px; border-radius: 50%;
        border: 2.5px solid ${A.lite}; background: ${A.rgba(0.20)};
        transform: translate(-50%, -50%) scale(0.2); opacity: 0; z-index: 45; pointer-events: none;
      }
    `;
    document.head.appendChild(st);
  }

  function cursorHTML() {
    return `<div class="e3-cur-glow"></div><svg class="e3-cur" viewBox="0 0 28 28" fill="none"><path d="M5 3L23 13.5L14.5 15.8L11.2 24L5 3Z" fill="#FFFFFF" stroke="#000000" stroke-width="1.9" stroke-linejoin="round"/></svg><div class="e3-rip"></div>`;
  }

  function normType(raw) {
    const t = String(raw || "workflow_steps").toLowerCase().trim();
    if (t === "node_graph" || t === "node_dropdown") return "node_graph";
    if (t === "menu_shortcut" || t === "shortcut_menu") return "menu_shortcut";
    if (t === "toggle_inspector" || t === "toggle_switch") return "toggle_inspector";
    if (t === "slider_param" || t === "slider_value") return "slider_param";
    if (t === "command_console" || t === "console") return "command_console";
    return "workflow_steps";
  }

  function setPill(el, state, beforeTxt, afterTxt) {
    if (!el) return;
    if (state === "ok") {
      el.className = "e3-pill ok";
      el.innerHTML = `<span>✓</span><span>${esc(afterTxt)}</span>`;
    } else if (state === "bad") {
      el.className = "e3-pill bad";
      el.innerHTML = `<span>✕</span><span>${esc(beforeTxt)}</span>`;
    } else {
      el.className = "e3-pill";
      el.innerHTML = `<span>●</span><span>${esc(beforeTxt)}</span>`;
    }
  }

  /* Generic data-driven preview canvas (supports pixel_grid, scale_bars, bevel_box, shader_ball, generic_compare) */
  function drawPreview(cv, kind, fix, t, spec) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    const A = getAcc();
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 8;

    if (kind === "pixel_grid") {
      // Visualizes scaling an image uniformly by total pixel area (e.g., ComfyUI Image Scale to Total Pixels -> area)
      const cols = Math.round(lerp(5, 8, fix));
      const rows = Math.round(lerp(5, 8, fix));
      const boxW = Math.min(W - 30, 118), boxH = 118;
      const sx = cx - boxW / 2, sy = cy - boxH / 2 - 6;
      const cw = boxW / cols, ch = boxH / rows;
      // Soft halo
      const g = ctx.createRadialGradient(cx, cy - 6, 8, cx, cy - 6, 92);
      g.addColorStop(0, fix > 0.5 ? "rgba(48,209,88,0.34)" : A.rgba(0.30));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const wave = Math.sin((c / cols) * Math.PI + (r / rows) * Math.PI + t * 1.4);
          const lum = fix > 0.5
            ? lerp(0.28, 0.88, (c + r) / (cols + rows) * 0.8 + 0.1 * wave)
            : ((r + c) % 2 === 0 ? 0.82 : 0.18); // harsh jagged aliasing before vs smooth area average after
          ctx.fillStyle = fix > 0.5
            ? `rgba(${Math.round(lerp(60, 140, lum))},${Math.round(lerp(205, 250, lum))},${Math.round(lerp(110, 175, lum))},0.88)`
            : `rgba(${Math.round(lerp(90, 255, lum))},${Math.round(lerp(65, 165, lum))},${Math.round(lerp(40, 90, lum))},0.82)`;
          ctx.fillRect(sx + c * cw + 1, sy + r * ch + 1, Math.max(2, cw - 2), Math.max(2, ch - 2));
        }
      }
      ctx.strokeStyle = fix > 0.5 ? "#4CE876" : A.hex;
      ctx.lineWidth = 2.2;
      ctx.strokeRect(sx, sy, boxW, boxH);
      ctx.font = "700 10.5px 'SF Mono', Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = fix > 0.5 ? "#4CE876" : A.lite;
      ctx.fillText(
        fix > 0.5 ? cut(spec?.after_metric || "AREA UNIFORM ✓", 18) : cut(spec?.before_metric || "UNEVEN SCALE", 18),
        cx, H - 24
      );
      ctx.fillStyle = "rgba(255,255,255,0.52)";
      ctx.font = "600 10px 'SF Mono', Menlo, monospace";
      ctx.fillText(fix > 0.5 ? "1.0 MP · BALANCED" : "MANUAL RESIZE", cx, H - 8);
      return;
    }

    if (kind === "shader_ball") {
      const R = 52;
      const g = ctx.createRadialGradient(cx - 10, cy - 12, 4, cx, cy, R + 22);
      g.addColorStop(0, fix > 0.5 ? "rgba(76,232,118,0.36)" : A.rgba(0.32));
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy - 6, R, 0, Math.PI * 2); ctx.clip();
      const sg = ctx.createRadialGradient(cx - 18, cy - 22, 4, cx, cy - 6, R * 1.15);
      sg.addColorStop(0, fix > 0.5 ? "#F4F6F9" : "#9E7866");
      sg.addColorStop(0.6, fix > 0.5 ? "#444D5E" : "#402D24");
      sg.addColorStop(1, "#0B0A0A");
      ctx.fillStyle = sg; ctx.fillRect(cx - R, cy - R - 6, R * 2, R * 2);
      for (let i = -5; i <= 5; i++) {
        const y = cy - 6 + i * 14;
        ctx.strokeStyle = fix > 0.5 ? "rgba(255,255,255,0.30)" : A.rgba(0.22);
        ctx.lineWidth = fix > 0.5 ? 4 : 2.5;
        ctx.beginPath(); ctx.moveTo(cx - R, y - 8); ctx.quadraticCurveTo(cx, y + (fix > 0.5 ? 8 : -2), cx + R, y - 8); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = fix > 0.5 ? "#4CE876" : A.hex; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(cx, cy - 6, R, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "700 11px 'SF Mono', Menlo, monospace"; ctx.textAlign = "center";
      ctx.fillStyle = fix > 0.5 ? "#4CE876" : A.lite;
      ctx.fillText(cut(fix > 0.5 ? (spec?.after_metric || "RESULT ✓") : (spec?.before_metric || "BEFORE"), 18), cx, H - 14);
      return;
    }

    if (kind === "bevel_box") {
      // Sleek isometric wireframe rounded box
      ctx.strokeStyle = "rgba(255,255,255,0.06)"; ctx.lineWidth = 1;
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath(); ctx.moveTo(cx + i * 48 - 90, H - 16); ctx.lineTo(cx + i * 24, 70); ctx.stroke();
      }
      ctx.strokeStyle = A.rgba(0.42); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(28, cy + 52); ctx.lineTo(W - 28, cy + 52); ctx.stroke();
      const bw = 240, bh = 124, x0 = cx - bw / 2 + Math.sin(t * 1.2) * 3, y0 = cy - bh / 2 - 4;
      const rx = lerp(52, 24, fix), ry = lerp(10, 24, fix);
      const col = fix > 0.5 ? "#4CE876" : A.hex;
      const tr = (x, y, w, h, a, b) => {
        ctx.beginPath();
        ctx.moveTo(x + a, y); ctx.lineTo(x + w - a, y);
        ctx.ellipse(x + w - a, y + b, a, b, 0, -Math.PI / 2, 0);
        ctx.lineTo(x + w, y + h - b);
        ctx.ellipse(x + w - a, y + h - b, a, b, 0, 0, Math.PI / 2);
        ctx.lineTo(x + a, y + h);
        ctx.ellipse(x + a, y + h - b, a, b, 0, Math.PI / 2, Math.PI);
        ctx.lineTo(x, y + b);
        ctx.ellipse(x + a, y + b, a, b, 0, Math.PI, Math.PI * 1.5);
        ctx.closePath();
      };
      tr(x0 + 32, y0 - 24, bw, bh, rx, ry);
      ctx.strokeStyle = "rgba(255,255,255,0.20)"; ctx.lineWidth = 1.3; ctx.stroke();
      tr(x0, y0, bw, bh, rx, ry);
      ctx.fillStyle = "rgba(255,255,255,0.06)"; ctx.fill();
      ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.strokeStyle = col; ctx.lineWidth = 2.8; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.font = "700 11.5px 'SF Mono', Menlo, monospace"; ctx.fillStyle = "#FFFFFF"; ctx.textAlign = "left";
      ctx.fillText(`X:${Math.round(rx)}  Z:${Math.round(ry)}`, x0 + 18, y0 + bh - 16);
      return;
    }

    // Default generic before/after quality meter bar (works truthfully for ANY trick!)
    const pad = 18;
    const bw = W - pad * 2;
    const pct = lerp(Number(spec?.before_pct ?? 38), Number(spec?.after_pct ?? 92), fix) / 100;
    const col = fix > 0.5 ? "#4CE876" : A.hex;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.beginPath(); ctx.roundRect(pad, 26, bw, H - 56, 14); ctx.fill();
    ctx.strokeStyle = fix > 0.5 ? "rgba(76,232,118,0.45)" : A.rgba(0.45);
    ctx.lineWidth = 1.5; ctx.stroke();

    // Label + big metric
    ctx.textAlign = "center";
    ctx.font = "700 10.5px 'SF Mono', Menlo, monospace";
    ctx.fillStyle = "rgba(255,255,255,0.52)";
    ctx.fillText(fix > 0.5 ? "AFTER" : "BEFORE", cx, 56);

    ctx.font = "800 16px 'SF Mono', Menlo, monospace";
    ctx.fillStyle = col;
    ctx.fillText(
      cut(fix > 0.5 ? (spec?.after_metric || "OPTIMIZED ✓") : (spec?.before_metric || "MANUAL"), 15),
      cx, cy + 4
    );

    // Animated meter bar
    const mx = pad + 14, mw = bw - 28, my = H - 68, mh = 12;
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath(); ctx.roundRect(mx, my, mw, mh, 6); ctx.fill();
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.roundRect(mx, my, Math.max(10, mw * pct), mh, 6); ctx.fill();
    ctx.shadowBlur = 0;

    ctx.font = "700 12px 'SF Mono', Menlo, monospace";
    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.fillText(`${Math.round(pct * 100)}%`, cx, H - 40);
  }

  function mount(container, spec) {
    ensureStyles();
    const type = normType(spec?.type);
    const app = esc(cut(spec?.app || "CGI TOOL", 24));
    const path = esc(cut(spec?.path || "Settings → Option", 42));
    const beforeLbl = esc(cut(spec?.before_label || "قبل از تغییر", 22));
    const afterLbl = esc(cut(spec?.after_label || "اعمال شد", 22));
    const hint = esc(cut(spec?.hint_fa || "", 46));
    const mode = String(spec?.mode || "change"); // "change" | "default" | "bad"

    let inner = "";
    let dockHTML = "";

    if (type === "node_graph") {
      const n1 = esc(cut(spec?.node1 || "Input", 22));
      const n1sub = esc(cut(spec?.node1_sub || "source", 24));
      const n2 = esc(cut(spec?.node2 || "Target Node", 30));
      const param = esc(cut(spec?.param_label || "mode", 20));
      const fromOpt = esc(cut(spec?.from_option || "manual", 18));
      const toOpt = esc(cut(spec?.to_option || "auto", 18));
      const altOpt = esc(cut(spec?.alt_option || "default", 18));
      const n3 = esc(cut(spec?.node3 || "Output", 20));
      const n3sub = esc(cut(spec?.node3_sub || "Result", 22));
      const optList = Array.isArray(spec?.options) && spec.options.length >= 2
        ? spec.options.slice(0, 4).map((x) => String(x))
        : [String(spec?.from_option || "manual"), String(spec?.to_option || "auto"), String(spec?.alt_option || "bilinear")].filter((v, i, a) => v && a.indexOf(v) === i);
      const tgtOpt = String(spec?.to_option || optList[Math.min(1, optList.length - 1)]);
      if (!optList.includes(tgtOpt)) optList.splice(1, 0, tgtOpt);

      inner = `
        <svg width="880" height="274" style="position:absolute;inset:0;width:880px;height:274px;pointer-events:none;z-index:2;">
          <path data-role="c1" d="M 184 134 C 210 134, 206 134, 228 134" fill="none" stroke="${getAcc().hex}" stroke-width="3.5" stroke-linecap="round"/>
          <path data-role="c2" d="M 484 134 C 508 134, 504 134, 526 134" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="3.5" stroke-linecap="round"/>
          <circle data-role="sig1" cx="206" cy="134" r="5" fill="#FFFFFF" opacity="0.95"/>
          <circle data-role="sig2" cx="505" cy="134" r="5" fill="#FFFFFF" opacity="0.95"/>
        </svg>
        <div class="e3-node" style="left:20px;top:72px;width:164px;z-index:4;">
          <div class="e3-nhead src">${n1}</div>
          <div class="e3-nbody"><div>● ${n1sub}</div><div style="opacity:.48">ready</div></div>
        </div>
        <div class="e3-node active" style="left:228px;top:40px;width:256px;z-index:5;">
          <div class="e3-nhead">${n2}</div>
          <div class="e3-nbody">
            <div class="e3-nrow"><span style="opacity:.62">${param}</span><span class="e3-defbadge" data-role="defb" style="opacity:0">NEW DEFAULT</span></div>
            <div class="e3-dd" data-role="dd"><span data-role="ddval">${fromOpt}</span><span>▾</span></div>
            <div style="font-size:10px;opacity:.48">${esc(cut(spec?.node2_sub || spec?.app || "", 28))}</div>
          </div>
        </div>
        <div class="e3-node" style="left:526px;top:72px;width:154px;z-index:4;">
          <div class="e3-nhead out">${n3}</div>
          <div class="e3-nbody"><div>● ${n3sub}</div><div data-role="outval" style="color:rgba(255,255,255,0.55)">${fromOpt}</div></div>
        </div>
        <canvas data-role="preview" width="174" height="242" style="position:absolute;right:14px;top:16px;width:174px;height:242px;z-index:5;"></canvas>
        <div class="e3-ddmenu" data-role="ddmenu" style="left:242px;top:126px;width:228px;">
          ${optList.map((o) => `<div class="e3-mitem" data-opt="${esc(o)}" ${o === tgtOpt ? 'data-role="ddtarget"' : ''}><span>${esc(cut(o, 22))}</span>${o === tgtOpt ? '<span>✓</span>' : ''}</div>`).join("")}
        </div>`;
      dockHTML = `<div class="e3-stepbar"><span class="e3-sdot" data-role="sd-1">۱. باز کردن نود</span><span class="e3-sdot" data-role="sd-2">۲. انتخاب ${esc(cut(tgtOpt, 14))}</span><span class="e3-sdot" data-role="sd-3">۳. نتیجه ✓</span></div>`;
    } else if (type === "menu_shortcut") {
      const menuTitle = esc(cut(spec?.menu_title || "ACTION", 18));
      const menuItems = Array.isArray(spec?.menu_items) && spec.menu_items.length
        ? spec.menu_items.slice(0, 5) : ["Option A", "Option B", "Target", "Reset"];
      const targetItem = String(spec?.target_item || menuItems[Math.min(2, menuItems.length - 1)]);
      const rows = Array.isArray(spec?.rows) && spec.rows.length
        ? spec.rows.slice(0, 3)
        : [{ k: "X", from: 2.0, to: 1.0 }, { k: "Y", from: 1.0, to: 1.0 }, { k: "Z", from: 0.7, to: 1.0 }];
      const pKind = String(spec?.preview_kind || "bevel_box");
      const keys = Array.isArray(spec?.keys) && spec.keys.length ? spec.keys.slice(0, 3) : ["Ctrl", "A"];
      inner = `
        <canvas data-role="vp" width="618" height="274" style="position:absolute;left:0;top:0;width:618px;height:274px;"></canvas>
        <div class="e3-side">
          <div class="e3-shead"><span>${esc(cut(spec?.inspector_title || "Inspector", 18))}</span><b>${esc(cut(spec?.panel_key || "N", 4))}</b></div>
          ${rows.map((r, i) => `
            <div class="e3-ax" data-role="ax-${i}"><span>${esc(cut(r.k, 10))}</span><span data-role="axv-${i}">${typeof r.from === "number" ? r.from.toFixed(2) : esc(cut(r.from, 10))}</span></div>
          `).join("")}
          <div class="e3-note"><b>${esc(cut(spec?.mod_title || spec?.app || "", 22))}</b><span data-role="mnote">${esc(cut(spec?.before_note || beforeLbl, 24))}</span></div>
        </div>
        <div class="e3-menu" data-role="menu">
          <div class="e3-mtitle">${menuTitle}</div>
          ${menuItems.map((m) => `<div class="e3-mitem" data-item="${esc(m)}"><span>${esc(cut(m, 20))}</span>${m === targetItem ? '<span>⏎</span>' : ''}</div>`).join("")}
        </div>`;
      dockHTML = `${keys.map((k, i) => `${i > 0 ? '<span style="opacity:.45;font-weight:800;font-size:18px;">+</span>' : ''}<div class="e3-key" data-role="key-${i}">${esc(k)}</div>`).join("")}${hint ? `<span class="e3-hint">${hint}</span>` : ""}`;
    } else if (type === "toggle_inspector") {
      const optTitle = esc(cut(spec?.option_title || spec?.exact_feature || "Setting Option", 30));
      const optSub = esc(cut(spec?.option_sub || spec?.path || "Enable inside preferences", 42));
      const beforeBadge = esc(cut(spec?.before_state || "OFF", 14));
      const afterBadge = esc(cut(spec?.after_state || "ON", 14));
      inner = `
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 32px;gap:24px;">
          <div style="flex:1;display:flex;flex-direction:column;gap:14px;">
            <div style="font-family:'SF Mono',Menlo,monospace;font-size:11.5px;color:rgba(255,255,255,0.50);letter-spacing:0.8px;">${path}</div>
            <div style="padding:20px 22px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,0.08) 0%,rgba(255,255,255,0.025) 100%);border:1px solid rgba(255,255,255,0.16);box-shadow:inset 0 1px 0 rgba(255,255,255,0.22),0 18px 40px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:space-between;gap:16px;">
              <div style="min-width:0;">
                <div style="font-size:21px;font-weight:800;line-height:1.3;">${optTitle}</div>
                <div style="font-size:12.5px;color:rgba(255,255,255,0.60);margin-top:5px;">${optSub}</div>
                <div data-role="tv-state" style="margin-top:9px;font-family:'SF Mono',Menlo,monospace;font-size:11.5px;font-weight:700;color:${getAcc().lite};">STATE: ${beforeBadge} → ${afterBadge}</div>
              </div>
              <div class="e3-sw" data-role="sw"><i data-role="swknob"></i></div>
            </div>
          </div>
          <div style="width:270px;height:192px;border-radius:18px;border:1px solid rgba(255,255,255,0.13);background:rgba(0,0,0,0.44);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;">
            <canvas data-role="preview" width="248" height="148" style="width:248px;height:148px;display:block;"></canvas>
            <div data-role="tv-sub" style="font-size:14px;font-weight:700;direction:rtl;color:rgba(255,255,255,0.88);margin-top:2px;">${beforeLbl}</div>
          </div>
        </div>`;
      dockHTML = `<div class="e3-stepbar"><span class="e3-sdot" data-role="sd-1">۱. باز کردن تنظیمات</span><span class="e3-sdot" data-role="sd-2">۲. فعال‌سازی گزینه</span><span class="e3-sdot" data-role="sd-3">۳. نتیجه نهایی</span></div>`;
    } else if (type === "slider_param") {
      const pLabel = esc(cut(spec?.param_label || "Parameter Value", 28));
      const pSub = esc(cut(spec?.param_sub || spec?.path || "Adjust slider smoothly", 40));
      const unit = esc(cut(spec?.unit || "", 8));
      const fromV = Number(spec?.from_val ?? 0.25);
      const toV = Number(spec?.to_val ?? 0.85);
      inner = `
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 32px;gap:24px;">
          <div style="flex:1;display:flex;flex-direction:column;gap:16px;">
            <div style="display:flex;justify-content:space-between;align-items:baseline;">
              <div>
                <div style="font-size:21px;font-weight:800;">${pLabel}</div>
                <div style="font-size:12.5px;color:rgba(255,255,255,0.58);margin-top:3px;">${pSub}</div>
              </div>
              <div data-role="slval" style="font-family:'SF Mono',Menlo,monospace;font-size:28px;font-weight:800;color:${getAcc().lite};">${fromV}${unit}</div>
            </div>
            <div style="padding:20px 18px;border-radius:16px;background:rgba(255,255,255,0.045);border:1px solid rgba(255,255,255,0.14);">
              <div class="e3-track" data-role="track">
                <div class="e3-fill" data-role="fill" style="width:25%;"></div>
                <div class="e3-thumb" data-role="thumb" style="left:25%;"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-family:'SF Mono',Menlo,monospace;font-size:11px;color:rgba(255,255,255,0.45);margin-top:10px;">
                <span>MIN: ${Number(spec?.min ?? 0)}${unit}</span>
                <span>TARGET: ${toV}${unit}</span>
                <span>MAX: ${Number(spec?.max ?? 1)}${unit}</span>
              </div>
            </div>
          </div>
          <div style="width:268px;height:192px;border-radius:18px;border:1px solid rgba(255,255,255,0.13);background:rgba(0,0,0,0.44);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;">
            <canvas data-role="preview" width="248" height="148" style="width:248px;height:148px;display:block;"></canvas>
            <div data-role="sl-sub" style="font-size:14px;font-weight:700;direction:rtl;color:rgba(255,255,255,0.88);">${beforeLbl}</div>
          </div>
        </div>`;
      dockHTML = `<div class="e3-stepbar"><span class="e3-sdot" data-role="sd-1">۱. انتخاب پارامتر</span><span class="e3-sdot" data-role="sd-2">۲. تنظیم روی ${toV}${unit}</span><span class="e3-sdot" data-role="sd-3">۳. نتیجه</span></div>`;
    } else if (type === "command_console") {
      const prefix = esc(cut(spec?.prompt_prefix || ">", 12));
      const outLines = Array.isArray(spec?.output_lines) && spec.output_lines.length
        ? spec.output_lines.slice(0, 3) : ["Applying configuration…", "Done ✓"];
      inner = `
        <div class="e3-term">
          <div style="font-size:11px;color:rgba(255,255,255,0.46);letter-spacing:1px;">${app} · ${path}</div>
          <div class="e3-cmd"><b>${prefix}</b><span data-role="cmdtxt"></span><span class="e3-caret" data-role="caret"></span></div>
          <div class="e3-out" data-role="outbox" style="opacity:0;">
            ${outLines.map((ln, i) => `<div class="${i === outLines.length - 1 ? 'okline' : ''}">${esc(cut(ln, 64))}</div>`).join("")}
          </div>
        </div>`;
      dockHTML = `<div class="e3-key" data-role="key-enter">Enter ⏎</div>${hint ? `<span class="e3-hint">${hint}</span>` : ""}`;
    } else {
      // Universal workflow_steps: works truthfully for ANY tutorial or release note!
      const rawSteps = Array.isArray(spec?.steps) && spec.steps.length ? spec.steps : [];
      const fallbackSteps = [
        { tag: "STEP 01", title: "باز کردن ابزار", sub: String(spec?.app || "Tool") },
        { tag: "STEP 02", title: String(spec?.exact_feature || spec?.before_label || "اعمال تغییر"), sub: String(spec?.path || "") },
        { tag: "STEP 03", title: String(spec?.after_label || "بررسی نتیجه"), sub: "آماده استفاده ✓" },
      ];
      const steps = [0, 1, 2].map((i) => rawSteps[i] || fallbackSteps[i]);
      inner = `
        <div class="e3-steps">
          ${steps.map((st, i) => `
            <div class="e3-stcard" data-role="st-${i}">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <div class="e3-stnum">${i + 1}</div>
                  <div class="e3-sttag">${esc(cut(st.tag || `STEP 0${i + 1}`, 14))}</div>
                </div>
                <div class="e3-sttitle">${esc(cut(st.title || "", 38))}</div>
                <div class="e3-stsub">${esc(cut(st.sub || "", 44))}</div>
              </div>
              <div data-role="stck-${i}" style="font-family:'SF Mono',Menlo,monospace;font-size:11px;font-weight:700;color:rgba(255,255,255,0.40);direction:ltr;text-align:left;">WAITING</div>
            </div>
          `).join("")}
        </div>`;
      dockHTML = `<div class="e3-stepbar"><span class="e3-sdot" data-role="sd-1">۱. مرحله اول</span><span class="e3-sdot" data-role="sd-2">۲. اجرا</span><span class="e3-sdot" data-role="sd-3">۳. نتیجه ✓</span></div>`;
    }

    container.innerHTML = `
      <div class="e3-root">
        <div class="e3-halo"></div>
        <div class="e3-top">
          <div class="e3-crumb"><i></i><span>${app}</span><span>·</span><b>${path}</b></div>
          <div class="e3-pill" data-role="pill"></div>
        </div>
        <div class="e3-win">
          <div class="e3-dots"><span></span><span></span><span></span></div>
          <div class="e3-cam" data-role="cam">${inner}</div>
          <div class="e3-glint" data-role="glint"></div>
        </div>
        <div class="e3-dock">${dockHTML}</div>
        ${cursorHTML()}
      </div>`;
    container.__eduSpec = { type, beforeLbl, afterLbl, mode, spec: spec || {} };
  }

  function centerRel(root, el) {
    if (!root || !el) return null;
    const rr = root.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    if (!rr.width || !er.width) return null;
    const sx = root.offsetWidth / rr.width;
    const sy = root.offsetHeight / rr.height;
    return { x: (er.left - rr.left + er.width * 0.56) * sx, y: (er.top - rr.top + er.height * 0.52) * sy };
  }

  function animCursor(root, x0, y0, x1, y1, p, clickAt, fadeAt) {
    const cur = root.querySelector(".e3-cur");
    const glow = root.querySelector(".e3-cur-glow");
    const rip = root.querySelector(".e3-rip");
    if (!cur || !rip) return;
    if (p < 0.20 || p > fadeAt + 0.14) {
      cur.style.opacity = "0"; if (glow) glow.style.opacity = "0"; rip.style.opacity = "0"; return;
    }
    const mp = easeInOutCubic((p - 0.20) / Math.max(0.08, clickAt - 0.24));
    const cx = lerp(x0, x1, mp), cy = lerp(y0, y1, mp);
    const fade = p > fadeAt ? 1 - clamp((p - fadeAt) / 0.14) : Math.min(1, (p - 0.20) / 0.08);
    const dip = (p >= clickAt && p <= clickAt + 0.05) ? 0.84 : 1;
    cur.style.opacity = fade.toFixed(3);
    cur.style.transform = `translate(${cx}px, ${cy}px) scale(${dip})`;
    if (glow) {
      glow.style.opacity = (fade * 0.85).toFixed(3);
      glow.style.left = `${cx + 8}px`; glow.style.top = `${cy + 8}px`;
    }
    if (p >= clickAt && p <= clickAt + 0.16) {
      const rp = (p - clickAt) / 0.16;
      rip.style.left = `${x1 + 3}px`; rip.style.top = `${y1 + 3}px`;
      rip.style.opacity = (1 - rp).toFixed(3);
      rip.style.transform = `translate(-50%, -50%) scale(${lerp(0.25, 1.75, easeOutQuint(rp))})`;
    } else {
      rip.style.opacity = "0";
    }
  }

  function setStepDots(root, p) {
    const s1 = root.querySelector('[data-role="sd-1"]');
    const s2 = root.querySelector('[data-role="sd-2"]');
    const s3 = root.querySelector('[data-role="sd-3"]');
    if (!s1) return;
    s1.className = "e3-sdot " + (p >= 0.30 ? "done" : "on");
    s2.className = "e3-sdot " + (p >= 0.66 ? "done" : (p >= 0.28 ? "on" : ""));
    s3.className = "e3-sdot " + (p >= 0.66 ? "on" : "");
  }

  function renderAt(container, phase, animT) {
    const meta = container.__eduSpec;
    if (!meta) return;
    const root = container.querySelector(".e3-root");
    if (!root) return;
    const p = clamp(phase);
    const spec = meta.spec;
    const pill = root.querySelector('[data-role="pill"]');
    const cam = root.querySelector('[data-role="cam"]');
    const glint = root.querySelector('[data-role="glint"]');
    const A = getAcc();

    if (glint) glint.style.left = `${lerp(-200, 1080, (p * 1.15) % 1.0)}px`;
    if (cam) {
      const zoom = p > 0.26 && p < 0.70 ? 1 + 0.022 * Math.sin(clamp((p - 0.26) / 0.44) * Math.PI) : 1.0;
      cam.style.transform = `scale(${zoom.toFixed(4)})`;
    }
    setStepDots(root, p);

    if (meta.type === "node_graph") {
      const done = p >= 0.60;
      const fixE = easeInOutCubic((p - 0.56) / 0.16);
      setPill(pill, done ? "ok" : (meta.mode === "bad" ? "bad" : "info"), meta.beforeLbl, meta.afterLbl);
      const dd = root.querySelector('[data-role="dd"]');
      const ddval = root.querySelector('[data-role="ddval"]');
      const ddmenu = root.querySelector('[data-role="ddmenu"]');
      const ddtgt = root.querySelector('[data-role="ddtarget"]');
      const defb = root.querySelector('[data-role="defb"]');
      const outval = root.querySelector('[data-role="outval"]');
      const fromOpt = String(spec.from_option || "manual");
      const toOpt = String(spec.to_option || "auto");
      if (dd) dd.className = "e3-dd" + (done ? " ok" : "");
      if (ddval) ddval.textContent = done ? cut(toOpt, 18) : cut(fromOpt, 18);
      if (outval) { outval.textContent = done ? cut(toOpt, 16) : cut(fromOpt, 16); outval.style.color = done ? "#4CE876" : "rgba(255,255,255,0.55)"; }
      if (defb) defb.style.opacity = done ? "1" : "0";
      const open = p >= 0.20 && p <= 0.62;
      if (ddmenu) {
        const op = open ? (p < 0.26 ? (p - 0.20) / 0.06 : p > 0.56 ? (0.62 - p) / 0.06 : 1) : 0;
        ddmenu.style.opacity = clamp(op).toFixed(2);
        ddmenu.style.transform = `scale(${lerp(0.92, 1.0, easeOutBack(clamp((p - 0.20) / 0.10))).toFixed(3)})`;
      }
      if (ddtgt) ddtgt.classList.toggle("on", p >= 0.44 && p <= 0.62);
      const c1 = root.querySelector('[data-role="c1"]');
      const c2 = root.querySelector('[data-role="c2"]');
      if (c1) c1.setAttribute("stroke", done ? "#3CE067" : A.hex);
      if (c2) c2.setAttribute("stroke", done ? "#3CE067" : "rgba(255,255,255,0.45)");
      const tt = (animT || p * 8) * 1.1;
      const s1 = root.querySelector('[data-role="sig1"]');
      const s2 = root.querySelector('[data-role="sig2"]');
      if (s1) { s1.setAttribute("cx", String(lerp(192, 240, tt % 1))); s1.setAttribute("fill", done ? "#4CE876" : A.lite); }
      if (s2) { s2.setAttribute("cx", String(lerp(476, 524, (tt + 0.5) % 1))); s2.setAttribute("fill", done ? "#4CE876" : "#FFFFFF"); }
      const pv = root.querySelector('[data-role="preview"]');
      if (pv) drawPreview(pv, spec.preview_kind || "pixel_grid", fixE, animT || p * 6, spec);
      const pos = centerRel(root, ddtgt) || { x: 360, y: 205 };
      animCursor(root, 640, 290, pos.x, pos.y, p, 0.55, 0.68);
      return;
    }

    if (meta.type === "menu_shortcut") {
      const done = p >= 0.62;
      const fixE = easeInOutCubic((p - 0.58) / 0.16);
      setPill(pill, done ? "ok" : "bad", meta.beforeLbl, meta.afterLbl);
      const vp = root.querySelector('[data-role="vp"]');
      if (vp) drawPreview(vp, spec.preview_kind || "bevel_box", fixE, animT || p * 6, spec);
      const rows = Array.isArray(spec.rows) && spec.rows.length
        ? spec.rows.slice(0, 3) : [{ k: "X", from: 2.0, to: 1.0 }, { k: "Y", from: 1.0, to: 1.0 }, { k: "Z", from: 0.7, to: 1.0 }];
      rows.forEach((r, i) => {
        const ax = root.querySelector(`[data-role="ax-${i}"]`);
        const axv = root.querySelector(`[data-role="axv-${i}"]`);
        if (axv) {
          if (typeof r.from === "number" && typeof r.to === "number") axv.textContent = lerp(r.from, r.to, fixE).toFixed(2);
          else axv.textContent = cut(done ? r.to : r.from, 10);
        }
        if (ax) {
          const diff = String(r.from) !== String(r.to);
          ax.className = "e3-ax" + (done ? " good" : (diff ? " bad" : ""));
        }
      });
      const mnote = root.querySelector('[data-role="mnote"]');
      if (mnote) {
        mnote.textContent = cut(done ? (spec.after_note || meta.afterLbl) : (spec.before_note || meta.beforeLbl), 24);
        mnote.style.color = done ? "#4CE876" : A.lite;
      }
      const keys = Array.isArray(spec.keys) && spec.keys.length ? spec.keys.slice(0, 3) : ["Ctrl", "A"];
      keys.forEach((_, i) => {
        const kel = root.querySelector(`[data-role="key-${i}"]`);
        if (kel) kel.classList.toggle("on", p >= 0.14 + i * 0.05 && p <= 0.42);
      });
      const menu = root.querySelector('[data-role="menu"]');
      const targetItem = String(spec.target_item || "");
      let tEl = null;
      if (menu) {
        const op = (p >= 0.26 && p <= 0.64) ? (p < 0.32 ? (p - 0.26) / 0.06 : p > 0.58 ? (0.64 - p) / 0.06 : 1) : 0;
        menu.style.opacity = clamp(op).toFixed(3);
        menu.style.transform = `scale(${lerp(0.88, 1.0, easeOutBack(clamp((p - 0.26) / 0.10))).toFixed(3)})`;
        menu.querySelectorAll(".e3-mitem").forEach((el) => {
          const isT = el.dataset.item === targetItem;
          if (isT) tEl = el;
          el.classList.toggle("on", isT && p >= 0.44 && p <= 0.63);
        });
      }
      const pos = centerRel(root, tEl) || { x: 300, y: 176 };
      animCursor(root, 560, 290, pos.x, pos.y, p, 0.56, 0.68);
      return;
    }

    if (meta.type === "toggle_inspector") {
      const on = p >= 0.52;
      const tE = easeInOutCubic((p - 0.48) / 0.14);
      setPill(pill, on ? "ok" : "info", meta.beforeLbl, meta.afterLbl);
      const sw = root.querySelector('[data-role="sw"]');
      const knob = root.querySelector('[data-role="swknob"]');
      if (sw) sw.classList.toggle("on", on);
      if (knob) knob.style.transform = `translateX(${lerp(0, 28, tE)}px)`;
      const stTxt = root.querySelector('[data-role="tv-state"]');
      if (stTxt) {
        stTxt.textContent = on ? `STATE: ${spec.after_state || "ON"} ✓` : `STATE: ${spec.before_state || "OFF"}`;
        stTxt.style.color = on ? "#4CE876" : A.lite;
      }
      const sub = root.querySelector('[data-role="tv-sub"]');
      if (sub) sub.textContent = on ? meta.afterLbl : meta.beforeLbl;
      const pv = root.querySelector('[data-role="preview"]');
      if (pv) drawPreview(pv, spec.preview_kind || "generic_compare", tE, animT || p * 6, spec);
      const pos = centerRel(root, sw) || { x: 460, y: 180 };
      animCursor(root, 640, 290, pos.x, pos.y, p, 0.50, 0.65);
      return;
    }

    if (meta.type === "slider_param") {
      const mv = easeInOutCubic((p - 0.24) / 0.36);
      const done = p >= 0.62;
      setPill(pill, done ? "ok" : "info", meta.beforeLbl, meta.afterLbl);
      const minV = Number(spec.min ?? 0), maxV = Number(spec.max ?? 1);
      const fromV = Number(spec.from_val ?? minV), toV = Number(spec.to_val ?? maxV);
      const curV = lerp(fromV, toV, mv);
      const pct = clamp((curV - minV) / Math.max(1e-6, maxV - minV)) * 100;
      const fill = root.querySelector('[data-role="fill"]');
      const thumb = root.querySelector('[data-role="thumb"]');
      const valEl = root.querySelector('[data-role="slval"]');
      const sub = root.querySelector('[data-role="sl-sub"]');
      if (fill) fill.style.width = `${pct.toFixed(1)}%`;
      if (thumb) thumb.style.left = `${pct.toFixed(1)}%`;
      if (valEl) valEl.textContent = `${Math.abs(maxV - minV) >= 10 ? Math.round(curV) : curV.toFixed(2)}${spec.unit || ""}`;
      if (sub) sub.textContent = done ? meta.afterLbl : meta.beforeLbl;
      const pv = root.querySelector('[data-role="preview"]');
      if (pv) drawPreview(pv, spec.preview_kind || "generic_compare", mv, animT || p * 6, spec);
      const pos = centerRel(root, thumb) || { x: 350, y: 195 };
      animCursor(root, 180, 275, pos.x, pos.y, p, 0.60, 0.72);
      return;
    }

    if (meta.type === "command_console") {
      const cmd = String(spec.command || "run --apply");
      const typeP = clamp((p - 0.08) / 0.42);
      const ch = Math.floor(typeP * cmd.length);
      const done = p >= 0.62;
      setPill(pill, done ? "ok" : "info", meta.beforeLbl, meta.afterLbl);
      const ct = root.querySelector('[data-role="cmdtxt"]');
      const car = root.querySelector('[data-role="caret"]');
      const ob = root.querySelector('[data-role="outbox"]');
      const ke = root.querySelector('[data-role="key-enter"]');
      if (ct) ct.textContent = cmd.slice(0, ch);
      if (car) car.style.opacity = done ? "0.2" : (Math.sin((animT || p * 8) * 10) > -0.2 ? "1" : "0");
      if (ke) ke.classList.toggle("on", p >= 0.52 && p <= 0.64);
      if (ob) ob.style.opacity = done ? easeOutQuint((p - 0.62) / 0.14).toFixed(2) : "0";
      return;
    }

    // workflow_steps
    const doneAll = p >= 0.78;
    setPill(pill, doneAll ? "ok" : "info", meta.beforeLbl, meta.afterLbl);
    const activeIdx = p < 0.30 ? 0 : (p < 0.58 ? 1 : 2);
    for (let i = 0; i < 3; i++) {
      const card = root.querySelector(`[data-role="st-${i}"]`);
      const ck = root.querySelector(`[data-role="stck-${i}"]`);
      const isDone = doneAll || i < activeIdx;
      const isOn = !isDone && i === activeIdx;
      if (card) card.className = "e3-stcard" + (isDone ? " done" : (isOn ? " on" : ""));
      if (ck) {
        ck.textContent = isDone ? "DONE ✓" : (isOn ? "ACTIVE ●" : "NEXT");
        ck.style.color = isDone ? "#4CE876" : (isOn ? A.lite : "rgba(255,255,255,0.40)");
      }
    }
  }

  window.EduUI = { mount, renderAt };
})();
