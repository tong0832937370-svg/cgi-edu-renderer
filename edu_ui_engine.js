/* Modular deterministic 4-widget UI Demo Engine (fits 880x380 OLED slot inside reel_auto_template.html)
 * Widgets:
 *   1. shortcut_menu  -> live viewport (Bevel/Transform) + Inspector + glowing Keys + Popup Menu + Cursor click
 *   2. node_dropdown  -> 3-node graph + animated Bezier cables + live Dropdown click (e.g. sRGB -> Non-Color) + Surface preview
 *   3. toggle_switch  -> menu breadcrumb + Settings panel + Cursor clicks Toggle Switch + live Before/After effect
 *   4. slider_value   -> Inspector Slider drag + live parameter readout + Before/After bar/exposure visual
 */
(function () {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const easeInOut = (t) => {
    t = clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const STYLE_ID = "edu-ui-engine-styles";
  function ensureStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = `
      .edu-root {
        position: relative; width: 880px; height: 380px;
        font-family: "Vazirmatn", "Estedad", sans-serif; color: #FFFFFF;
        direction: ltr; overflow: visible; user-select: none;
      }
      .edu-top {
        position: absolute; top: 0; left: 0; right: 0; height: 36px;
        display: flex; align-items: center; justify-content: space-between;
      }
      .edu-crumb {
        display: inline-flex; align-items: center; gap: 8px;
        font-family: "SF Mono", Menlo, monospace; font-size: 13px; font-weight: 700;
        color: rgba(255,255,255,0.68); background: rgba(255,255,255,0.06);
        border: 1px solid rgba(255,255,255,0.13); padding: 5px 12px; border-radius: 999px;
      }
      .edu-crumb i { width: 7px; height: 7px; border-radius: 50%; background: #FF3B30; box-shadow: 0 0 8px #FF3B30; display: inline-block; }
      .edu-crumb b { color: #FF453A; font-weight: 700; }
      .edu-pill {
        font-size: 14px; font-weight: 700; padding: 5px 13px; border-radius: 999px;
        direction: rtl; display: inline-flex; align-items: center; gap: 6px;
        border: 1px solid rgba(255,59,48,0.48); background: rgba(255,59,48,0.15); color: #FF6B63;
      }
      .edu-pill.ok {
        border-color: rgba(48,209,88,0.55); background: rgba(48,209,88,0.16); color: #3CE067;
      }
      .edu-win {
        position: absolute; top: 44px; left: 0; right: 0; height: 270px;
        border-radius: 22px; overflow: hidden;
        background: linear-gradient(160deg, rgba(255,255,255,0.06) 0%, rgba(12,12,16,0.94) 50%, rgba(8,8,10,0.98) 100%);
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow: 0 26px 70px rgba(0,0,0,0.78), inset 0 1px 0 rgba(255,255,255,0.16);
      }
      .edu-win canvas { display: block; width: auto !important; height: auto !important; }
      .edu-side {
        position: absolute; right: 0; top: 0; width: 256px; height: 270px;
        border-left: 1px solid rgba(255,255,255,0.10); background: rgba(16,16,22,0.80);
        padding: 16px 18px; display: flex; flex-direction: column; gap: 10px;
      }
      .edu-shead {
        display: flex; justify-content: space-between;
        font-family: "SF Mono", Menlo, monospace; font-size: 11px; font-weight: 700;
        color: rgba(255,255,255,0.50); letter-spacing: 1px; text-transform: uppercase;
        border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 8px;
      }
      .edu-ax {
        display: flex; align-items: center; justify-content: space-between;
        height: 36px; padding: 0 12px; border-radius: 10px;
        background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.09);
        font-family: "SF Mono", Menlo, monospace; font-size: 15px; font-weight: 700;
      }
      .edu-ax.bad { border-color: rgba(255,59,48,0.55); background: rgba(255,59,48,0.12); color: #FF5D54; }
      .edu-ax.good { border-color: rgba(48,209,88,0.55); background: rgba(48,209,88,0.11); color: #3CE067; }
      .edu-ax span:first-child { opacity: 0.58; font-size: 12px; color: #FFFFFF; }
      .edu-note {
        margin-top: auto; border-radius: 11px; padding: 10px 12px;
        background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.09);
        font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; color: rgba(255,255,255,0.62);
      }
      .edu-note b { display: block; color: #FFFFFF; font-size: 13px; margin-bottom: 3px; }
      .edu-dock {
        position: absolute; bottom: 0; left: 0; right: 0; height: 54px;
        display: flex; align-items: center; justify-content: center; gap: 12px;
      }
      .edu-key {
        min-width: 78px; height: 46px; padding: 0 18px; border-radius: 12px;
        display: inline-flex; align-items: center; justify-content: center;
        font-family: "SF Mono", Menlo, monospace; font-size: 19px; font-weight: 800; color: #FFFFFF;
        background: linear-gradient(180deg, #272731 0%, #14141A 100%);
        border: 1px solid rgba(255,255,255,0.22);
        box-shadow: 0 6px 0 #0B0B0F, 0 12px 24px rgba(0,0,0,0.65), inset 0 1px 0 rgba(255,255,255,0.25);
      }
      .edu-key.on {
        background: linear-gradient(180deg, #FF4D42 0%, #D9261C 100%);
        border-color: #FF8C85; transform: translateY(4px);
        box-shadow: 0 2px 0 #7E130D, 0 0 24px rgba(255,59,48,0.68);
      }
      .edu-hint { font-size: 16px; font-weight: 700; color: rgba(255,255,255,0.78); direction: rtl; margin-left: 8px; }
      .edu-menu {
        position: absolute; left: 200px; top: 34px; width: 205px; border-radius: 14px; padding: 7px 6px;
        background: rgba(20,20,26,0.96); border: 1px solid rgba(255,255,255,0.18);
        box-shadow: 0 22px 54px rgba(0,0,0,0.88); z-index: 20; opacity: 0; transform-origin: top center;
      }
      .edu-mtitle {
        padding: 4px 10px 6px; font-family: "SF Mono", Menlo, monospace; font-size: 10px;
        font-weight: 700; letter-spacing: 1.4px; color: rgba(255,255,255,0.42);
        border-bottom: 1px solid rgba(255,255,255,0.08); margin-bottom: 4px;
      }
      .edu-mitem {
        padding: 7px 10px; border-radius: 8px; font-family: "SF Mono", Menlo, monospace;
        font-size: 13.5px; font-weight: 600; color: rgba(255,255,255,0.80);
        display: flex; justify-content: space-between;
      }
      .edu-mitem.on { background: #FF3B30; color: #FFFFFF; box-shadow: 0 4px 16px rgba(255,59,48,0.5); }
      .edu-cur {
        position: absolute; left: 0; top: 0; width: 26px; height: 26px;
        z-index: 40; pointer-events: none; opacity: 0;
        filter: drop-shadow(0 4px 10px rgba(0,0,0,0.9));
      }
      .edu-rip {
        position: absolute; width: 48px; height: 48px; border-radius: 50%;
        border: 2.5px solid #FF453A; background: rgba(255,59,48,0.22);
        transform: translate(-50%, -50%) scale(0.2); opacity: 0; z-index: 35; pointer-events: none;
      }
      /* Nodes widget */
      .edu-node {
        position: absolute; width: 196px; border-radius: 14px; overflow: hidden;
        background: rgba(22,22,30,0.94); border: 1px solid rgba(255,255,255,0.16);
        box-shadow: 0 16px 36px rgba(0,0,0,0.68);
      }
      .edu-nhead {
        padding: 7px 12px; font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; font-weight: 700;
        letter-spacing: 0.4px; background: rgba(255,59,48,0.26); border-bottom: 1px solid rgba(255,255,255,0.10);
      }
      .edu-nhead.alt { background: rgba(94,92,230,0.28); }
      .edu-nhead.bsdf { background: rgba(48,209,88,0.22); }
      .edu-nbody { padding: 10px 12px; display: flex; flex-direction: column; gap: 7px; font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; color: rgba(255,255,255,0.75); }
      .edu-dd {
        padding: 6px 10px; border-radius: 8px; background: rgba(255,255,255,0.08);
        border: 1px solid rgba(255,59,48,0.55); color: #FF6B63; font-weight: 700;
        display: flex; justify-content: space-between; align-items: center;
      }
      .edu-dd.ok { border-color: rgba(48,209,88,0.55); color: #3CE067; background: rgba(48,209,88,0.12); }
      .edu-ddmenu {
        position: absolute; left: 26px; top: 158px; width: 170px; border-radius: 11px; padding: 5px;
        background: rgba(18,18,24,0.98); border: 1px solid rgba(255,255,255,0.22);
        box-shadow: 0 20px 48px rgba(0,0,0,0.9); z-index: 25; opacity: 0;
      }
      .edu-sw {
        width: 56px; height: 30px; border-radius: 999px; background: rgba(255,255,255,0.14);
        border: 1px solid rgba(255,255,255,0.18); position: relative; flex-shrink: 0;
      }
      .edu-sw i {
        position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%;
        background: #FFFFFF; box-shadow: 0 2px 6px rgba(0,0,0,0.4);
      }
      .edu-sw.on { background: #30D158; border-color: #5CE37D; box-shadow: 0 0 18px rgba(48,209,88,0.55); }
    `;
    document.head.appendChild(st);
  }

  function cursorSVG() {
    return `<svg class="edu-cur" viewBox="0 0 28 28" fill="none"><path d="M5 3L23 13.5L14.5 15.8L11.2 24L5 3Z" fill="#FFFFFF" stroke="#000000" stroke-width="1.8" stroke-linejoin="round"/></svg><div class="edu-rip"></div>`;
  }

  function setPill(el, ok, badTxt, okTxt) {
    el.className = "edu-pill" + (ok ? " ok" : "");
    el.innerHTML = ok ? `<span>✅</span><span>${esc(okTxt)}</span>` : `<span>❌</span><span>${esc(badTxt)}</span>`;
  }

  function drawBevelViewport(cv, fix, t) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W * 0.5, cy = H * 0.54;
    // Grid
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath(); ctx.moveTo(cx + i * 52 - 120, H - 22); ctx.lineTo(cx + i * 24, 96); ctx.stroke();
    }
    for (let j = 0; j <= 4; j++) {
      const yy = lerp(100, H - 26, j / 4);
      ctx.beginPath(); ctx.moveTo(22, yy); ctx.lineTo(W - 22, yy); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,59,48,0.4)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(28, cy + 44); ctx.lineTo(W - 28, cy + 44); ctx.stroke();

    const bw = 250, bh = 128;
    const x0 = cx - bw / 2 + Math.sin(t * 1.4) * 3;
    const y0 = cy - bh / 2 - 8;
    const rx = lerp(54, 24, fix), ry = lerp(10, 24, fix);
    const dx = 36, dy = -26;
    const col = `rgba(${Math.round(lerp(255, 48, fix))},${Math.round(lerp(69, 215, fix))},${Math.round(lerp(58, 96, fix))},0.96)`;
    const glow = `rgba(${Math.round(lerp(255, 48, fix))},${Math.round(lerp(59, 209, fix))},${Math.round(lerp(48, 88, fix))},0.32)`;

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
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 175);
    g.addColorStop(0, glow); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    tr(x0 + dx, y0 + dy, bw, bh, rx, ry);
    ctx.fillStyle = "rgba(255,255,255,0.03)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)"; ctx.lineWidth = 1.4; ctx.stroke();

    tr(x0, y0, bw, bh, rx, ry);
    ctx.fillStyle = "rgba(255,255,255,0.07)"; ctx.fill();
    ctx.shadowColor = col; ctx.shadowBlur = 16;
    ctx.strokeStyle = col; ctx.lineWidth = 2.8; ctx.stroke(); ctx.shadowBlur = 0;

    // Corner radius callout
    const rxC = x0 + bw - rx, ryC = y0 + ry;
    ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 1.8; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(rxC, ryC); ctx.lineTo(rxC + rx, ryC); ctx.moveTo(rxC, ryC); ctx.lineTo(rxC, ryC - ry); ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "700 12px 'SF Mono', Menlo, monospace"; ctx.fillStyle = "#FFFFFF";
    ctx.fillText(`X:${Math.round(rx)}`, rxC + 2, ryC + 16);
    ctx.fillText(`Z:${Math.round(ry)}`, rxC - 38, ryC - 6);
  }

  function drawNormalSphere(cv, fix) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 4, R = 64;
    // Ambient halo
    const g = ctx.createRadialGradient(cx - 14, cy - 16, 6, cx, cy, R + 22);
    if (fix > 0.5) {
      g.addColorStop(0, "rgba(255,255,255,0.92)");
      g.addColorStop(0.35, "rgba(180,190,210,0.68)");
      g.addColorStop(0.75, "rgba(48,209,88,0.28)");
      g.addColorStop(1, "rgba(0,0,0,0)");
    } else {
      g.addColorStop(0, "rgba(255,140,130,0.65)");
      g.addColorStop(0.5, "rgba(160,60,70,0.52)");
      g.addColorStop(1, "rgba(0,0,0,0)");
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    // Simulate broken gamma-shifted flat stripes (bad) vs crisp tangent-space diagonal ribs (good)
    const sg = ctx.createRadialGradient(cx - 24, cy - 26, 4, cx, cy, R * 1.15);
    sg.addColorStop(0, fix > 0.5 ? "#ECEFF4" : "#8A6F7D");
    sg.addColorStop(0.6, fix > 0.5 ? "#434A59" : "#3E262E");
    sg.addColorStop(1, "#0B0C10");
    ctx.fillStyle = sg; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

    ctx.lineWidth = fix > 0.5 ? 6 : 5;
    for (let i = -7; i <= 7; i++) {
      const y = cy + i * 16;
      ctx.strokeStyle = fix > 0.5
        ? (i % 2 === 0 ? "rgba(255,255,255,0.34)" : "rgba(0,0,0,0.48)")
        : "rgba(255,70,60,0.16)";
      ctx.beginPath();
      ctx.moveTo(cx - R, y - 14);
      ctx.quadraticCurveTo(cx, y + (fix > 0.5 ? 10 : -4), cx + R, y - 14);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = fix > 0.5 ? "rgba(48,209,88,0.85)" : "rgba(255,59,48,0.75)";
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    ctx.font = "700 12px 'SF Mono', Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = fix > 0.5 ? "#3CE067" : "#FF6B63";
    ctx.fillText(fix > 0.5 ? "SHADING: CLEAN" : "SHADING: WRONG GAMMA", cx, H - 14);
  }

  function mount(container, spec) {
    ensureStyles();
    const type = String(spec?.type || "shortcut_menu");
    const app = esc(spec?.app || "BLENDER 5.2");
    const path = esc(spec?.path || "Object → Apply → Scale");
    const badLbl = esc(spec?.before_label || "قبل از اصلاح");
    const okLbl = esc(spec?.after_label || "بعد از اصلاح");
    const hint = esc(spec?.hint_fa || "");

    let html = `<div class="edu-root" data-edu-type="${esc(type)}">
      <div class="edu-top">
        <div class="edu-crumb"><i></i><span>${app}</span><span>·</span><b>${path}</b></div>
        <div class="edu-pill" data-role="pill"></div>
      </div>`;

    if (type === "node_dropdown") {
      const n1 = esc(spec?.node1 || "Image Texture");
      const n2 = esc(spec?.node2 || "Normal Map");
      const n3 = esc(spec?.node3 || "Principled BSDF");
      const fromOpt = esc(spec?.from_option || "sRGB");
      const toOpt = esc(spec?.to_option || "Non-Color");
      html += `
        <div class="edu-win">
          <svg width="880" height="270" style="position:absolute;inset:0;pointer-events:none;z-index:2;">
            <path data-role="c1" d="M 222 135 C 260 135, 250 135, 286 135" fill="none" stroke="#FF453A" stroke-width="3.5" stroke-linecap="round"/>
            <path data-role="c2" d="M 482 135 C 520 135, 510 135, 548 135" fill="none" stroke="#5E5CE6" stroke-width="3.5" stroke-linecap="round"/>
          </svg>
          <div class="edu-node" style="left:26px;top:68px;z-index:4;">
            <div class="edu-nhead">${n1}</div>
            <div class="edu-nbody">
              <div style="opacity:.6">Color Space</div>
              <div class="edu-dd" data-role="dd"><span data-role="ddval">${fromOpt}</span><span>▾</span></div>
              <div style="font-size:10px;opacity:.5">normal_map.png</div>
            </div>
          </div>
          <div class="edu-node" style="left:286px;top:82px;z-index:4;">
            <div class="edu-nhead alt">${n2}</div>
            <div class="edu-nbody">
              <div>Space: Tangent</div>
              <div>Strength: 1.000</div>
            </div>
          </div>
          <div class="edu-node" style="left:548px;top:62px;z-index:4;width:152px;">
            <div class="edu-nhead bsdf">${n3}</div>
            <div class="edu-nbody"><div>Base Color</div><div>Roughness</div><div style="color:#fff">● Normal</div></div>
          </div>
          <canvas data-role="sphere" width="164" height="250" style="position:absolute;right:12px;top:10px;width:164px;height:250px;z-index:5;"></canvas>
          <div class="edu-ddmenu" data-role="ddmenu">
            <div class="edu-mitem">${fromOpt}</div>
            <div class="edu-mitem" data-role="ddtarget">${toOpt}</div>
            <div class="edu-mitem">Raw</div>
          </div>
        </div>
        <div class="edu-dock">
          <span class="edu-hint">${hint || "روی Normal Map حتماً Non-Color بذار"}</span>
        </div>`;
    } else if (type === "toggle_switch" || type === "slider_value") {
      const optTitle = esc(spec?.option_title || "Auto Merge Vertices");
      const optSub = esc(spec?.option_sub || "Snap nearby vertices automatically");
      html += `
        <div class="edu-win" style="display:flex;align-items:center;justify-content:space-between;padding:0 36px;">
          <div style="width:450px;display:flex;flex-direction:column;gap:14px;">
            <div style="font-family:'SF Mono',Menlo,monospace;font-size:12px;color:rgba(255,255,255,0.45);letter-spacing:1px;">${path}</div>
            <div style="padding:20px 22px;border-radius:16px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.14);display:flex;align-items:center;justify-content:space-between;gap:18px;">
              <div>
                <div style="font-size:22px;font-weight:800;">${optTitle}</div>
                <div style="font-size:13px;color:rgba(255,255,255,0.58);margin-top:4px;">${optSub}</div>
              </div>
              <div class="edu-sw" data-role="sw"><i data-role="swknob"></i></div>
            </div>
          </div>
          <div style="width:310px;height:190px;border-radius:16px;border:1px solid rgba(255,255,255,0.12);background:rgba(0,0,0,0.48);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px;">
            <canvas data-role="weld" width="276" height="126" style="width:276px;height:126px;display:block;"></canvas>
            <div data-role="tv-sub" style="font-size:15px;font-weight:700;direction:rtl;color:rgba(255,255,255,0.82);">${badLbl}</div>
          </div>
        </div>
        <div class="edu-dock"><span class="edu-hint">${hint}</span></div>`;
    } else {
      // shortcut_menu (default)
      const keys = Array.isArray(spec?.keys) && spec.keys.length ? spec.keys : ["Ctrl", "A"];
      const menuTitle = esc(spec?.menu_title || "APPLY");
      const menuItems = Array.isArray(spec?.menu_items) && spec.menu_items.length
        ? spec.menu_items : ["Location", "Rotation", "Scale", "All Transforms"];
      const targetItem = String(spec?.target_item || "Scale");
      const rows = Array.isArray(spec?.rows) && spec.rows.length
        ? spec.rows
        : [{ k: "X", from: 2.6, to: 1.0 }, { k: "Y", from: 1.0, to: 1.0 }, { k: "Z", from: 0.65, to: 1.0 }];
      html += `
        <div class="edu-win">
          <canvas data-role="vp" width="624" height="270" style="position:absolute;left:0;top:0;width:624px;height:270px;"></canvas>
          <div class="edu-side">
            <div class="edu-shead"><span>${esc(spec?.inspector_title || "Transform")}</span><span>N</span></div>
            ${rows.slice(0, 3).map((r, i) => `
              <div class="edu-ax" data-role="ax-${i}"><span>${esc(r.k)}</span><span data-role="axv-${i}">${Number(r.from).toFixed(3)}</span></div>
            `).join("")}
            <div class="edu-note"><b data-role="mtitle">${esc(spec?.mod_title || "Bevel · 0.14m")}</b><span data-role="mnote">Stretched along X / Z</span></div>
          </div>
          <div class="edu-menu" data-role="menu">
            <div class="edu-mtitle">${menuTitle}</div>
            ${menuItems.slice(0, 5).map((m) => `<div class="edu-mitem" data-item="${esc(m)}"><span>${esc(m)}</span>${m === targetItem ? '<span>⏎</span>' : ''}</div>`).join("")}
          </div>
        </div>
        <div class="edu-dock">
          ${keys.slice(0, 3).map((k, i) => `${i > 0 ? '<span style="opacity:.4;font-weight:800">+</span>' : ''}<div class="edu-key" data-role="key-${i}">${esc(k)}</div>`).join("")}
          ${hint ? `<span class="edu-hint">${hint}</span>` : ""}
        </div>`;
    }
    html += `${cursorSVG()}</div>`;
    container.innerHTML = html;
    container.__eduSpec = { type, badLbl, okLbl, spec };
  }

  function drawWeldDemo(cv, fixE) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2;
    const gap = lerp(34, 0, fixE);
    // Subtle mesh edge lines connected to each vertex
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 22); ctx.lineTo(cx - gap, cy); ctx.lineTo(28, H - 22);
    ctx.moveTo(W - 28, 22); ctx.lineTo(cx + gap, cy); ctx.lineTo(W - 28, H - 22);
    ctx.stroke();

    const merged = fixE > 0.72;
    const col = merged ? "#3CE067" : "#FF453A";
    const glow = merged ? "rgba(48,209,88,0.45)" : "rgba(255,59,48,0.45)";
    ctx.shadowColor = glow; ctx.shadowBlur = 18;
    ctx.fillStyle = col;
    if (merged) {
      ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(48,209,88,0.65)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.stroke();
      ctx.font = "700 12px 'SF Mono', Menlo, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#3CE067";
      ctx.fillText("1 WELDED VERTEX ✓", cx, H - 8);
    } else {
      ctx.beginPath(); ctx.arc(cx - gap, cy, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + gap, cy, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.font = "700 12px 'SF Mono', Menlo, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#FF6B63";
      ctx.fillText("2 DUPLICATE VERTS", cx, H - 8);
    }
  }

  function centerRelativeTo(root, el) {
    if (!root || !el) return null;
    const rr = root.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    if (!rr.width || !er.width) return null;
    const sx = root.offsetWidth / rr.width;
    const sy = root.offsetHeight / rr.height;
    return { x: (er.left - rr.left + er.width * 0.56) * sx, y: (er.top - rr.top + er.height * 0.52) * sy };
  }

  function animateCursor(root, x0, y0, x1, y1, p, clickAt, fadeOutStart) {
    const cur = root.querySelector(".edu-cur");
    const rip = root.querySelector(".edu-rip");
    if (!cur || !rip) return;
    if (p < 0.25 || p > fadeOutStart + 0.12) {
      cur.style.opacity = "0";
      rip.style.opacity = "0";
      return;
    }
    const mp = easeInOut((p - 0.25) / Math.max(0.08, clickAt - 0.30));
    const cx = lerp(x0, x1, mp), cy = lerp(y0, y1, mp);
    const fade = p > fadeOutStart ? 1 - clamp((p - fadeOutStart) / 0.12) : Math.min(1, (p - 0.25) / 0.08);
    const dip = (p >= clickAt && p <= clickAt + 0.05) ? 0.85 : 1;
    cur.style.opacity = fade.toFixed(3);
    cur.style.transform = `translate(${cx}px, ${cy}px) scale(${dip})`;
    if (p >= clickAt && p <= clickAt + 0.14) {
      const rp = (p - clickAt) / 0.14;
      rip.style.left = `${x1 + 3}px`; rip.style.top = `${y1 + 3}px`;
      rip.style.opacity = (1 - rp).toFixed(3);
      rip.style.transform = `translate(-50%, -50%) scale(${lerp(0.25, 1.5, easeOut(rp))})`;
    } else {
      rip.style.opacity = "0";
    }
  }

  function renderAt(container, phase, animT) {
    const meta = container.__eduSpec;
    if (!meta) return;
    const root = container.querySelector(".edu-root");
    if (!root) return;
    const p = clamp(phase);
    const pill = root.querySelector('[data-role="pill"]');
    const spec = meta.spec || {};

    if (meta.type === "node_dropdown") {
      const fixed = p >= 0.62;
      const fixE = easeInOut((p - 0.58) / 0.14);
      setPill(pill, fixed, meta.badLbl, meta.okLbl);
      const dd = root.querySelector('[data-role="dd"]');
      const ddval = root.querySelector('[data-role="ddval"]');
      const ddmenu = root.querySelector('[data-role="ddmenu"]');
      const ddtgt = root.querySelector('[data-role="ddtarget"]');
      dd.className = "edu-dd" + (fixed ? " ok" : "");
      ddval.textContent = fixed ? (spec.to_option || "Non-Color") : (spec.from_option || "sRGB");
      const open = p >= 0.22 && p <= 0.62;
      ddmenu.style.opacity = open ? (p < 0.28 ? ((p - 0.22) / 0.06).toFixed(2) : p > 0.56 ? ((0.62 - p) / 0.06).toFixed(2) : "1") : "0";
      ddtgt.classList.toggle("on", p >= 0.48 && p <= 0.62);
      const c1 = root.querySelector('[data-role="c1"]');
      if (c1) c1.setAttribute("stroke", fixed ? "#30D158" : "#FF453A");
      const sp = root.querySelector('[data-role="sphere"]');
      if (sp) drawNormalSphere(sp, fixE);
      const cPos = centerRelativeTo(root, ddtgt) || { x: 118, y: 240 };
      animateCursor(root, 430, 310, cPos.x, cPos.y, p, 0.56, 0.68);
      return;
    }

    if (meta.type === "toggle_switch" || meta.type === "slider_value") {
      const on = p >= 0.52;
      const tE = easeInOut((p - 0.48) / 0.10);
      setPill(pill, on, meta.badLbl, meta.okLbl);
      const sw = root.querySelector('[data-role="sw"]');
      const knob = root.querySelector('[data-role="swknob"]');
      sw.classList.toggle("on", on);
      knob.style.transform = `translateX(${lerp(0, 26, tE)}px)`;
      const wc = root.querySelector('[data-role="weld"]');
      if (wc) drawWeldDemo(wc, easeInOut((p - 0.50) / 0.22));
      const sub = root.querySelector('[data-role="tv-sub"]');
      if (sub) sub.textContent = on ? meta.okLbl : meta.badLbl;
      const sPos = centerRelativeTo(root, sw) || { x: 428, y: 184 };
      animateCursor(root, 560, 290, sPos.x, sPos.y, p, 0.50, 0.64);
      return;
    }

    // shortcut_menu
    const fixE = easeInOut((p - 0.60) / 0.14);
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
        ax.className = "edu-ax" + (fixed ? " good" : (diff ? " bad" : ""));
      }
    });
    const mnote = root.querySelector('[data-role="mnote"]');
    if (mnote) {
      mnote.textContent = fixed ? (spec.after_note || "Uniform 1:1 ✓") : (spec.before_note || "Stretched along X / Z");
      mnote.style.color = fixed ? "#3CE067" : "#FF6B63";
    }
    const keys = Array.isArray(spec?.keys) && spec.keys.length ? spec.keys : ["Ctrl", "A"];
    keys.slice(0, 3).forEach((_, i) => {
      const kel = root.querySelector(`[data-role="key-${i}"]`);
      if (kel) kel.classList.toggle("on", p >= 0.18 + i * 0.05 && p <= 0.42);
    });
    const menu = root.querySelector('[data-role="menu"]');
    const menuItems = Array.isArray(spec?.menu_items) && spec.menu_items.length
      ? spec.menu_items : ["Location", "Rotation", "Scale", "All Transforms"];
    const targetItem = String(spec?.target_item || "Scale");
    const tIdx = Math.max(0, menuItems.indexOf(targetItem));
    let tEl = null;
    if (menu) {
      let op = 0, sc = 0.9;
      if (p >= 0.30 && p <= 0.64) {
        op = p < 0.36 ? (p - 0.30) / 0.06 : p > 0.58 ? (0.64 - p) / 0.06 : 1;
        sc = lerp(0.92, 1.0, easeOut(Math.min(1, (p - 0.30) / 0.08)));
      }
      menu.style.opacity = op.toFixed(3);
      menu.style.transform = `scale(${sc.toFixed(3)})`;
      menu.querySelectorAll(".edu-mitem").forEach((el) => {
        const isTgt = el.dataset.item === targetItem;
        if (isTgt) tEl = el;
        el.classList.toggle("on", isTgt && p >= 0.48 && p <= 0.63);
      });
    }
    const mPos = centerRelativeTo(root, tEl) || { x: 310, y: 148 + tIdx * 32 };
    animateCursor(root, 560, 295, mPos.x, mPos.y, p, 0.57, 0.67);
  }

  window.EduUI = { mount, renderAt };
})();
