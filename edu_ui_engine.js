/* CGIMANI Edu UI Engine v2 — Studio Glass Motion Graphics (880x400 hero stage)
 * Designed for 1-Trick = 1-Reel format:
 *   - Layered frosted glass cards with specular 1px top highlight & ambient depth glow
 *   - Smooth spring overshoot & cubic-bezier easing
 *   - Micro-camera zoom onto active UI control during click moment
 *   - Animated signal pulses along Bezier node cables
 *   - Tactile extruded keycaps + subtle cursor halo & shockwave click ring
 *   - Strict per-canvas sizing (zero global CSS stretch!) + exact DOM getBoundingClientRect() cursor targeting
 *
 * Widgets: shortcut_menu | node_dropdown | toggle_switch | slider_value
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
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const STYLE_ID = "edu-ui-v2-styles";
  function _accCss(cssText) {
    const acc = String(window.__EDU_ACCENT || "").trim();
    if (!/^#[0-9a-f]{6}$/i.test(acc) || acc.toUpperCase() === "#FF3B30") return cssText;
    const h = acc.replace("#", "");
    const r = parseInt(h.slice(0,2),16), g = parseInt(h.slice(2,4),16), b = parseInt(h.slice(4,6),16);
    const lite = `rgb(${Math.min(255,r+48)},${Math.min(255,g+48)},${Math.min(255,b+48)})`;
    return cssText
      .replaceAll("#FF3B30", acc)
      .replaceAll("#FF4D42", lite)
      .replaceAll("#FF594F", lite)
      .replaceAll("#FF7870", lite)
      .replaceAll("255,59,48", `${r},${g},${b}`)
      .replaceAll("255,69,58", `${r},${g},${b}`)
      .replaceAll("255,150,145", `${Math.min(255,r+70)},${Math.min(255,g+70)},${Math.min(255,b+70)}`)
      .replaceAll("255,140,130", `${Math.min(255,r+70)},${Math.min(255,g+70)},${Math.min(255,b+70)}`)
      .replaceAll("#6F0F0A", `rgb(${Math.floor(r*0.42)},${Math.floor(g*0.42)},${Math.floor(b*0.42)})`);
  }

  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = _accCss(`
      .e2-root {
        position: relative; width: 880px; height: 396px;
        font-family: "Vazirmatn", "Estedad", sans-serif; color: #FFFFFF;
        direction: ltr; overflow: visible; user-select: none;
      }
      /* Ambient back halo breathing behind the glass stage */
      .e2-halo {
        position: absolute; inset: 14px 40px 28px; border-radius: 999px;
        background: radial-gradient(ellipse 68% 60% at 50% 50%, rgba(255,59,48,0.22) 0%, rgba(255,59,48,0) 75%);
        filter: blur(26px); pointer-events: none; z-index: 0;
      }
      .e2-top {
        position: absolute; top: 0; left: 0; right: 0; height: 36px;
        display: flex; align-items: center; justify-content: space-between; z-index: 6;
      }
      .e2-crumb {
        display: inline-flex; align-items: center; gap: 9px;
        font-family: "SF Mono", Menlo, monospace; font-size: 12.5px; font-weight: 700;
        color: rgba(255,255,255,0.74); letter-spacing: 0.45px;
        background: linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 100%);
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 8px 22px rgba(0,0,0,0.45);
        padding: 6px 14px; border-radius: 999px;
      }
      .e2-crumb i {
        width: 7px; height: 7px; border-radius: 50%; background: #FF3B30;
        box-shadow: 0 0 10px #FF3B30, 0 0 18px rgba(255,59,48,0.6); display: inline-block;
      }
      .e2-crumb b { color: #FF594F; font-weight: 700; }
      .e2-pill {
        font-size: 13.5px; font-weight: 700; padding: 6px 14px; border-radius: 999px;
        direction: rtl; display: inline-flex; align-items: center; gap: 7px;
        border: 1px solid rgba(255,75,64,0.46);
        background: linear-gradient(180deg, rgba(255,75,64,0.22) 0%, rgba(255,75,64,0.09) 100%);
        box-shadow: inset 0 1px 0 rgba(255,155,148,0.30), 0 6px 18px rgba(255,75,64,0.18);
        color: #FF8279;
      }
      .e2-pill.ok {
        border-color: rgba(48,209,88,0.48);
        background: linear-gradient(180deg, rgba(48,209,88,0.22) 0%, rgba(48,209,88,0.09) 100%);
        box-shadow: inset 0 1px 0 rgba(130,245,160,0.35), 0 6px 18px rgba(48,209,88,0.20);
        color: #4CE876;
      }
      /* Studio glass stage with crisp specular rim + inner sheen sweep */
      .e2-win {
        position: absolute; top: 46px; left: 0; right: 0; height: 280px; z-index: 2;
        border-radius: 26px; overflow: hidden;
        background:
          radial-gradient(ellipse 90% 80% at 22% 0%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 58%),
          linear-gradient(168deg, rgba(24,24,32,0.92) 0%, rgba(11,11,15,0.96) 55%, rgba(7,7,10,0.99) 100%);
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow:
          0 32px 84px rgba(0,0,0,0.85),
          inset 0 1px 0 rgba(255,255,255,0.26),
          inset 0 -1px 0 rgba(255,255,255,0.05);
      }
      /* Camera micro-zoom inner layer */
      .e2-cam {
        position: absolute; inset: 0; width: 880px; height: 280px;
        transform-origin: center center;
      }
      .e2-win canvas { display: block; width: auto !important; height: auto !important; }
      /* Subtle traveling diagonal glass glint */
      .e2-glint {
        position: absolute; top: -40px; bottom: -40px; width: 140px;
        background: linear-gradient(105deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.06) 50%, rgba(255,255,255,0) 100%);
        transform: skewX(-18deg); pointer-events: none; z-index: 12;
      }
      /* Subtle top window traffic chrome dots (authentic app feel, ultra-muted) */
      .e2-dots {
        position: absolute; top: 14px; left: 18px; display: flex; gap: 6px; z-index: 8; opacity: 0.45;
      }
      .e2-dots span { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.34); }
      .e2-dots span:first-child { background: rgba(255,69,58,0.8); }

      /* Sidebar Inspector (sleek Apple/Linear glass) */
      .e2-side {
        position: absolute; right: 0; top: 0; width: 256px; height: 280px;
        border-left: 1px solid rgba(255,255,255,0.09);
        background: linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(12,12,17,0.72) 100%);
        padding: 18px 24px 16px 18px; display: flex; flex-direction: column; gap: 10px;
      }
      .e2-shead {
        display: flex; justify-content: space-between; align-items: center;
        font-family: "SF Mono", Menlo, monospace; font-size: 11px; font-weight: 700;
        color: rgba(255,255,255,0.52); letter-spacing: 1.2px; text-transform: uppercase;
        border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 8px;
      }
      .e2-shead b {
        font-size: 10px; padding: 2px 6px; border-radius: 5px;
        background: rgba(255,255,255,0.08); color: rgba(255,255,255,0.75);
      }
      .e2-ax {
        display: flex; align-items: center; justify-content: space-between;
        height: 39px; padding: 0 13px; border-radius: 12px;
        background: rgba(255,255,255,0.045); border: 1px solid rgba(255,255,255,0.09);
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.08);
        font-family: "SF Mono", Menlo, monospace; font-size: 16px; font-weight: 700;
      }
      .e2-ax span:first-child { font-size: 12px; color: rgba(255,255,255,0.55); letter-spacing: 0.6px; }
      .e2-ax.bad {
        border-color: rgba(255,59,48,0.52);
        background: linear-gradient(90deg, rgba(255,59,48,0.16) 0%, rgba(255,59,48,0.06) 100%);
        color: #FF645B;
        box-shadow: inset 0 1px 0 rgba(255,140,130,0.22), 0 0 18px rgba(255,59,48,0.12);
      }
      .e2-ax.good {
        border-color: rgba(48,209,88,0.50);
        background: linear-gradient(90deg, rgba(48,209,88,0.16) 0%, rgba(48,209,88,0.06) 100%);
        color: #4CE876;
        box-shadow: inset 0 1px 0 rgba(130,245,160,0.22), 0 0 18px rgba(48,209,88,0.12);
      }
      .e2-note {
        margin-top: auto; border-radius: 13px; padding: 11px 13px;
        background: linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%);
        border: 1px solid rgba(255,255,255,0.10);
        box-shadow: inset 0 1px 0 rgba(255,255,255,0.12);
        font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; color: rgba(255,255,255,0.65);
      }
      .e2-note b { display: block; color: #FFFFFF; font-size: 13px; margin-bottom: 3px; }

      /* Popup glass menu */
      .e2-menu {
        position: absolute; left: 204px; top: 34px; width: 214px; border-radius: 16px; padding: 8px 7px;
        background: linear-gradient(180deg, rgba(30,30,40,0.97) 0%, rgba(18,18,24,0.98) 100%);
        border: 1px solid rgba(255,255,255,0.22);
        box-shadow: 0 28px 64px rgba(0,0,0,0.90), inset 0 1px 0 rgba(255,255,255,0.26);
        z-index: 20; opacity: 0; transform-origin: top center;
      }
      .e2-mtitle {
        padding: 4px 11px 7px; font-family: "SF Mono", Menlo, monospace; font-size: 10px;
        font-weight: 700; letter-spacing: 1.6px; color: rgba(255,255,255,0.42);
        border-bottom: 1px solid rgba(255,255,255,0.09); margin-bottom: 5px;
      }
      .e2-mitem {
        padding: 8px 11px; border-radius: 9px; font-family: "SF Mono", Menlo, monospace;
        font-size: 13.5px; font-weight: 600; color: rgba(255,255,255,0.82);
        display: flex; justify-content: space-between; align-items: center;
      }
      .e2-mitem.on {
        background: linear-gradient(90deg, #FF4B40 0%, #DF261C 100%); color: #FFFFFF;
        box-shadow: 0 6px 20px rgba(255,59,48,0.52), inset 0 1px 0 rgba(255,255,255,0.32);
      }

      /* Dock with tactile 3D extruded mechanical keycaps */
      .e2-dock {
        position: absolute; bottom: 0; left: 0; right: 0; height: 56px; z-index: 10;
        display: flex; align-items: center; justify-content: center; gap: 13px;
      }
      .e2-key {
        min-width: 82px; height: 48px; padding: 0 20px; border-radius: 14px;
        display: inline-flex; align-items: center; justify-content: center;
        font-family: "SF Mono", Menlo, monospace; font-size: 19px; font-weight: 800; color: #FFFFFF;
        background: linear-gradient(180deg, #2C2C38 0%, #16161D 100%);
        border: 1px solid rgba(255,255,255,0.24);
        box-shadow: 0 7px 0 #09090D, 0 16px 32px rgba(0,0,0,0.72), inset 0 1.5px 0 rgba(255,255,255,0.30);
      }
      .e2-key.on {
        background: linear-gradient(180deg, #FF554A 0%, #D9261C 100%);
        border-color: #FFA29C; transform: translateY(5px);
        box-shadow: 0 2px 0 #6F0F0A, 0 0 32px rgba(255,59,48,0.72), inset 0 1.5px 0 rgba(255,255,255,0.45);
      }
      .e2-hint { font-size: 16.5px; font-weight: 700; color: rgba(255,255,255,0.82); direction: rtl; margin-left: 10px; }

      /* Node Editor glass cards */
      .e2-node {
        position: absolute; width: 198px; border-radius: 16px; overflow: hidden;
        background: linear-gradient(180deg, rgba(28,28,38,0.95) 0%, rgba(16,16,22,0.96) 100%);
        border: 1px solid rgba(255,255,255,0.16);
        box-shadow: 0 22px 48px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.22);
      }
      .e2-nhead {
        padding: 8px 13px; font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; font-weight: 700;
        background: linear-gradient(90deg, rgba(255,59,48,0.36) 0%, rgba(255,59,48,0.14) 100%);
        border-bottom: 1px solid rgba(255,255,255,0.11);
      }
      .e2-nhead.alt { background: linear-gradient(90deg, rgba(94,92,230,0.38) 0%, rgba(94,92,230,0.16) 100%); }
      .e2-nhead.bsdf { background: linear-gradient(90deg, rgba(48,209,88,0.30) 0%, rgba(48,209,88,0.10) 100%); }
      .e2-nbody { padding: 11px 13px; display: flex; flex-direction: column; gap: 7px; font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; color: rgba(255,255,255,0.78); }
      .e2-dd {
        padding: 6px 10px; border-radius: 9px; background: rgba(255,59,48,0.12);
        border: 1px solid rgba(255,59,48,0.58); color: #FF7870; font-weight: 700;
        display: flex; justify-content: space-between; align-items: center;
        box-shadow: inset 0 1px 0 rgba(255,150,145,0.2);
      }
      .e2-dd.ok {
        border-color: rgba(48,209,88,0.58); color: #4CE876; background: rgba(48,209,88,0.14);
        box-shadow: inset 0 1px 0 rgba(130,245,160,0.24), 0 0 16px rgba(48,209,88,0.22);
      }
      .e2-ddmenu {
        position: absolute; left: 28px; top: 158px; width: 174px; border-radius: 13px; padding: 6px;
        background: rgba(22,22,30,0.98); border: 1px solid rgba(255,255,255,0.22);
        box-shadow: 0 24px 56px rgba(0,0,0,0.92), inset 0 1px 0 rgba(255,255,255,0.22); z-index: 25; opacity: 0;
      }

      /* Toggle switch */
      .e2-sw {
        width: 60px; height: 32px; border-radius: 999px; background: rgba(255,255,255,0.14);
        border: 1px solid rgba(255,255,255,0.20); position: relative; flex-shrink: 0;
        box-shadow: inset 0 2px 6px rgba(0,0,0,0.45);
      }
      .e2-sw i {
        position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%;
        background: linear-gradient(180deg, #FFFFFF 0%, #E0E2E8 100%);
        box-shadow: 0 3px 8px rgba(0,0,0,0.5);
      }
      .e2-sw.on {
        background: linear-gradient(90deg, #27C956 0%, #3CE067 100%);
        border-color: #6EF08E; box-shadow: 0 0 24px rgba(48,209,88,0.60), inset 0 1px 0 rgba(255,255,255,0.35);
      }

      /* Sleek cursor with subtle ambient trail halo + double shockwave ring */
      .e2-cur {
        position: absolute; left: 0; top: 0; width: 28px; height: 28px;
        z-index: 50; pointer-events: none; opacity: 0;
        filter: drop-shadow(0 5px 12px rgba(0,0,0,0.92));
      }
      .e2-cur-glow {
        position: absolute; left: 0; top: 0; width: 42px; height: 42px; border-radius: 50%;
        background: radial-gradient(circle, rgba(255,59,48,0.34) 0%, rgba(255,59,48,0) 70%);
        transform: translate(-50%, -50%); z-index: 48; pointer-events: none; opacity: 0;
      }
      .e2-rip {
        position: absolute; width: 56px; height: 56px; border-radius: 50%;
        border: 2.5px solid #FF4D42; background: rgba(255,59,48,0.18);
        transform: translate(-50%, -50%) scale(0.2); opacity: 0; z-index: 45; pointer-events: none;
      }
    `);
    document.head.appendChild(st);
  }

  function cursorHTML() {
    return `<div class="e2-cur-glow"></div><svg class="e2-cur" viewBox="0 0 28 28" fill="none"><path d="M5 3L23 13.5L14.5 15.8L11.2 24L5 3Z" fill="#FFFFFF" stroke="#000000" stroke-width="1.9" stroke-linejoin="round"/></svg><div class="e2-rip"></div>`;
  }

  function setPill(el, ok, badTxt, okTxt) {
    el.className = "e2-pill" + (ok ? " ok" : "");
    el.innerHTML = ok ? `<span>✓</span><span>${esc(okTxt)}</span>` : `<span>✕</span><span>${esc(badTxt)}</span>`;
  }

  function drawBevelViewport(cv, fix, t) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W * 0.5, cy = H * 0.54;
    // Perspective grid
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 52 - 110, H - 18); ctx.lineTo(cx + i * 24, 96); ctx.stroke();
    }
    for (let j = 0; j <= 4; j++) {
      const yy = lerp(100, H - 22, j / 4);
      ctx.beginPath(); ctx.moveTo(22, yy); ctx.lineTo(W - 22, yy); ctx.stroke();
    }
    const accH = String(window.__EDU_ACCENT || "").replace("#", "");
    const hLine = accH.length === 6
      ? `rgba(${parseInt(accH.slice(0,2),16)},${parseInt(accH.slice(2,4),16)},${parseInt(accH.slice(4,6),16)},0.46)`
      : "rgba(255,59,48,0.42)";
    ctx.strokeStyle = hLine; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(28, cy + 48); ctx.lineTo(W - 28, cy + 48); ctx.stroke();

    const bw = 258, bh = 132;
    const x0 = cx - bw / 2 + Math.sin(t * 1.35) * 4;
    const y0 = cy - bh / 2 - 6;
    const rx = lerp(56, 25, fix), ry = lerp(10, 25, fix);
    const dx = 38, dy = -28;
    const col = `rgba(${Math.round(lerp(255, 58, fix))},${Math.round(lerp(72, 224, fix))},${Math.round(lerp(60, 106, fix))},0.98)`;
    const glow = `rgba(${Math.round(lerp(255, 48, fix))},${Math.round(lerp(59, 209, fix))},${Math.round(lerp(48, 88, fix))},0.34)`;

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
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 190);
    g.addColorStop(0, glow); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // Back face + depth edges
    tr(x0 + dx, y0 + dy, bw, bh, rx, ry);
    ctx.fillStyle = "rgba(255,255,255,0.03)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1.4; ctx.stroke();

    ctx.strokeStyle = col; ctx.globalAlpha = 0.36; ctx.lineWidth = 1.4;
    for (const [px, py] of [[x0 + rx, y0], [x0 + bw - rx, y0], [x0 + bw, y0 + ry], [x0 + bw, y0 + bh - ry], [x0 + bw - rx, y0 + bh], [x0 + rx, y0 + bh], [x0, y0 + bh - ry], [x0, y0 + ry]]) {
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Front glass face
    tr(x0, y0, bw, bh, rx, ry);
    const fg = ctx.createLinearGradient(x0, y0, x0 + bw, y0 + bh);
    fg.addColorStop(0, "rgba(255,255,255,0.12)"); fg.addColorStop(1, "rgba(255,255,255,0.02)");
    ctx.fillStyle = fg; ctx.fill();
    ctx.shadowColor = col; ctx.shadowBlur = 22;
    ctx.strokeStyle = col; ctx.lineWidth = 3.0; ctx.stroke(); ctx.shadowBlur = 0;

    // Corner radius callout
    const rxC = x0 + bw - rx, ryC = y0 + ry;
    ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.8; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(rxC, ryC); ctx.lineTo(rxC + rx, ryC); ctx.moveTo(rxC, ryC); ctx.lineTo(rxC, ryC - ry); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "700 12px 'SF Mono', Menlo, monospace"; ctx.fillStyle = "#FFFFFF";
    ctx.fillText(`X:${Math.round(rx)}`, rxC + 3, ryC + 16);
    ctx.fillText(`Z:${Math.round(ry)}`, rxC - 40, ryC - 6);
  }

  function drawNormalSphere(cv, fix) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 6, R = 64;
    const g = ctx.createRadialGradient(cx - 12, cy - 16, 4, cx, cy, R + 24);
    if (fix > 0.5) {
      g.addColorStop(0, "rgba(76,232,118,0.40)");
      g.addColorStop(1, "rgba(0,0,0,0)");
    } else {
      g.addColorStop(0, "rgba(255,59,48,0.36)");
      g.addColorStop(1, "rgba(0,0,0,0)");
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    const sg = ctx.createRadialGradient(cx - 24, cy - 26, 4, cx, cy, R * 1.15);
    sg.addColorStop(0, fix > 0.5 ? "#F2F4F8" : "#8F6D78");
    sg.addColorStop(0.58, fix > 0.5 ? "#434A5A" : "#3E262E");
    sg.addColorStop(1, "#090A0E");
    ctx.fillStyle = sg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.lineWidth = fix > 0.5 ? 6 : 4;
    for (let i = -7; i <= 7; i++) {
      const y = cy + i * 16;
      ctx.strokeStyle = fix > 0.5 ? (i % 2 === 0 ? "rgba(255,255,255,0.36)" : "rgba(0,0,0,0.48)") : "rgba(255,70,60,0.16)";
      ctx.beginPath();
      ctx.moveTo(cx - R, y - 14);
      ctx.quadraticCurveTo(cx, y + (fix > 0.5 ? 10 : -3), cx + R, y - 14);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = fix > 0.5 ? "#4CE876" : "#FF4B40";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "700 11.5px 'SF Mono', Menlo, monospace"; ctx.textAlign = "center";
    ctx.fillStyle = fix > 0.5 ? "#4CE876" : "#FF7870";
    ctx.fillText(fix > 0.5 ? "CLEAN BUMP ✓" : "WRONG GAMMA", cx, H - 14);
  }

  function drawWeldDemo(cv, fixE) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 4;
    const gap = lerp(38, 0, fixE);
    ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, 20); ctx.lineTo(cx - gap, cy); ctx.lineTo(26, H - 26);
    ctx.moveTo(W - 26, 20); ctx.lineTo(cx + gap, cy); ctx.lineTo(W - 26, H - 26);
    ctx.stroke();
    const merged = fixE > 0.72;
    const col = merged ? "#4CE876" : "#FF4B40";
    ctx.shadowColor = col; ctx.shadowBlur = 20; ctx.fillStyle = col;
    if (merged) {
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(76,232,118,0.65)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "700 12px 'SF Mono', Menlo, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#4CE876";
      ctx.fillText("1 WELDED VERTEX ✓", cx, H - 6);
    } else {
      ctx.beginPath(); ctx.arc(cx - gap, cy, 9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + gap, cy, 9, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.font = "700 12px 'SF Mono', Menlo, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#FF7870";
      ctx.fillText("2 DUPLICATE VERTS", cx, H - 6);
    }
  }

  function mount(container, spec) {
    ensureStyles();
    const type = String(spec?.type || "shortcut_menu");
    const app = esc(spec?.app || "BLENDER 5.2");
    const path = esc(spec?.path || "Object → Apply → Scale");
    const badLbl = esc(spec?.before_label || "قبل از اصلاح");
    const okLbl = esc(spec?.after_label || "بعد از اصلاح");
    const hint = esc(spec?.hint_fa || "");

    let inner = "";
    if (type === "node_dropdown") {
      const n1 = esc(spec?.node1 || "Image Texture");
      const n2 = esc(spec?.node2 || "Normal Map");
      const n3 = esc(spec?.node3 || "Principled BSDF");
      const fromOpt = esc(spec?.from_option || "sRGB");
      const toOpt = esc(spec?.to_option || "Non-Color");
      inner = `
        <svg width="880" height="280" style="position:absolute;inset:0;width:880px;height:280px;pointer-events:none;z-index:2;">
          <path data-role="c1" d="M 224 140 C 260 140, 250 140, 286 140" fill="none" stroke="#FF4B40" stroke-width="3.6" stroke-linecap="round"/>
          <path data-role="c2" d="M 484 140 C 518 140, 512 140, 548 140" fill="none" stroke="#5E5CE6" stroke-width="3.6" stroke-linecap="round"/>
          <circle data-role="sig1" cx="255" cy="140" r="5.5" fill="#FFFFFF" opacity="0.9"/>
          <circle data-role="sig2" cx="516" cy="140" r="5.5" fill="#FFFFFF" opacity="0.9"/>
        </svg>
        <div class="e2-node" style="left:26px;top:72px;z-index:4;">
          <div class="e2-nhead">${n1}</div>
          <div class="e2-nbody">
            <div style="opacity:.6">Color Space</div>
            <div class="e2-dd" data-role="dd"><span data-role="ddval">${fromOpt}</span><span>▾</span></div>
            <div style="font-size:10px;opacity:.48">normal_map.png</div>
          </div>
        </div>
        <div class="e2-node" style="left:286px;top:86px;z-index:4;">
          <div class="e2-nhead alt">${n2}</div>
          <div class="e2-nbody"><div>Space: Tangent</div><div>Strength: 1.000</div></div>
        </div>
        <div class="e2-node" style="left:548px;top:66px;z-index:4;width:152px;">
          <div class="e2-nhead bsdf">${n3}</div>
          <div class="e2-nbody"><div>Base Color</div><div>Roughness</div><div style="color:#fff">● Normal</div></div>
        </div>
        <canvas data-role="sphere" width="164" height="256" style="position:absolute;right:12px;top:12px;width:164px;height:256px;z-index:5;"></canvas>
        <div class="e2-ddmenu" data-role="ddmenu">
          <div class="e2-mitem">${fromOpt}</div>
          <div class="e2-mitem" data-role="ddtarget">${toOpt}</div>
          <div class="e2-mitem">Raw</div>
        </div>`;
    } else if (type === "toggle_switch" || type === "slider_value") {
      const optTitle = esc(spec?.option_title || "Auto Merge Vertices");
      const optSub = esc(spec?.option_sub || "Automatically weld overlapping vertices");
      inner = `
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 36px;">
          <div style="width:454px;display:flex;flex-direction:column;gap:14px;">
            <div style="font-family:'SF Mono',Menlo,monospace;font-size:11.5px;color:rgba(255,255,255,0.45);letter-spacing:1px;">${path}</div>
            <div style="padding:22px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(255,255,255,0.08) 0%,rgba(255,255,255,0.03) 100%);border:1px solid rgba(255,255,255,0.16);box-shadow:inset 0 1px 0 rgba(255,255,255,0.22),0 18px 40px rgba(0,0,0,0.55);display:flex;align-items:center;justify-content:space-between;gap:18px;">
              <div>
                <div style="font-size:22px;font-weight:800;">${optTitle}</div>
                <div style="font-size:13px;color:rgba(255,255,255,0.58);margin-top:4px;">${optSub}</div>
              </div>
              <div class="e2-sw" data-role="sw"><i data-role="swknob"></i></div>
            </div>
          </div>
          <div style="width:316px;height:196px;border-radius:18px;border:1px solid rgba(255,255,255,0.13);background:rgba(0,0,0,0.48);box-shadow:inset 0 1px 0 rgba(255,255,255,0.10);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px;">
            <canvas data-role="weld" width="280" height="128" style="width:280px;height:128px;display:block;"></canvas>
            <div data-role="tv-sub" style="font-size:15px;font-weight:700;direction:rtl;color:rgba(255,255,255,0.84);">${badLbl}</div>
          </div>
        </div>`;
    } else {
      const menuTitle = esc(spec?.menu_title || "APPLY");
      const menuItems = Array.isArray(spec?.menu_items) && spec.menu_items.length
        ? spec.menu_items : ["Location", "Rotation", "Scale", "All Transforms"];
      const targetItem = String(spec?.target_item || "Scale");
      const rows = Array.isArray(spec?.rows) && spec.rows.length
        ? spec.rows
        : [{ k: "X", from: 2.6, to: 1.0 }, { k: "Y", from: 1.0, to: 1.0 }, { k: "Z", from: 0.65, to: 1.0 }];
      inner = `
        <canvas data-role="vp" width="624" height="280" style="position:absolute;left:0;top:0;width:624px;height:280px;"></canvas>
        <div class="e2-side">
          <div class="e2-shead"><span>${esc(spec?.inspector_title || "Transform")}</span><b>N</b></div>
          ${rows.slice(0, 3).map((r, i) => `
            <div class="e2-ax" data-role="ax-${i}"><span>${esc(r.k)}</span><span data-role="axv-${i}">${Number(r.from).toFixed(3)}</span></div>
          `).join("")}
          <div class="e2-note"><b>${esc(spec?.mod_title || "Bevel · 0.14m")}</b><span data-role="mnote">Stretched along X / Z</span></div>
        </div>
        <div class="e2-menu" data-role="menu">
          <div class="e2-mtitle">${menuTitle}</div>
          ${menuItems.slice(0, 5).map((m) => `<div class="e2-mitem" data-item="${esc(m)}"><span>${esc(m)}</span>${m === targetItem ? '<span>⏎</span>' : ''}</div>`).join("")}
        </div>`;
    }

    const keys = type === "shortcut_menu"
      ? (Array.isArray(spec?.keys) && spec.keys.length ? spec.keys : ["Ctrl", "A"])
      : [];
    const dockHTML = keys.length
      ? `${keys.slice(0, 3).map((k, i) => `${i > 0 ? '<span style="opacity:.4;font-weight:800;font-size:20px;">+</span>' : ''}<div class="e2-key" data-role="key-${i}">${esc(k)}</div>`).join("")}${hint ? `<span class="e2-hint">${hint}</span>` : ""}`
      : `<span class="e2-hint">${hint}</span>`;

    container.innerHTML = `
      <div class="e2-root">
        <div class="e2-halo"></div>
        <div class="e2-top">
          <div class="e2-crumb"><i></i><span>${app}</span><span>·</span><b>${path}</b></div>
          <div class="e2-pill" data-role="pill"></div>
        </div>
        <div class="e2-win">
          <div class="e2-dots"><span></span><span></span><span></span></div>
          <div class="e2-cam" data-role="cam">${inner}</div>
          <div class="e2-glint" data-role="glint"></div>
        </div>
        <div class="e2-dock">${dockHTML}</div>
        ${cursorHTML()}
      </div>`;
    container.__eduSpec = { type, badLbl, okLbl, spec };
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
    const cur = root.querySelector(".e2-cur");
    const glow = root.querySelector(".e2-cur-glow");
    const rip = root.querySelector(".e2-rip");
    if (!cur || !rip) return;
    if (p < 0.24 || p > fadeAt + 0.14) {
      cur.style.opacity = "0"; if (glow) glow.style.opacity = "0"; rip.style.opacity = "0"; return;
    }
    const mp = easeInOutCubic((p - 0.24) / Math.max(0.08, clickAt - 0.28));
    const cx = lerp(x0, x1, mp), cy = lerp(y0, y1, mp);
    const fade = p > fadeAt ? 1 - clamp((p - fadeAt) / 0.14) : Math.min(1, (p - 0.24) / 0.08);
    const dip = (p >= clickAt && p <= clickAt + 0.05) ? 0.84 : 1;
    cur.style.opacity = fade.toFixed(3);
    cur.style.transform = `translate(${cx}px, ${cy}px) scale(${dip})`;
    if (glow) {
      glow.style.opacity = (fade * 0.8).toFixed(3);
      glow.style.left = `${cx + 8}px`; glow.style.top = `${cy + 8}px`;
    }
    if (p >= clickAt && p <= clickAt + 0.16) {
      const rp = (p - clickAt) / 0.16;
      rip.style.left = `${x1 + 3}px`; rip.style.top = `${y1 + 3}px`;
      rip.style.opacity = (1 - rp).toFixed(3);
      rip.style.transform = `translate(-50%, -50%) scale(${lerp(0.25, 1.7, easeOutQuint(rp))})`;
    } else {
      rip.style.opacity = "0";
    }
  }

  function renderAt(container, phase, animT) {
    const meta = container.__eduSpec;
    if (!meta) return;
    const root = container.querySelector(".e2-root");
    if (!root) return;
    const p = clamp(phase);
    const spec = meta.spec || {};
    const pill = root.querySelector('[data-role="pill"]');
    const cam = root.querySelector('[data-role="cam"]');
    const glint = root.querySelector('[data-role="glint"]');

    // Traveling glass glint sweep across stage
    if (glint) {
      const gx = lerp(-200, 1080, (p * 1.15) % 1.0);
      glint.style.left = `${gx}px`;
    }

    // Subtle micro-camera push-in during the interactive action window
    if (cam) {
      const zoom = p > 0.28 && p < 0.70
        ? 1 + 0.024 * Math.sin(clamp((p - 0.28) / 0.42) * Math.PI)
        : 1.0;
      const originX = meta.type === "node_dropdown" ? "22% 52%" : meta.type === "shortcut_menu" ? "38% 52%" : "50% 50%";
      cam.style.transformOrigin = originX;
      cam.style.transform = `scale(${zoom.toFixed(4)})`;
    }

    if (meta.type === "node_dropdown") {
      const fixed = p >= 0.62;
      const fixE = easeInOutCubic((p - 0.58) / 0.14);
      setPill(pill, fixed, meta.badLbl, meta.okLbl);
      const dd = root.querySelector('[data-role="dd"]');
      const ddval = root.querySelector('[data-role="ddval"]');
      const ddmenu = root.querySelector('[data-role="ddmenu"]');
      const ddtgt = root.querySelector('[data-role="ddtarget"]');
      dd.className = "e2-dd" + (fixed ? " ok" : "");
      ddval.textContent = fixed ? (spec.to_option || "Non-Color") : (spec.from_option || "sRGB");
      const open = p >= 0.22 && p <= 0.62;
      ddmenu.style.opacity = open ? (p < 0.28 ? ((p - 0.22) / 0.06).toFixed(2) : p > 0.56 ? ((0.62 - p) / 0.06).toFixed(2) : "1") : "0";
      ddtgt.classList.toggle("on", p >= 0.48 && p <= 0.62);
      const c1 = root.querySelector('[data-role="c1"]');
      if (c1) c1.setAttribute("stroke", fixed ? "#3CE067" : "#FF4B40");
      // Animated signal pulses traveling smoothly along both node cables!
      const s1 = root.querySelector('[data-role="sig1"]');
      const s2 = root.querySelector('[data-role="sig2"]');
      const tt = (animT || p * 8) * 1.1;
      if (s1) { s1.setAttribute("cx", String(lerp(224, 286, tt % 1))); s1.setAttribute("fill", fixed ? "#4CE876" : "#FF7870"); }
      if (s2) { s2.setAttribute("cx", String(lerp(484, 548, (tt + 0.5) % 1))); }
      const sp = root.querySelector('[data-role="sphere"]');
      if (sp) drawNormalSphere(sp, fixE);
      const cPos = centerRel(root, ddtgt) || { x: 118, y: 240 };
      animCursor(root, 440, 315, cPos.x, cPos.y, p, 0.56, 0.68);
      return;
    }

    if (meta.type === "toggle_switch" || meta.type === "slider_value") {
      const on = p >= 0.50;
      const tE = easeInOutCubic((p - 0.46) / 0.12);
      setPill(pill, on, meta.badLbl, meta.okLbl);
      const sw = root.querySelector('[data-role="sw"]');
      const knob = root.querySelector('[data-role="swknob"]');
      sw.classList.toggle("on", on);
      knob.style.transform = `translateX(${lerp(0, 28, tE)}px)`;
      const wc = root.querySelector('[data-role="weld"]');
      if (wc) drawWeldDemo(wc, easeInOutCubic((p - 0.48) / 0.22));
      const sub = root.querySelector('[data-role="tv-sub"]');
      if (sub) sub.textContent = on ? meta.okLbl : meta.badLbl;
      const sPos = centerRel(root, sw) || { x: 428, y: 184 };
      animCursor(root, 580, 290, sPos.x, sPos.y, p, 0.49, 0.64);
      return;
    }

    // shortcut_menu
    const fixE = easeInOutCubic((p - 0.60) / 0.16);
    const fixed = p >= 0.62;
    setPill(pill, fixed, meta.badLbl, meta.okLbl);
    const vp = root.querySelector('[data-role="vp"]');
    if (vp) drawBevelViewport(vp, fixE, animT || p * 6.5);

    const rows = Array.isArray(spec?.rows) && spec.rows.length
      ? spec.rows
      : [{ k: "X", from: 2.6, to: 1.0 }, { k: "Y", from: 1.0, to: 1.0 }, { k: "Z", from: 0.65, to: 1.0 }];
    rows.slice(0, 3).forEach((r, i) => {
      const ax = root.querySelector(`[data-role="ax-${i}"]`);
      const axv = root.querySelector(`[data-role="axv-${i}"]`);
      if (axv) axv.textContent = lerp(Number(r.from), Number(r.to), fixE).toFixed(3);
      if (ax) {
        const diff = Math.abs(Number(r.from) - Number(r.to)) > 0.01;
        ax.className = "e2-ax" + (fixed ? " good" : (diff ? " bad" : ""));
      }
    });
    const mnote = root.querySelector('[data-role="mnote"]');
    if (mnote) {
      mnote.textContent = fixed ? (spec.after_note || "Uniform 1:1 ✓") : (spec.before_note || "Stretched along X / Z");
      mnote.style.color = fixed ? "#4CE876" : "#FF7870";
    }
    const keys = Array.isArray(spec?.keys) && spec.keys.length ? spec.keys : ["Ctrl", "A"];
    keys.slice(0, 3).forEach((_, i) => {
      const kel = root.querySelector(`[data-role="key-${i}"]`);
      if (kel) kel.classList.toggle("on", p >= 0.16 + i * 0.05 && p <= 0.42);
    });
    const menu = root.querySelector('[data-role="menu"]');
    const targetItem = String(spec?.target_item || "Scale");
    let tEl = null;
    if (menu) {
      let op = 0, sc = 0.88;
      if (p >= 0.28 && p <= 0.64) {
        op = p < 0.34 ? (p - 0.28) / 0.06 : p > 0.58 ? (0.64 - p) / 0.06 : 1;
        sc = lerp(0.86, 1.0, easeOutBack(Math.min(1, (p - 0.28) / 0.10)));
      }
      menu.style.opacity = op.toFixed(3);
      menu.style.transform = `scale(${sc.toFixed(3)})`;
      menu.querySelectorAll(".e2-mitem").forEach((el) => {
        const isTgt = el.dataset.item === targetItem;
        if (isTgt) tEl = el;
        el.classList.toggle("on", isTgt && p >= 0.46 && p <= 0.63);
      });
    }
    const mPos = centerRel(root, tEl) || { x: 310, y: 180 };
    animCursor(root, 560, 295, mPos.x, mPos.y, p, 0.57, 0.68);
  }

  window.EduUI = { mount, renderAt };
})();
