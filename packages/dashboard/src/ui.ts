/**
 * NAMI local companion dashboard — "Work → Earn → Deploy" journey.
 *
 * Layout: an always-open NAMI window (live 2D anime bust rig, 8 moods) on the
 * left, five views on the right (Today · Missions · Investigate · Wallet · Settings)
 * and an "Ask NAMI" chat drawer.
 *
 * Colour has one job each: action (vermilion), money/work (amber), gain/safe
 * (mint), risk (coral), checks (blue), needs-you (lilac).
 */
import { ORACLE_RUN_CLIENT_JS } from "./oracle-run.js";

export function renderAgentDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>NAMI — Native Economic Agent // Powered by Tereno</title>
<style>
  :root {
    --bg: #0B0B0A;
    --surface: #131311;
    --surface-2: #1A1917;
    --line: #24231F;
    --line-2: #3A3934;
    --bone: #F4F1EA;
    --text-2: #D8D4CA;
    --muted: #A9A59B;
    --dim: #8E8A80;
    --faint: #6C6962;
    --action: #FF4F00;
    --money: #F2B84B;
    --gain: #6FE39C;
    --risk: #FF7A57;
    --info: #7DB4FF;
    --you: #CDB6FF;
    --money-bg: #3A2C0E;
    --gain-bg: #0F2418;
    --risk-bg: #3A170C;
    --info-bg: #12263F;
    --you-bg: #2A1C3D;
    --mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    --sans: "Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --radius: 20px;
    /* Type scale (1.25 ratio, 15px body) */
    --fs-display: 36px;
    --fs-title: 28px;
    --fs-h3: 22px;
    --fs-h4: 17px;
    --fs-body: 15px;
    --fs-meta: 13px;
    --fs-micro: 11px;
    --lh-tight: 1.12;
    --lh-body: 1.5;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: var(--bg); color: var(--bone); font-family: var(--sans); font-size: var(--fs-body); line-height: var(--lh-body); -webkit-font-smoothing: antialiased; font-variant-numeric: tabular-nums; }
  body { min-height: 100vh; }
  a { color: var(--bone); }
  button { font-family: inherit; }
  code { font-family: var(--mono); font-size: 12px; background: #0E0E0D; border: 1px solid var(--line); border-radius: 6px; padding: 1px 6px; }
  .mono { font-family: var(--mono); }
  .eyebrow { font-family: var(--mono); font-size: var(--fs-micro); letter-spacing: 0.1em; text-transform: uppercase; color: var(--dim); }

  .app { display: flex; gap: 24px; padding: 24px; align-items: flex-start; max-width: 1680px; margin: 0 auto; }

  /* ---------- Companion column ---------- */
  .companion-col { flex: 0 0 344px; position: sticky; top: 24px; max-height: calc(100vh - 48px); overflow-y: auto; display: flex; flex-direction: column; gap: 14px; scrollbar-width: none; }
  .companion-col::-webkit-scrollbar { display: none; }
  .companion-col > * { flex: none; }

  .nami-window {
    --mood: #B8B3A8; --mood-soft: rgba(184,179,168,0.18); --stage: #F6EAD9;
    background: var(--surface); border: 1px solid #2A2925; border-radius: 22px; overflow: hidden;
    box-shadow: 0 24px 60px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.05);
    display: flex; flex-direction: column;
  }
  .nami-window[data-mood="found"]    { --mood: #FF4F00; --mood-soft: rgba(255,79,0,0.22); --stage: #F6EAD9; }
  .nami-window[data-mood="working"]  { --mood: #F2B84B; --mood-soft: rgba(242,184,75,0.22); --stage: #F3E5CC; }
  .nami-window[data-mood="checking"] { --mood: #7DB4FF; --mood-soft: rgba(125,180,255,0.22); --stage: #E6ECF4; }
  .nami-window[data-mood="risk"]     { --mood: #FF4F00; --mood-soft: rgba(255,79,0,0.25); --stage: #F5D6C9; }
  .nami-window[data-mood="approval"] { --mood: #B99CFF; --mood-soft: rgba(185,156,255,0.22); --stage: #ECE4F6; }
  .nami-window[data-mood="earned"]   { --mood: #5BE49B; --mood-soft: rgba(91,228,155,0.22); --stage: #E2F1E5; }
  .nami-window[data-mood="sleep"]    { --mood: #8E8A80; --mood-soft: rgba(142,138,128,0.2); --stage: #3A3530; }
  .nami-window[data-theme="dark"]    { --stage: #17171A; }

  .nw-bar { height: 48px; display: flex; align-items: center; justify-content: space-between; padding: 0 8px 0 16px; border-bottom: 1px solid var(--line); }
  .nw-id { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .nw-dot { width: 9px; height: 9px; border-radius: 5px; background: var(--mood); box-shadow: 0 0 0 4px var(--mood-soft); flex: none; }
  .nw-name { font-weight: 700; font-size: 15px; letter-spacing: 0.06em; }
  .nw-label { font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; color: var(--mood); text-transform: uppercase; white-space: nowrap; }
  .nw-ver { font-family: var(--mono); font-size: 11px; color: var(--faint); }
  .nw-tools { display: flex; gap: 2px; }
  .icon-btn { width: 36px; height: 36px; border-radius: 10px; border: none; background: transparent; color: var(--muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .icon-btn:hover { background: var(--surface-2); color: var(--bone); }

  .nw-stage {
    position: relative; height: clamp(320px, 52vh, 440px); overflow: hidden; cursor: pointer; user-select: none;
    background-color: var(--stage);
    background-image: radial-gradient(rgba(10,10,10,0.09) 1.2px, transparent 1.3px);
    background-size: 14px 14px;
    transition: background-color 0.35s ease;
  }
  .nw-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; z-index: 1; }
  .nw-stage iframe.nw-godot { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; z-index: 1; background: transparent; pointer-events: none; opacity: 0; transition: opacity .35s ease; }
  .nw-stage iframe.nw-godot.ready { opacity: 1; }
  .nw-stage img.fallback { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: top center; display: none; z-index: 1; }
  .fx { position: absolute; pointer-events: none; display: none; }
  .nami-window[data-mood="found"] .fx-bang, .nami-window[data-mood="risk"] .fx-bang { display: block; }
  .nami-window[data-mood="risk"] .fx-vignette { display: block; }
  .nami-window[data-mood="checking"] .fx-scan, .nami-window[data-mood="checking"] .fx-scanline { display: block; }
  .nami-window[data-mood="working"] .fx-eq { display: flex; }
  .nami-window[data-mood="earned"] .fx-spark, .nami-window[data-mood="earned"] .fx-coin { display: block; }
  .nami-window[data-mood="sleep"] .fx-zzz { display: block; }
  .fx-bang { right: 4%; top: 1%; z-index: 0; font-weight: 700; font-style: italic; font-size: 250px; line-height: 0.85; color: var(--mood); transform: rotate(9deg); animation: bangPop 1.6s ease-in-out infinite; }
  .fx-lines { left: 4%; top: 6%; width: 110px; height: 110px; z-index: 0; }
  .nami-window[data-mood="found"] .fx-lines { display: block; }
  .fx-vignette { inset: 0; z-index: 2; box-shadow: inset 0 0 90px 10px rgba(255,79,0,0.55); animation: pulseOpacity 1.1s ease-in-out infinite; }
  .fx-scan { inset: 0; z-index: 2; background-image: repeating-linear-gradient(0deg, rgba(60,110,200,0.10) 0 1px, transparent 1px 22px), repeating-linear-gradient(90deg, rgba(60,110,200,0.10) 0 1px, transparent 1px 22px); }
  .fx-scanline { left: 0; right: 0; top: 0; height: 2px; z-index: 3; background: #3C7BE8; box-shadow: 0 0 18px 4px rgba(60,123,232,0.55); animation: scanMove 2.4s linear infinite; }
  .fx-eq { left: 16px; top: 18px; z-index: 3; align-items: flex-end; gap: 4px; height: 34px; padding: 8px 10px; border-radius: 12px; background: rgba(11,11,10,0.82); }
  .fx-eq span { width: 4px; border-radius: 2px; background: var(--mood); animation: eqBar 0.9s ease-in-out infinite; }
  .fx-eq span:nth-child(2) { animation-delay: 0.15s; } .fx-eq span:nth-child(3) { animation-delay: 0.3s; } .fx-eq span:nth-child(4) { animation-delay: 0.45s; } .fx-eq span:nth-child(5) { animation-delay: 0.6s; }
  .fx-spark { z-index: 3; animation: twinkle 1.4s ease-in-out infinite; }
  .fx-coin { left: 14px; top: 16px; z-index: 4; padding: 7px 12px; border-radius: 999px; background: #0B0B0A; color: #5BE49B; font-family: var(--mono); font-weight: 600; font-size: 15px; box-shadow: 0 6px 18px rgba(0,0,0,0.3); animation: coinUp 2.2s ease-out infinite; }
  .fx-zzz { right: 12%; top: 8%; z-index: 3; font-weight: 700; color: var(--action); line-height: 0.9; animation: drift 3s ease-in-out infinite; }
  .nw-badge { position: absolute; right: 14px; top: 14px; z-index: 4; width: 46px; height: 46px; border-radius: 23px; background: var(--mood); color: #0B0B0A; display: none; align-items: center; justify-content: center; box-shadow: 0 0 0 5px var(--mood-soft); }
  .nami-window:not([data-mood="idle"]) .nw-badge { display: flex; }
  .nw-bubble { position: absolute; left: 12px; right: 12px; bottom: 12px; z-index: 5; background: rgba(11,11,10,0.92); border: 1px solid rgba(255,255,255,0.08); border-radius: 16px; padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; cursor: default; }
  .nw-bubble::before { content: ""; position: absolute; left: 34px; top: -7px; width: 12px; height: 12px; background: #0B0B0A; border-left: 1px solid rgba(255,255,255,0.08); border-top: 1px solid rgba(255,255,255,0.08); transform: rotate(45deg); }
  .nw-bubble-text { font-size: 14px; line-height: 1.45; color: var(--bone); display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .nw-bubble.flash { animation: bubbleIn 0.25s ease-out; }
  .nw-actions { display: none; gap: 8px; }
  .nw-actions.visible { display: flex; }
  .nw-foot { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 10px; }
  .nw-lvl { font-family: var(--mono); font-size: 11px; font-weight: 700; color: var(--bg); background: var(--money); border-radius: 6px; padding: 2px 6px; letter-spacing: 0.02em; }
  .nw-xp { display: flex; align-items: center; gap: 10px; padding: 8px 10px; margin: 0 -2px; border-radius: 10px; background: var(--surface-2); border: 1px solid var(--line); cursor: pointer; color: inherit; font: inherit; text-align: left; width: calc(100% + 4px); }
  .nw-xp:hover { border-color: var(--line-2); }
  .nw-xp-class { font-size: 12px; font-weight: 600; white-space: nowrap; }
  .nw-xp-bar, .xp-bar { flex: 1; height: 6px; border-radius: 3px; background: #2A2925; overflow: hidden; min-width: 40px; }
  .nw-xp-bar > div, .xp-bar > div { height: 100%; width: 0; border-radius: 3px; background: linear-gradient(90deg, var(--money), #FFD98A); transition: width 0.8s ease; }
  .nw-xp-num { font-family: var(--mono); font-size: 11px; color: var(--muted); white-space: nowrap; }
  .prof-hero { display: grid; grid-template-columns: auto 1fr; gap: 24px; align-items: center; }
  .prof-level { width: 112px; height: 112px; border-radius: 50%; display: grid; place-items: center; text-align: center; background: conic-gradient(var(--money) calc(var(--pct, 0) * 1%), #2A2925 0); position: relative; }
  .prof-level::before { content: ""; position: absolute; inset: 8px; border-radius: 50%; background: var(--surface); }
  .prof-level > div { position: relative; }
  .prof-level .num { font-size: 40px; font-weight: 700; line-height: 1; }
  .prof-level .lbl { font-family: var(--mono); font-size: 10px; color: var(--muted); letter-spacing: 0.12em; }
  .prof-stats { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
  .class-card { display: flex; flex-direction: column; gap: 10px; }
  .trust-card { display: grid; grid-template-columns: auto 1fr; gap: 22px; align-items: center; }
  .trust-dial { width: 112px; height: 112px; border-radius: 50%; display: grid; place-items: center; text-align: center;
    background: conic-gradient(var(--trust-c, #6EA8FE) calc(var(--pct, 0) * 1%), #2A2925 0); position: relative; }
  .trust-dial::before { content: ""; position: absolute; inset: 9px; border-radius: 50%; background: var(--surface); }
  .trust-dial > div { position: relative; }
  .trust-dial .num { font-size: 30px; font-weight: 700; line-height: 1; }
  .trust-dial .lbl { font-family: var(--mono); font-size: 10px; color: var(--muted); letter-spacing: 0.12em; }
  .trust-meta { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 12px; }
  .trust-links { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 13px; }
  .trust-links a { color: var(--muted); }
  .trust-links [hidden] { display: none !important; }
  @media (max-width: 640px) { .trust-card { grid-template-columns: 1fr; justify-items: start; } }
  .class-card .lv { font-family: var(--mono); font-size: 12px; color: var(--money); }
  .class-card.main { border-color: var(--money); }
  .xp-row { display: grid; grid-template-columns: 1fr auto auto; gap: 16px; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
  .xp-row:last-child { border-bottom: 0; }
  .xp-row .n { font-family: var(--mono); color: var(--muted); }
  .xp-row .x { font-family: var(--mono); color: var(--money); min-width: 70px; text-align: right; }
  @media (max-width: 720px) { .prof-hero { grid-template-columns: 1fr; } }
  .wd-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
  .wd-card { display: flex; flex-direction: column; gap: 10px; }
  .wd-card.locked { opacity: 0.72; }
  .wd-card.worn { border-color: var(--gain); }
  .shop-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 12px; }
  .shop-price { font-family: var(--mono); font-size: 15px; font-weight: 700; color: var(--bone); }
  .shop-confirm { margin-top: 14px; padding: 16px; border-radius: 14px; border: 1px solid var(--line-2); background: var(--surface-2); display: grid; gap: 12px; }
  .shop-confirm[hidden] { display: none !important; }
  .shop-confirm .row { display: flex; flex-wrap: wrap; gap: 10px; }
  .shop-confirm .fine { font-size: 12px; color: var(--muted); }
  .wd-swatch { height: 96px; border-radius: 10px; background: radial-gradient(circle at 50% 40%, #F4F1EA, #CFC8BA); display: grid; place-items: center; }
  .wd-swatch canvas { width: 96px; height: 96px; }
  .rar { font-family: var(--mono); font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; }
  .rar.common { color: var(--muted); } .rar.rare { color: var(--info); } .rar.epic { color: var(--you); }
  .nw-now { display: flex; align-items: center; gap: 10px; }
  .nw-now .eyebrow { font-size: 11px; }
  .nw-task { flex: 1; min-width: 0; font-size: 13px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nw-pct { font-family: var(--mono); font-size: 12px; color: var(--mood); }
  .nw-progress { height: 4px; border-radius: 2px; background: #2A2925; overflow: hidden; }
  .nw-progress > div { height: 100%; width: 0; border-radius: 2px; background: var(--mood); transition: width 0.6s ease; }

  @keyframes bangPop { 0%, 100% { transform: rotate(9deg) scale(1); } 50% { transform: rotate(6deg) scale(1.06); } }
  @keyframes pulseOpacity { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
  @keyframes scanMove { 0% { top: 0; } 100% { top: 100%; } }
  @keyframes eqBar { 0%, 100% { height: 8px; } 50% { height: 28px; } }
  @keyframes twinkle { 0%, 100% { transform: scale(0.7) rotate(0deg); opacity: 0.6; } 50% { transform: scale(1.1) rotate(20deg); opacity: 1; } }
  @keyframes coinUp { 0% { transform: translateY(8px); opacity: 0; } 20% { transform: translateY(0); opacity: 1; } 80% { opacity: 1; } 100% { transform: translateY(-14px); opacity: 0; } }
  @keyframes drift { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(6px, -8px); } }
  @keyframes bubbleIn { from { transform: translateY(6px); opacity: 0.4; } to { transform: none; opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .fx, .fx-eq span, .nw-bubble.flash { animation: none !important; } }

  .work-hook { display: none; width: 100%; min-height: 48px; padding: 0 16px; border-radius: 16px; border: 1px solid rgba(255,79,0,0.45); background: rgba(255,79,0,0.10); color: var(--bone); font-size: 14px; font-weight: 600; cursor: pointer; align-items: center; justify-content: space-between; gap: 10px; text-align: left; }
  .work-hook.visible { display: flex; }
  .work-hook.reward { border-color: rgba(111,227,156,0.45); background: rgba(111,227,156,0.10); }
  .work-hook-dot { width: 8px; height: 8px; border-radius: 4px; background: var(--action); flex: none; animation: pulseOpacity 1.3s ease-in-out infinite; }
  .work-hook.reward .work-hook-dot { background: var(--gain); }

  .rail-card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 8px; display: flex; flex-direction: column; gap: 2px; }
  .nav-btn { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 0 12px; border-radius: 12px; border: none; background: transparent; color: var(--bone); font-size: 15px; cursor: pointer; text-align: left; width: 100%; }
  .nav-btn:hover { background: var(--surface-2); }
  .nav-btn.active { background: var(--bone); color: #0B0B0A; font-weight: 600; }
  .nav-btn svg { flex: none; }
  .nav-label { flex: 1; }
  .nav-badge { font-family: var(--mono); font-size: 12px; color: var(--dim); }
  .nav-btn.active .nav-badge { color: #0B0B0A; }
  .nav-badge.hot { padding: 2px 8px; border-radius: 999px; background: var(--action); color: #0B0B0A; font-weight: 600; }
  .rail-sep { height: 1px; background: var(--line); margin: 6px 4px; }
  .kill-btn { color: var(--risk); font-weight: 600; }
  .kill-btn.active { background: var(--action); color: #0B0B0A; }
  .rail-footer { padding: 4px 8px; font-size: 12px; color: var(--dim); line-height: 1.6; }
  .tagline { font-size: 13px; color: var(--muted); }
  .tereno-wordmark { font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: 0.18em; color: var(--bone); text-decoration: none; }
  .tereno-slashes { color: var(--action); letter-spacing: -0.08em; }
  .docs-link { color: var(--muted); }

  /* ---------- Main ---------- */
  main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
  .topbar { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; }
  .topbar-status { display: flex; flex-wrap: wrap; gap: 8px; }
  .pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; background: var(--surface); border: 1px solid var(--line); font-family: var(--mono); font-size: 12px; white-space: nowrap; }
  .pill.ok { background: var(--gain-bg); border-color: #1D4A30; color: var(--gain); }
  .pill.warn { background: var(--money-bg); border-color: #5A4515; color: var(--money); }
  .pill.origin, .pill.bad { background: var(--risk-bg); border-color: #6A2A16; color: var(--risk); }
  .pill.info { background: var(--info-bg); border-color: #234670; color: var(--info); }
  .pill.you { background: var(--you-bg); border-color: #4A3570; color: var(--you); }

  .view { display: none; flex-direction: column; gap: 20px; }
  .view.active { display: flex; }
  .view-head { display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: flex-end; }
  .view-title { font-size: var(--fs-title); font-weight: 600; letter-spacing: -0.02em; line-height: var(--lh-tight); margin-top: 6px; }
  .view-sub { font-size: var(--fs-body); color: var(--muted); margin-top: 6px; line-height: 1.5; max-width: 720px; }

  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 20px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.04); min-width: 0; }
  .card-head { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .card-title { font-size: var(--fs-h4); font-weight: 600; line-height: 1.3; }
  .card-sub { font-size: var(--fs-meta); color: var(--dim); }
  .row { display: flex; flex-wrap: wrap; gap: 20px; align-items: flex-start; }
  .grow-2 { flex: 2 1 460px; min-width: 0; }
  .grow-1 { flex: 1 1 320px; min-width: 0; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
  .grid-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }

  .hero { position: relative; overflow: hidden; border-radius: 24px; padding: 32px; }
  .hero::before, .hero::after { content: ""; position: absolute; border-radius: 50%; border: 1px solid var(--line); pointer-events: none; }
  .hero::before { right: -40px; top: -60px; width: 320px; height: 320px; }
  .hero::after { right: 30px; top: 10px; width: 180px; height: 180px; }
  .hero-inner { position: relative; display: flex; flex-direction: column; gap: 18px; max-width: 780px; }
  .hero h1 { font-size: var(--fs-display); line-height: var(--lh-tight); font-weight: 600; letter-spacing: -0.025em; }
  .hero p { font-size: var(--fs-body); color: var(--muted); line-height: var(--lh-body); }
  .t-money { color: var(--money); } .t-risk { color: var(--risk); } .t-gain { color: var(--gain); } .t-info { color: var(--info); } .t-dim { color: var(--dim); }

  .loop { display: grid; grid-template-columns: minmax(0, 1fr) 28px minmax(0, 1fr) 28px minmax(0, 1fr); }
  .loop-arrow { display: flex; align-items: center; justify-content: center; color: #4A4842; }
  .stat { display: flex; flex-direction: column; gap: 6px; }
  .stat-top { display: flex; justify-content: space-between; gap: 8px; font-size: var(--fs-meta); }
  .stat-val { font-size: var(--fs-title); font-weight: 600; letter-spacing: -0.02em; line-height: var(--lh-tight); margin-top: 6px; }
  .stat-val small { font-size: var(--fs-meta); color: var(--dim); font-weight: 400; }
  .stat-sub { font-size: var(--fs-meta); color: var(--muted); line-height: 1.45; }
  .stat-sm .stat-val { font-size: var(--fs-h3); }
  .meter { height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; margin-top: 10px; }
  .meter-fill { height: 100%; border-radius: 3px; background: var(--bone); transition: width 0.3s ease; }
  .meter-fill.ok { background: var(--gain); } .meter-fill.money { background: var(--money); }

  .btn { min-height: 44px; padding: 0 18px; border-radius: 12px; border: none; background: var(--bone); color: #0B0B0A; font-size: 14px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; white-space: nowrap; }
  .btn:hover { filter: brightness(0.95); }
  .btn.accent { background: var(--action); color: #0B0B0A; }
  .btn.secondary { background: transparent; color: var(--bone); border: 1px solid var(--line-2); font-weight: 500; }
  .btn.secondary:hover { background: var(--surface-2); }
  .btn.lg { min-height: 50px; padding: 0 22px; border-radius: 14px; font-size: var(--fs-body); }
  .btn.sm { min-height: 36px; padding: 0 12px; border-radius: 10px; font-size: 13px; }
  .btn:disabled, .switch:disabled { opacity: 0.45; cursor: not-allowed; }
  .btn .tag { font-family: var(--mono); font-size: 13px; padding: 3px 8px; border-radius: 8px; background: rgba(11,11,10,0.16); }
  .action-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }

  .seg { display: inline-flex; flex-wrap: wrap; padding: 3px; border-radius: 11px; background: var(--bg); border: 1px solid var(--line); }
  .subtab { min-height: 32px; padding: 0 12px; border-radius: 8px; border: none; background: transparent; color: var(--muted); font-size: 13px; cursor: pointer; }
  .subtab.active { background: var(--line); color: var(--bone); }

  .need { background: var(--surface-2); border-radius: 16px; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .need + .need { margin-top: 10px; }
  .need-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
  .need-title { font-size: var(--fs-body); font-weight: 600; }
  .need-desc { font-size: var(--fs-meta); color: var(--muted); line-height: 1.45; }
  .need.optional { background: transparent; border: 1px dashed var(--line-2); }

  .feed-row { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 14px 0; border-top: 1px solid #1E1D1A; }
  .feed-icon { width: 40px; height: 40px; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
  .feed-icon.risk { background: var(--risk-bg); color: var(--risk); } .feed-icon.money { background: var(--money-bg); color: var(--money); }
  .feed-icon.info { background: var(--info-bg); color: var(--info); } .feed-icon.gain { background: var(--gain-bg); color: var(--gain); }
  .feed-main { min-width: 0; }
  .feed-title { font-size: var(--fs-body); overflow-wrap: anywhere; }
  .feed-meta { font-size: var(--fs-meta); color: var(--dim); margin-top: 2px; }
  .feed-side { text-align: right; }
  .feed-amt { font-family: var(--mono); font-size: 14px; }
  .feed-time { font-family: var(--mono); font-size: 12px; color: var(--faint); }
  .empty { font-size: 14px; color: var(--dim); padding: 14px 0; line-height: 1.5; }

  .table-wrap { width: 100%; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { text-align: left; color: var(--dim); font-family: var(--mono); font-size: 11px; letter-spacing: 0.06em; font-weight: 500; padding: 8px; text-transform: uppercase; }
  td { padding: 12px 8px; border-top: 1px solid #1E1D1A; vertical-align: middle; overflow-wrap: anywhere; }
  tbody tr:hover { background: rgba(255,255,255,0.02); }
  .kind { display: inline-block; font-size: 12px; font-weight: 600; padding: 4px 9px; border-radius: 7px; background: var(--money-bg); color: var(--money); }
  .kind.bounty { background: var(--info-bg); color: var(--info); }

  .upnext { border-color: #3A2C0E; box-shadow: 0 0 0 4px rgba(242,184,75,0.06); display: flex; flex-wrap: wrap; gap: 20px; align-items: center; }
  .upnext-main { flex: 1 1 360px; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .upnext-title { font-size: var(--fs-h3); font-weight: 600; letter-spacing: -0.01em; }

  .switch { width: 58px; height: 34px; border-radius: 17px; border: none; background: #2A2925; padding: 3px; display: flex; justify-content: flex-start; cursor: pointer; flex: none; }
  .switch span { width: 28px; height: 28px; border-radius: 14px; background: var(--dim); }
  .switch[aria-checked="true"] { background: var(--money); justify-content: flex-end; }
  .switch[aria-checked="true"] span { background: #0B0B0A; }

  .market-strip { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; scrollbar-width: thin; scrollbar-color: #3A3934 transparent; }
  .term-list, .chat-log { scrollbar-width: thin; scrollbar-color: #3A3934 transparent; }
  .mchip { flex: none; min-width: 176px; text-align: left; padding: 10px 14px; border-radius: 14px; border: 1px solid var(--line); background: var(--surface); color: var(--bone); cursor: pointer; display: flex; flex-direction: column; gap: 4px; }
  .mchip:hover { border-color: var(--line-2); background: var(--surface-2); }
  .mchip-top { display: flex; justify-content: space-between; gap: 10px; font-family: var(--mono); font-size: 11px; color: var(--dim); }
  .mchip-name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px; }
  .vdot { display: inline-flex; align-items: center; gap: 5px; }
  .vdot::before { content: ""; width: 7px; height: 7px; border-radius: 4px; background: currentColor; }

  .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; }
  label, .label { font-size: 13px; color: var(--dim); }
  input[type="text"], input[type="number"], input[type="password"], select, textarea {
    min-height: 44px; background: var(--bg); border: 1px solid var(--line-2); border-radius: 12px; color: var(--bone);
    padding: 0 12px; font-family: var(--sans); font-size: 14px; width: 100%;
  }
  input:focus-visible, select:focus-visible, textarea:focus-visible, button:focus-visible, a:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
  .form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .form-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .check-label { display: flex; align-items: center; gap: 10px; font-size: 14px; color: var(--text-2); }
  .check-label input { width: 18px; height: 18px; }

  .cost-preview { background: var(--surface-2); border-radius: 12px; padding: 12px 14px; font-size: 13px; color: var(--muted); margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .verdict-box { background: var(--surface-2); border-radius: 16px; padding: 16px; font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
  .verdict-box.allow { box-shadow: inset 0 0 0 1px #1D4A30; }
  .verdict-box.review { box-shadow: inset 0 0 0 1px #5A4515; }
  .verdict-box.block { box-shadow: inset 0 0 0 1px #6A2A16; }
  .verdict-head { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: var(--fs-h4); font-weight: 600; margin-bottom: 8px; }
  .graph-banner { margin-bottom: 12px; padding: 12px 14px; border-radius: 12px; font-size: 13px; line-height: 1.5; }
  .graph-banner.hit { background: var(--info-bg); color: #CFE2FF; }
  .graph-banner.seed { background: var(--money-bg); color: #F7DDA6; }
  .kv { font-family: var(--mono); font-size: 13px; line-height: 1.9; color: var(--muted); overflow-wrap: anywhere; }
  .kv strong { color: var(--bone); font-weight: 500; }
  .code-block { background: var(--bg); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; font-family: var(--mono); font-size: 12px; color: var(--text-2); line-height: 1.7; overflow-x: auto; white-space: pre; margin-top: 10px; }
  .graph-note { padding: 12px 14px; border-radius: 12px; background: var(--surface-2); font-size: 13px; color: var(--muted); line-height: 1.5; margin-top: 4px; }

  /* ---------- Chat drawer ---------- */
  .chat-drawer { position: fixed; top: 16px; right: 16px; bottom: 16px; width: min(460px, calc(100vw - 32px)); z-index: 50; background: var(--surface); border: 1px solid var(--line-2); border-radius: 22px; box-shadow: 0 30px 80px rgba(0,0,0,0.6); display: flex; flex-direction: column; transform: translateX(calc(100% + 32px)); transition: transform 0.25s ease; }
  .chat-drawer.open { transform: none; }
  .chat-header { padding: 14px 14px 14px 18px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .chat-log { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .msg { padding: 12px 14px; border-radius: 14px; white-space: pre-wrap; word-break: break-word; font-size: 14px; line-height: 1.5; max-width: 92%; }
  .msg.user { align-self: flex-end; background: var(--bone); color: #0B0B0A; }
  .msg.nami { align-self: flex-start; background: var(--surface-2); }
  .msg-meta { font-family: var(--mono); font-size: 11px; color: var(--dim); margin-bottom: 4px; letter-spacing: 0.04em; }
  .msg.user .msg-meta { color: #4A463F; }
  .chat-controls { padding: 12px 16px 16px; border-top: 1px solid var(--line); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .chip { min-height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--line-2); background: transparent; color: var(--muted); font-size: 13px; cursor: pointer; }
  .chip:hover { color: var(--bone); border-color: var(--bone); }
  .chat-form { display: flex; gap: 8px; }
  .scrim { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 40; display: none; }
  .scrim.open { display: block; }


  /* ---------- Tereno brand ---------- */
  .tmark { display: inline-block; width: 1em; height: 1em; vertical-align: -0.12em; flex: none; }
  .tlockup { display: block; height: 18px; width: auto; }
  .barcode { display: block; color: var(--bone); }
  .powered { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-top: 26px; padding-top: 18px; border-top: 1px solid var(--line); position: relative; }
  .powered-by { display: flex; align-items: center; gap: 10px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.12em; color: var(--dim); text-transform: uppercase; text-decoration: none; }
  .powered .barcode { height: 26px; width: min(260px, 40%); opacity: 0.9; }
  .rail-brand { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; }
  .rail-brand .barcode { height: 16px; width: 96px; opacity: 0.55; }

  /* ---------- Terminal ---------- */
  .term-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; }
  .term-search { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border-radius: 12px; background: var(--surface); border: 1px solid var(--line); color: var(--dim); }
  .term-search input { border: none; background: transparent; min-height: 38px; padding: 0; width: 220px; }
  .terminal { display: grid; grid-template-columns: 292px minmax(0, 1fr) 308px; gap: 14px; align-items: stretch; }
  .tpanel { background: #0F0F0E; border: 1px solid var(--line); border-radius: var(--radius); min-width: 0; position: relative; overflow: hidden; }
  .tpanel::after { content: ""; position: absolute; inset: 0; pointer-events: none; background-image: linear-gradient(rgba(255,255,255,0.015) 1px, transparent 1px); background-size: 100% 3px; }
  .tpanel-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 14px 16px; border-bottom: 1px solid var(--line); }
  .term-list { max-height: 640px; overflow-y: auto; }
  .trow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 10px; width: 100%; text-align: left; padding: 11px 16px; border: none; border-left: 2px solid transparent; border-bottom: 1px solid #191816; background: transparent; color: var(--bone); cursor: pointer; }
  .trow:hover { background: #161614; }
  .trow.active { background: #1B1410; border-left-color: var(--action); }
  .trow-title { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .trow-price { font-family: var(--mono); font-size: 13px; text-align: right; }
  .trow-meta { font-family: var(--mono); font-size: 11px; color: var(--dim); display: flex; gap: 6px; align-items: center; }
  .trow-chg { font-family: var(--mono); font-size: 11px; text-align: right; }
  .up { color: var(--action); } .down { color: var(--muted); }
  .venue-tag { font-family: var(--mono); font-size: 10px; letter-spacing: 0.06em; padding: 2px 6px; border-radius: 5px; background: #1E1D1A; color: var(--muted); text-transform: uppercase; }
  body[data-pm="off"] .pm-only { display: none !important; }
  body[data-pax="off"] .pax-only { display: none !important; }
  .venue-tag.base { color: #9EC1FF; } .venue-tag.predictasiax { color: #FF7833; } .venue-tag.polymarket { color: #C9B2FF; } .venue-tag.kalshi { color: #8FE3C0; }
  .pax-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255,79,0,0.04); margin-bottom: 10px; font-size: 12px; }
  .chip.active { border-color: var(--action); color: var(--action); background: rgba(255,79,0,0.14); }
  .pax-ob-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 12px 16px; border-top: 1px solid var(--line); font-family: var(--mono); font-size: 12px; }
  .pax-ob-row { display: flex; justify-content: space-between; padding: 2px 0; }
  .pax-attr { font-family: var(--mono); font-size: 11px; color: var(--dim); letter-spacing: 0.03em; }
  .term-main-head { padding: 18px 20px 14px; display: flex; flex-wrap: wrap; gap: 14px 28px; align-items: flex-end; border-bottom: 1px solid var(--line); position: relative; z-index: 1; }
  .term-title { font-size: var(--fs-h3); font-weight: 600; letter-spacing: -0.015em; line-height: 1.2; }
  .term-stat .label { font-size: var(--fs-micro); font-family: var(--mono); letter-spacing: 0.06em; text-transform: uppercase; }
  .term-stat .v { font-family: var(--mono); font-size: var(--fs-h4); margin-top: 2px; }
  .term-price { font-size: var(--fs-title) !important; color: var(--action); text-shadow: 0 0 24px rgba(255,79,0,0.35); }
  .chart-wrap { position: relative; height: 380px; margin: 6px 8px 0; z-index: 1; }
  .chart-wrap canvas { width: 100%; height: 100%; display: block; cursor: crosshair; }
  .chart-tip { position: absolute; pointer-events: none; display: none; padding: 8px 10px; border-radius: 10px; background: rgba(11,11,10,0.94); border: 1px solid #3A2A20; font-family: var(--mono); font-size: 12px; line-height: 1.5; white-space: nowrap; }
  .chart-empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: var(--dim); font-size: 14px; text-align: center; padding: 20px; }
  .chart-mark { position: absolute; left: 16px; bottom: 14px; display: flex; align-items: center; gap: 10px; opacity: 0.22; pointer-events: none; }
  .chart-mark .barcode { height: 18px; width: 140px; }
  .term-check { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; padding: 14px 20px; border-top: 1px solid var(--line); position: relative; z-index: 1; }
  .checked-by { display: inline-flex; align-items: center; gap: 6px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--dim); }
  .ticket { padding: 16px; display: flex; flex-direction: column; gap: 14px; position: relative; z-index: 1; }
  .side-seg { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); padding: 4px; border-radius: 14px; background: var(--bg); border: 1px solid var(--line); }
  .side-btn { min-height: 44px; border-radius: 10px; border: none; background: transparent; color: var(--muted); font-size: 15px; font-weight: 600; cursor: pointer; }
  .side-btn.active { background: var(--action); color: #0B0B0A; box-shadow: 0 0 22px rgba(255,79,0,0.35); }
  .side-btn.active.no { background: var(--bone); box-shadow: none; }
  .amount { display: flex; align-items: center; min-height: 56px; border-radius: 14px; border: 1px solid var(--line-2); background: var(--bg); padding: 0 14px; }
  .amount input { border: none; background: transparent; min-height: 54px; padding: 0; font-family: var(--mono); font-size: var(--fs-h3); }
  .amount:focus-within { border-color: var(--action); }
  .quick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .quick button { min-height: 34px; border-radius: 9px; border: 1px solid var(--line); background: transparent; color: var(--muted); font-family: var(--mono); font-size: 12px; cursor: pointer; }
  .quick button:hover { border-color: var(--action); color: var(--bone); }
  .quick button.on { border-color: var(--action); color: var(--bone); }
  .quick button.locked { opacity: .55; border-style: dashed; cursor: not-allowed; }
  .conf-seg { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 8px 0; }
  .conf-seg .label { margin-right: 4px; }
  .conf-seg button { min-height: 30px; padding: 0 10px; border: 1px solid var(--line); background: transparent; color: var(--muted); font-family: var(--mono); font-size: 12px; cursor: pointer; }
  .conf-seg button.on { border-color: var(--cyan); color: var(--bone); }
  .conf-seg button:disabled { cursor: default; }
  .replay-grid { display: grid; grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr); gap: 16px; }
  @media (max-width: 900px) { .replay-grid { grid-template-columns: 1fr; } }
  .replay-title { font-size: clamp(22px, 2.6vw, 34px); font-weight: 800; margin: 6px 0 10px; line-height: 1.15; }
  .replay-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0; }
  .replay-side { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 16px; border: 1px solid var(--line); background: rgba(255,255,255,0.02); color: var(--bone); cursor: pointer; font-family: var(--mono); }
  .replay-side b { font-size: 22px; } .replay-side span { font-size: 15px; color: var(--muted); }
  .replay-side.yes.on { border-color: var(--cyan); box-shadow: inset 0 0 0 1px var(--cyan); }
  .replay-side.no.on { border-color: #FF2D6F; box-shadow: inset 0 0 0 1px #FF2D6F; }
  .replay-reveal { margin-top: 14px; padding: 16px; border: 1px solid var(--line); }
  .replay-reveal.won { border-color: var(--gain); } .replay-reveal.lost { border-color: var(--line); }
  .replay-outcome, .loot-outcome { font-size: clamp(44px, 7vw, 88px); font-weight: 900; line-height: 1; margin: 6px 0; }
  .replay-reveal.won .replay-outcome, .loot-outcome.won { color: var(--gain); }
  .party-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; }
  .party-card { border: 1px solid var(--line); padding: 14px; display: flex; flex-direction: column; gap: 6px; background: rgba(255,255,255,0.02); }
  .party-card h3 { font-size: 15px; margin: 0; line-height: 1.3; }
  .party-card .life { height: 10px; background: rgba(255,255,255,0.06); border: 1px solid var(--line); }
  .party-card .life > div { height: 100%; background: var(--muted); }
  .party-card .life.up > div { background: var(--gain); } .party-card .life.down > div { background: var(--risk); }
  .party-acts { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px; }
  .party-row { display: flex; justify-content: space-between; gap: 10px; width: 100%; padding: 9px 10px; border: 1px solid var(--line); background: transparent; color: var(--bone); font: inherit; font-size: 13px; text-align: left; margin-bottom: 6px; }
  button.party-row { cursor: pointer; } button.party-row:hover { border-color: var(--action); }
  .loot-stage { max-width: 760px; margin: 0 auto; padding: 28px; border: 1px solid var(--line); }
  .loot-title { font-size: clamp(22px, 3vw, 36px); font-weight: 800; margin: 8px 0; line-height: 1.15; }
  .loot-side { font-size: 16px; margin: 6px 0; }
  .loot-pnl { font-family: var(--mono); font-size: 18px; margin: 6px 0 12px; }
  .loot-lines { display: flex; flex-direction: column; gap: 4px; font-family: var(--mono); font-size: 13px; color: var(--cyan); }
  .loot-rcpt { margin-top: 12px; font-size: 12px; color: var(--muted); }
  .chip-compliance { margin-top: 18px; font-family: var(--mono); font-size: 11px; color: #F2B84B; letter-spacing: .06em; }
  .kvline { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; padding: 3px 0; }
  .kvline span:first-child { color: var(--dim); }
  .kvline span:last-child { font-family: var(--mono); }
  .checklist { background: var(--surface-2); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; font-size: 13px; }
  .ck { display: flex; gap: 8px; align-items: flex-start; line-height: 1.4; }
  .ck svg { flex: none; margin-top: 1px; }
  .btn.glow { box-shadow: 0 0 28px rgba(255,79,0,0.35); }
  .acct { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; padding: 12px 16px; border-top: 1px solid var(--line); position: relative; z-index: 1; }
  .acct .label { font-size: 11px; font-family: var(--mono); text-transform: uppercase; letter-spacing: 0.06em; }
  .acct .v { font-family: var(--mono); font-size: 15px; margin-top: 2px; }
  .flash-up { animation: flashUp 0.8s ease-out; } .flash-down { animation: flashDown 0.8s ease-out; }
  @keyframes flashUp { from { background: rgba(255,79,0,0.25); } to { background: transparent; } }
  @keyframes flashDown { from { background: rgba(255,255,255,0.10); } to { background: transparent; } }
  .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%) translateY(20px); opacity: 0; z-index: 60; padding: 12px 18px; border-radius: 14px; background: #1A1410; border: 1px solid #5A2A10; color: var(--bone); font-size: 14px; box-shadow: 0 20px 50px rgba(0,0,0,0.5); transition: all 0.25s ease; pointer-events: none; }
  .toast.show { opacity: 1; transform: translateX(-50%); }
  .need.approval { background: #1C1520; box-shadow: inset 0 0 0 1px #4A3570; }
  .hunt-pool { font-size: var(--fs-title); font-weight: 600; letter-spacing: -0.02em; }
  .mini-row { display: flex; justify-content: space-between; gap: 10px; padding: 9px 0; border-top: 1px solid #1E1D1A; font-size: 14px; }
  @media (max-width: 1320px) { .terminal { grid-template-columns: 260px minmax(0, 1fr); } .term-ticket { grid-column: 1 / -1; } }
  @media (max-width: 860px) { .terminal { grid-template-columns: 1fr; } .term-list { max-height: 320px; } }

  /* ---------- Settings: brain, keys, wallet ---------- */
  .prov-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .prov { text-align: left; padding: 14px 16px; border-radius: 14px; border: 1px solid var(--line); background: var(--bg); color: var(--bone); font-family: inherit; cursor: pointer; display: flex; flex-direction: column; gap: 4px; }
  .prov:hover { border-color: var(--line-2); }
  .prov.on { border: 2px solid var(--action); padding: 13px 15px; background: #1B1410; }
  .prov-n { display: flex; justify-content: space-between; gap: 6px; font-size: var(--fs-body); font-weight: 600; }
  .prov-o { font-size: var(--fs-meta); color: var(--muted); }
  .key-row { display: flex; flex-wrap: wrap; gap: 10px; }
  .key-row input { flex: 1 1 280px; min-width: 0; font-family: var(--mono); }
  .saved-key { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding: 12px 14px; border-radius: 12px; background: var(--bg); border: 1px solid var(--line); }
  .status-line { font-size: var(--fs-meta); color: var(--dim); margin-top: 8px; }
  .status-line:empty { display: none; }
  .status-line.ok { color: var(--gain); } .status-line.bad { color: var(--risk); } .status-line.warn { color: var(--money); } .status-line.info { color: var(--info); }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  /* ---------- Owner notice + legal bar ---------- */
  .notice-scrim { position: fixed; inset: 0; z-index: 70; background: rgba(5,5,5,0.78); backdrop-filter: blur(4px); display: none; align-items: center; justify-content: center; padding: 24px; }
  .notice-scrim.open { display: flex; }
  .notice-card { width: min(640px, 100%); max-height: calc(100vh - 48px); overflow-y: auto; background: #111110; border: 1px solid var(--line-2); border-radius: 24px; padding: 28px; display: flex; flex-direction: column; gap: 14px; box-shadow: 0 30px 90px rgba(0,0,0,0.6); }
  .notice-title { font-size: var(--fs-h3); font-weight: 600; letter-spacing: -0.01em; line-height: 1.2; }
  .notice-lead { font-size: var(--fs-body); color: var(--muted); }
  .notice-item { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 12px; background: var(--surface-2); font-size: var(--fs-meta); color: var(--text-2); line-height: 1.5; cursor: pointer; }
  .notice-item input { width: 18px; height: 18px; margin-top: 2px; flex: none; accent-color: var(--action); }
  .notice-item strong { color: var(--bone); }
  .verdict-foot { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); font-size: var(--fs-meta); color: var(--dim); }
  .legal-bar { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; padding: 14px 4px 4px; border-top: 1px solid var(--line); font-size: var(--fs-meta); color: var(--dim); }
  .legal-bar strong { color: var(--muted); font-weight: 600; }
  .legal-link { background: none; border: none; color: var(--muted); text-decoration: underline; font-size: var(--fs-meta); cursor: pointer; padding: 4px; }
  @media (max-width: 980px) { .prov-grid { grid-template-columns: 1fr; } }
  @media (max-width: 1180px) { .grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); } :root { --fs-display: 30px; --fs-title: 24px; } }
  @media (max-width: 980px) {
    .app { flex-direction: column; padding: 16px; }
    .companion-col { position: static; flex: none; width: 100%; max-height: none; }
    .loop { grid-template-columns: 1fr; gap: 10px; } .loop-arrow { display: none; }
    .grid-3 { grid-template-columns: 1fr; }
    .form-grid-2, .form-grid-3 { grid-template-columns: 1fr; }
  }
  /* ---------- v0.2: talk inside the NAMI window ---------- */
  .nw-ask { display: flex; gap: 8px; padding: 0 14px 12px; }
  .nw-ask input { flex: 1; min-width: 0; height: 44px; border-radius: 12px; border: 1px solid var(--line-2); background: #0B0B0A; color: var(--bone); padding: 0 12px; font: inherit; font-size: 14px; }
  .nw-ask input:focus { outline: 2px solid var(--action); outline-offset: 1px; }
  .nw-send { width: 44px; height: 44px; flex: none; border: 0; border-radius: 12px; background: var(--action); color: #0B0B0A; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
  .nw-send:disabled { opacity: 0.5; cursor: wait; }
  .nw-quick { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 14px; }
  .nw-quick button { font: inherit; font-size: 12px; color: var(--text-2); background: transparent; border: 1px solid var(--line-2); border-radius: 999px; padding: 6px 10px; min-height: 32px; cursor: pointer; }
  .nw-quick button:hover { color: var(--bone); border-color: var(--bone); }
  /* ---------- v0.2: missions ---------- */
  .mission-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; }
  .mission { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 18px; display: flex; flex-direction: column; gap: 12px; }
  .mission.on { border-color: rgba(111,227,156,0.35); }
  .mission-tag { font-family: var(--mono); font-size: 12px; color: var(--action); text-transform: uppercase; letter-spacing: 0.08em; }
  .mission-title { font-size: 18px; font-weight: 600; }
  .mission-meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; font-size: 13px; }
  .mission-meta span { display: block; font-family: var(--mono); font-size: 11px; color: var(--dim); text-transform: uppercase; }
  .mission-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: auto; }
  /* ---------- v0.2: create-your-agent wizard ---------- */
  .wiz-steps { display: flex; gap: 6px; }
  .wiz-steps span { flex: 1; height: 4px; border-radius: 2px; background: var(--line-2); }
  .wiz-steps span.done { background: var(--action); }
  .wiz-choice { display: grid; gap: 10px; }
  .wiz-choice button { font: inherit; text-align: left; color: var(--bone); background: #0E0E0D; border: 2px solid var(--line); border-radius: 14px; padding: 14px 16px; cursor: pointer; display: flex; flex-direction: column; gap: 4px; }
  .wiz-choice button[aria-pressed="true"] { border-color: var(--action); }
  .wiz-choice small { color: var(--text-2); font-size: 13px; }
  /* ---------- v0.2: weekly report ---------- */
  .report-note { font-size: 12px; color: var(--dim); font-family: var(--mono); }

  /* =========================================================================
     NAMI ZERO PROTOCOL x OPERA GX x WEB3 RPG HUD THEME (v0.2.1)
     Flat squared tactical chrome · Neon Orange (#FF4F00) + Electric Cyan (#00F0FF)
     Zero-scroll top HUD nav · Bottom-center RPG Dialogue Box
     ========================================================================= */
  :root {
    --bg: #07070A;
    --surface: #0E0E13;
    --surface-2: #15151D;
    --line: #23232F;
    --line-2: #363649;
    --bone: #F4F3EE;
    --text-2: #D3D3DC;
    --muted: #9292A4;
    --dim: #737386;
    --faint: #555566;
    --action: #FF4F00;
    --cyan: #00F0FF;
    --cyan-bg: rgba(0, 240, 255, 0.10);
    --no: #FF2E88;
    --no-bg: rgba(255, 46, 136, 0.12);
    --gain: #19C38A;
    --gain-bg: rgba(25, 195, 138, 0.12);
    --risk: #FF3355;
    --risk-bg: rgba(255, 51, 85, 0.14);
    --info: #00F0FF;
    --info-bg: rgba(0, 240, 255, 0.10);
    --money: #FFB800;
    --money-bg: rgba(255, 184, 0, 0.12);
    --radius: 0px;
    --sans: "Space Grotesk", "Chakra Petch", "Instrument Sans", system-ui, -apple-system, sans-serif;
  }
  html, body {
    background:
      linear-gradient(rgba(0, 240, 255, 0.025) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255, 79, 0, 0.025) 1px, transparent 1px),
      radial-gradient(900px 460px at 14% 0%, rgba(255, 79, 0, 0.11), transparent 60%),
      radial-gradient(800px 440px at 92% 6%, rgba(0, 240, 255, 0.09), transparent 55%),
      var(--bg);
    background-size: 32px 32px, 32px 32px, 100% 100%, 100% 100%, 100% 100%;
    color: var(--bone);
  }
  /* Top Fixed RPG Game HUD Navigation Bar */
  .hud-topbar {
    position: sticky; top: 0; z-index: 60; height: 50px;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 0 14px;
    background: rgba(8, 8, 12, 0.96);
    border-bottom: 1px solid var(--line);
    box-shadow: 0 1px 0 rgba(255, 79, 0, 0.35), 0 8px 24px rgba(0, 0, 0, 0.65);
    backdrop-filter: blur(10px);
  }
  .hud-brand { display: flex; align-items: center; gap: 8px; flex: none; }
  .hud-logo {
    font-family: var(--mono); font-weight: 800; font-size: 14px; letter-spacing: 0.14em;
    color: var(--bone); padding: 4px 8px; background: var(--action); color: #07070A;
    box-shadow: 0 0 14px rgba(255, 79, 0, 0.45);
  }
  .hud-sub { font-family: var(--mono); font-size: 10px; letter-spacing: 0.14em; color: var(--cyan); text-transform: uppercase; }
  @media (max-width: 1520px) { .hud-sub { display: none; } }
  .hud-nav {
    display: flex; align-items: center; gap: 3px; overflow-x: auto; scrollbar-width: none; flex: 1; justify-content: flex-start; min-width: 0;
  }
  .hud-nav::-webkit-scrollbar { display: none; }
  .hud-nav .nav-btn {
    width: auto !important; min-height: 32px; padding: 0 7px; border-radius: 0 !important; border: 1px solid transparent;
    background: transparent; color: var(--muted); font-family: var(--mono); font-size: 10.5px;
    font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer;
    display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; flex: none;
    transition: border-color .14s, color .14s, background .14s, box-shadow .14s;
  }
  .hud-nav .nav-btn svg { width: 14px; height: 14px; flex: none; }
  .hud-nav .nav-btn:hover { color: var(--cyan); border-color: rgba(0, 240, 255, 0.45); background: rgba(0, 240, 255, 0.06); }
  .hud-nav .nav-btn.active {
    color: #07070A; background: var(--action); border-color: var(--action);
    box-shadow: 0 0 14px rgba(255, 79, 0, 0.45);
  }
  .hud-nav .nav-badge {
    font-size: 9px; padding: 1px 4px; background: rgba(0, 240, 255, 0.18); color: var(--cyan);
  }
  .hud-nav .nav-badge:empty { display: none; }
  .hud-nav .nav-btn.active .nav-badge { background: #07070A; color: var(--action); }
  .hud-right { display: flex; align-items: center; gap: 8px; flex: none; }
  .hud-goal-pill {
    display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; white-space: nowrap;
    border: 1px solid rgba(0, 240, 255, 0.45); background: rgba(0, 240, 255, 0.08);
    color: var(--cyan); font-family: var(--mono); font-size: 11px; font-weight: 700;
    letter-spacing: 0.06em; cursor: pointer; text-transform: uppercase;
  }
  .hud-goal-pill:hover { background: rgba(0, 240, 255, 0.16); box-shadow: 0 0 12px rgba(0, 240, 255, 0.25); }
  .hud-kill {
    min-height: 32px; padding: 0 10px; border: 1px solid var(--risk); background: rgba(255, 51, 85, 0.14);
    color: #FFD0D8; font-family: var(--mono); font-size: 11px; font-weight: 700; letter-spacing: 0.08em;
    text-transform: uppercase; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
  }
  .hud-kill:hover { background: var(--risk); color: #07070A; box-shadow: 0 0 14px rgba(255, 51, 85, 0.5); }

  /* Sharp Flat NAMI Zero Protocol Chrome across ALL controls */
  .card, .tpanel, .nami-window, .need, .verdict-box, .notice-card, .shop-confirm {
    border-radius: 0 !important;
    border-color: var(--line);
    background: rgba(14, 14, 19, 0.94);
    clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
  }
  .card { padding: 16px; }
  .btn, .subtab, .chip, .pill, .mchip, .trow, input, select, textarea, .nw-xp, .nw-ask input, .nw-send, .work-hook, .side-seg, .side-seg button, .quick button, .amount, .nw-lvl {
    border-radius: 0 !important;
  }
  .nw-ver { display: none; }
  .btn {
    min-height: 36px; padding: 0 14px; font-family: var(--mono); font-size: 12px;
    font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em;
    border: 1px solid var(--line-2); transition: border-color .14s, box-shadow .14s, background .14s;
  }
  .btn.accent {
    background: var(--action); border-color: var(--action); color: #07070A;
    box-shadow: 0 0 16px rgba(255, 79, 0, 0.35);
  }
  .btn.accent:hover { box-shadow: 0 0 22px rgba(255, 79, 0, 0.6); filter: brightness(1.06); }
  .btn.secondary { background: #12121A; border-color: var(--line-2); color: var(--bone); }
  .btn.secondary:hover { border-color: var(--cyan); color: var(--cyan); box-shadow: 0 0 12px rgba(0, 240, 255, 0.22); }
  .btn.sm { min-height: 30px; padding: 0 10px; font-size: 11px; }
  .btn.lg { min-height: 42px; padding: 0 18px; font-size: 12px; }
  .seg { border-radius: 0 !important; padding: 2px; background: #07070A; border: 1px solid var(--line-2); }
  .subtab {
    min-height: 28px; padding: 0 11px; font-family: var(--mono); font-size: 11px;
    font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em;
  }
  .subtab.active { background: var(--action); color: #07070A; box-shadow: 0 0 10px rgba(255, 79, 0, 0.35); }
  .subtab:not(.active):hover { color: var(--cyan); }
  .chip {
    min-height: 28px; padding: 0 10px; font-family: var(--mono); font-size: 11px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.06em; background: #101018; border: 1px solid var(--line-2);
  }
  .chip:hover { border-color: var(--cyan); color: var(--cyan); }
  .chip.active { background: rgba(255, 79, 0, 0.2); border-color: var(--action); color: var(--action); box-shadow: inset 0 0 10px rgba(255, 79, 0, 0.25); }
  .pill { padding: 3px 9px; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; }
  .eyebrow { color: var(--cyan); letter-spacing: 0.14em; font-weight: 700; }
  .view-title { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; text-transform: uppercase; margin-top: 2px; }
  .pax-strip {
    border-radius: 0 !important; border: 1px solid rgba(255, 79, 0, 0.45); border-left: 3px solid var(--action);
    background: linear-gradient(90deg, rgba(255, 79, 0, 0.12), rgba(0, 240, 255, 0.05));
    padding: 7px 12px;
  }
  .pax-attr { color: var(--cyan); font-family: var(--mono); font-size: 11px; }
  .venue-tag.predictasiax { color: var(--action); font-weight: 700; }
  .trow { border-bottom: 1px solid var(--line); }
  .trow.active { background: rgba(255, 79, 0, 0.12) !important; border-left: 3px solid var(--action); }
  .trow:hover { background: rgba(0, 240, 255, 0.06); }
  .term-price { color: var(--cyan) !important; text-shadow: 0 0 12px rgba(0, 240, 255, 0.35); }
  .side-seg button[data-side="yes"].active, .side-seg button[data-side="long"].active {
    background: rgba(0, 240, 255, 0.16); border: 1px solid var(--cyan); color: var(--cyan);
    box-shadow: 0 0 18px rgba(0, 240, 255, 0.28), inset 0 0 14px rgba(0, 240, 255, 0.14);
  }
  .side-seg button[data-side="no"].active {
    background: var(--no-bg); border: 1px solid var(--no); color: var(--no);
    box-shadow: 0 0 18px rgba(255, 46, 136, 0.28), inset 0 0 14px rgba(255, 46, 136, 0.14);
  }

  /* Oracle Run P0: Tug-of-War, Buffs/Debuffs, Hold-to-Seal, Timeline & Streamer Mode */
  .tug-bar {
    position: relative; height: 26px; display: flex; border: 1px solid var(--line-2); overflow: hidden;
    background: #08080D; font-family: var(--mono); font-size: 11px; font-weight: 800; letter-spacing: 0.06em;
  }
  .tug-bar.lg { height: 42px; font-size: 15px; margin: 10px 16px 0; border-color: rgba(0, 240, 255, 0.32); }
  .tug-yes-fill {
    background: linear-gradient(90deg, rgba(0, 240, 255, 0.14), rgba(0, 240, 255, 0.45));
    height: 100%; transition: width .45s ease;
  }
  .tug-no-fill {
    flex: 1; background: linear-gradient(90deg, rgba(255, 46, 136, 0.45), rgba(255, 46, 136, 0.14));
    height: 100%;
  }
  .tug-labels {
    position: absolute; inset: 0; z-index: 3; display: flex; align-items: center; justify-content: space-between;
    padding: 0 10px; pointer-events: none;
  }
  .tug-bar.lg .tug-labels { padding: 0 14px; }
  .tug-yes-lbl { color: #C8FCFF; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9); }
  .tug-no-lbl { color: #FFD2E7; text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9); }
  .tug-spark {
    position: absolute; top: -2px; bottom: -2px; width: 3px; z-index: 2; background: #FFFFFF;
    box-shadow: 0 0 10px #FFFFFF, 0 0 18px var(--action); transition: left .45s ease; pointer-events: none;
  }
  .buff-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 6px 0 8px; }
  .buff-chip {
    font-family: var(--mono); font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
    padding: 4px 8px; border: 1px solid var(--line-2); background: #0C0C14;
  }
  .buff-chip.allow { border-color: rgba(25, 195, 138, 0.65); color: var(--gain); background: rgba(25, 195, 138, 0.08); }
  .buff-chip.warn { border-color: rgba(255, 184, 0, 0.65); color: var(--money); background: rgba(255, 184, 0, 0.08); }
  .buff-chip.block { border-color: rgba(255, 51, 85, 0.7); color: var(--risk); background: rgba(255, 51, 85, 0.12); }
  .buff-chip.info { border-color: rgba(0, 240, 255, 0.55); color: var(--cyan); background: rgba(0, 240, 255, 0.08); }

  .hold-seal-btn {
    position: relative; width: 100%; min-height: 48px; overflow: hidden; user-select: none;
    background: var(--action); border: 1px solid var(--action); color: #07070A;
    font-family: var(--mono); font-size: 12.5px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase;
    cursor: pointer; box-shadow: 0 0 18px rgba(255, 79, 0, 0.42); transition: filter .15s;
  }
  .hold-seal-btn:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
  .hold-seal-fill {
    position: absolute; left: 0; top: 0; bottom: 0; width: 0%;
    background: rgba(255, 255, 255, 0.38); pointer-events: none;
  }
  .hold-seal-btn.sealed { background: var(--cyan); border-color: var(--cyan); box-shadow: 0 0 22px rgba(0, 240, 255, 0.5); }
  .hold-seal-btn span { position: relative; z-index: 1; }

  .order-tl { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; margin-top: 4px; }
  .order-tl-step {
    padding: 6px 3px; text-align: center; border: 1px solid var(--line-2); background: #0A0A10;
    font-family: var(--mono); font-size: 9.5px; font-weight: 700; letter-spacing: 0.05em; color: var(--muted);
  }
  .order-tl-step.done { border-color: var(--cyan); color: var(--cyan); background: rgba(0, 240, 255, 0.08); }
  .order-tl-step.now { border-color: var(--action); background: var(--action); color: #07070A; }
  .order-tl-step.fail, .vt-step.fail { border-color: rgba(255, 51, 85, 0.7); color: var(--risk); background: rgba(255, 51, 85, 0.1); }

  /* Streamer Mode (Kick & X Live) */
  .hud-stream-btn {
    min-height: 30px; padding: 0 10px; border: 1px solid var(--line-2); background: #0E0E15; white-space: nowrap;
    color: var(--muted); font-family: var(--mono); font-size: 10.5px; font-weight: 700;
    letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
  }
  #view-investigate[data-play-mode="gameplay"][data-stage="4"] .ticket { padding: 12px 14px; gap: 8px; }
  #view-investigate[data-play-mode="gameplay"][data-stage="4"] .ticket .checklist { gap: 4px; font-size: 12px; }
  #view-investigate[data-play-mode="gameplay"][data-stage="4"] .term-ticket .acct { padding: 10px 14px; }
  .hud-stream-btn:hover { border-color: var(--no); color: var(--no); }
  body.streamer-mode .hud-stream-btn { border-color: var(--no); background: var(--no-bg); color: var(--no); box-shadow: 0 0 12px rgba(255, 46, 136, 0.3); }
  body.streamer-mode #acctCash,
  body.streamer-mode #acctEq,
  body.streamer-mode #acctPnl,
  body.streamer-mode #acctPill,
  body.streamer-mode .nw-xp-num { filter: blur(6px); user-select: none; }
  body.streamer-mode .rpg-text { font-size: 16.5px; line-height: 1.5; max-height: 82px; color: #FFFFFF; }
  .stream-live-pill { display: none; font-family: var(--mono); font-size: 10px; font-weight: 800; letter-spacing: 0.1em; padding: 2px 7px; background: var(--no); color: #07070A; }
  body.streamer-mode .stream-live-pill { display: inline-block; }

  /* NAMI Character Portrait Frame (NAMI Zero vertical katakana + neon accents) */
  .nami-window {
    border: 1px solid rgba(255, 79, 0, 0.55) !important;
    box-shadow: 0 0 24px rgba(255, 79, 0, 0.14), inset 0 0 0 1px rgba(0, 240, 255, 0.12);
  }
  .nw-stage { height: clamp(270px, 44vh, 380px); border-bottom: 2px solid var(--action); }
  .nw-kana {
    position: absolute; left: 0; top: 0; bottom: 0; width: 24px; z-index: 4;
    background: rgba(7, 7, 10, 0.88); border-right: 1px solid rgba(255, 79, 0, 0.6);
    display: flex; flex-direction: column; align-items: center; justify-content: space-between; padding: 10px 0;
    font-family: var(--mono); font-size: 10px; font-weight: 700; color: var(--bone); pointer-events: none;
  }
  .nw-kana span { writing-mode: vertical-rl; letter-spacing: 0.16em; }
  .nw-kana i { width: 4px; height: 42px; background: var(--action); box-shadow: 0 0 8px var(--action); display: block; }
  .nw-lvl { background: var(--cyan); color: #07070A; border-radius: 0; }
  .nw-xp-bar > div { background: linear-gradient(90deg, var(--action), var(--cyan)); }

  /* Full-Viewport Game HUD Layout on Desktop (NO page scrolling to reach menus!) */
  .app { padding: 12px 16px 152px; gap: 16px; max-width: 1920px; }
  .companion-col { flex: 0 0 278px; top: 62px; max-height: calc(100vh - 76px); gap: 10px; }
  main { gap: 12px; }
  .topbar { padding: 6px 10px; background: rgba(14, 14, 19, 0.88); border: 1px solid var(--line); }
  .view { gap: 12px; }
  .terminal { gap: 12px; }
  .term-list { max-height: 460px; }
  .chart-wrap {
    height: 230px; position: relative;
    background:
      linear-gradient(180deg, rgba(0, 240, 255, 0.04) 0%, rgba(7, 7, 12, 0.92) 100%),
      repeating-linear-gradient(0deg, rgba(0, 240, 255, 0.025) 0px, rgba(0, 240, 255, 0.025) 1px, transparent 1px, transparent 4px);
    border-top: 1px solid rgba(0, 240, 255, 0.18);
    border-bottom: 1px solid rgba(255, 79, 0, 0.22);
  }
  @media (min-width: 1120px) {
    .nw-bubble { display: none !important; }
    .nw-ask, .nw-quick, .rail-footer, .topbar, .work-hook, .legal-bar { display: none !important; }
  }
  .sidebar-mission {
    padding: 11px 12px; background: rgba(14, 14, 20, 0.94); border: 1px solid var(--line);
    border-left: 3px solid var(--cyan); clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 0 100%);
    cursor: pointer;
  }
  .sidebar-mission:hover { border-color: var(--cyan); }
  .sidebar-compliance {
    font-family: var(--mono); font-size: 9.5px; letter-spacing: 0.1em; color: var(--money);
    border: 1px solid rgba(255, 184, 0, 0.45); background: rgba(255, 184, 0, 0.06);
    padding: 5px 8px; text-align: center; text-transform: uppercase;
  }

  /* Compact System Dropdown inside Top HUD */
  .hud-sys-wrap { position: relative; display: inline-flex; align-items: center; }
  .hud-sys-menu {
    display: none; position: absolute; top: calc(100% + 6px); right: 0; min-width: 190px; z-index: 90;
    background: rgba(10, 10, 16, 0.98); border: 1px solid rgba(0, 240, 255, 0.45);
    border-top: 2px solid var(--action); padding: 6px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.8), 0 0 18px rgba(0, 240, 255, 0.14);
    flex-direction: column; gap: 3px;
  }
  .hud-sys-wrap.open .hud-sys-menu { display: flex; }
  .hud-sys-menu .nav-btn { width: 100% !important; justify-content: space-between; padding: 6px 10px !important; }

  /* SCREEN 1: HUB (World Map + Hot Quests — 1:1 with Mockup 01) */
  .gp-hub { display: grid; grid-template-columns: 1fr 370px; gap: 14px; align-items: stretch; min-height: 540px; }
  @media (max-width: 1200px) { .gp-hub { grid-template-columns: 1fr; } }
  .asia-map-panel {
    position: relative; overflow: hidden; padding: 14px 16px 146px; min-height: 540px;
    background: radial-gradient(circle at 55% 42%, rgba(0, 240, 255, 0.08), transparent 62%), rgba(12, 12, 18, 0.95);
    border: 1px solid var(--line); clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%);
    display: flex; flex-direction: column;
  }
  .asia-map-stage {
    position: relative; width: 100%; max-width: 780px; aspect-ratio: 800 / 460; margin: 4px auto 0; flex: none;
  }
  .asia-map-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .asia-map-svg path[data-country] {
    fill: rgba(0, 240, 255, 0.055); stroke: rgba(0, 240, 255, 0.42); stroke-width: 0.95;
    transition: fill .2s, stroke .2s;
  }
  .map-node {
    position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 5px;
    background: none; border: 0; cursor: pointer; z-index: 4; padding: 4px;
  }
  .map-dot {
    width: 12px; height: 12px; background: var(--action);
    box-shadow: 0 0 0 5px rgba(255, 79, 0, 0.18), 0 0 18px var(--action);
    animation: gpPulse 2.2s infinite;
  }
  .map-node.c .map-dot { background: var(--cyan); box-shadow: 0 0 0 5px rgba(0, 240, 255, 0.16), 0 0 18px var(--cyan); }
  .map-node .map-dot { border-radius: 50%; background: var(--cyan); box-shadow: 0 0 0 4px rgba(0, 240, 255, 0.14), 0 0 0 9px rgba(0, 240, 255, 0.07), 0 0 18px var(--cyan); }
  .map-node.hot .map-dot { width: 16px; height: 16px; box-shadow: 0 0 0 6px rgba(0, 240, 255, 0.16), 0 0 0 14px rgba(0, 240, 255, 0.08), 0 0 0 22px rgba(0, 240, 255, 0.04), 0 0 26px var(--cyan); }
  .map-node.empty { opacity: 0.42; }
  .map-node.empty .map-dot { background: var(--muted); box-shadow: none; animation: none; }
  @media (prefers-reduced-motion: reduce) { .map-dot { animation: none; } }
  @keyframes gpPulse { 50% { transform: scale(1.22); } }
  .map-tag {
    font-family: var(--mono); font-size: 9.5px; font-weight: 700; letter-spacing: 0.1em;
    background: rgba(7, 7, 10, 0.92); border: 1px solid var(--line-2); color: var(--bone);
    padding: 3px 7px; white-space: nowrap; text-transform: uppercase;
  }
  .map-tag em { font-style: normal; color: var(--cyan); margin-left: 5px; }
  .map-node:hover .map-tag, .map-node.active .map-tag { border-color: var(--action); color: var(--action); box-shadow: 0 0 12px rgba(255, 79, 0, 0.3); }
  .hot-quests-col { display: flex; flex-direction: column; gap: 10px; }
  .gp-radar-grid { display: flex; flex-direction: column; gap: 10px; }
  .gp-target-card {
    display: flex; flex-direction: column; gap: 8px; padding: 12px 14px;
    background: rgba(13, 13, 20, 0.95); border: 1px solid var(--line); border-top: 2px solid rgba(0, 240, 255, 0.35);
    clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%);
    cursor: pointer; text-align: left; transition: border-color .15s, transform .14s;
  }
  .gp-target-card:hover { border-color: var(--action); border-top-color: var(--action); transform: translateY(-2px); box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55); }
  .gp-target-card.selected { border-color: var(--cyan); box-shadow: 0 0 14px rgba(0, 240, 255, 0.18); }
  .gp-tc-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .gp-tc-tag { font-family: var(--mono); font-size: 10px; font-weight: 700; letter-spacing: 0.12em; color: var(--action); text-transform: uppercase; }
  .gp-tc-title { font-size: 13.5px; font-weight: 700; line-height: 1.32; color: var(--bone); }
  .gp-tc-foot { display: flex; align-items: center; justify-content: space-between; font-family: var(--mono); font-size: 10.5px; color: var(--muted); }

  /* SCREEN 3: LIVE / LOOT OVERLAY (1:1 with p3-live-loot.png & Mockup 03) */
  .gp-live-stage { display: none; grid-template-columns: 245px 1fr 285px; gap: 14px; align-items: stretch; min-height: 500px; }
  @media (max-width: 1200px) { .gp-live-stage { grid-template-columns: 1fr; } }
  .vt-panel, .loot-panel, .crowd-panel {
    background: rgba(14, 14, 20, 0.95); border: 1px solid var(--line); padding: 14px;
    clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 0 100%);
    display: flex; flex-direction: column; gap: 9px;
  }
  .vt-step {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px;
    border: 1px solid var(--line-2); background: #0A0A10; font-family: var(--mono); font-size: 11px; font-weight: 700; color: var(--muted);
  }
  .vt-step b { width: 18px; height: 18px; display: grid; place-items: center; border: 1px solid var(--line-2); font-size: 10px; }
  .vt-step.done { border-color: rgba(0, 240, 255, 0.5); color: var(--cyan); }
  .vt-step.done b { border-color: var(--cyan); color: var(--cyan); }
  .vt-step.now { border-color: var(--action); background: rgba(255, 79, 0, 0.12); color: var(--bone); }
  .vt-step.now b { background: var(--action); border-color: var(--action); color: #07070A; }
  .loot-panel {
    position: relative; overflow: hidden; align-items: center; justify-content: center; text-align: center; gap: 12px;
    background: radial-gradient(circle at 50% 38%, rgba(255, 79, 0, 0.20), transparent 55%), radial-gradient(circle at 50% 70%, rgba(0, 240, 255, 0.14), transparent 60%), rgba(14, 14, 20, 0.96);
  }
  .loot-rays {
    position: absolute; inset: -40%; pointer-events: none;
    background: conic-gradient(from 0deg, transparent 0 12deg, rgba(255, 79, 0, 0.06) 12deg 22deg, transparent 22deg 44deg, rgba(0, 240, 255, 0.05) 44deg 54deg, transparent 54deg 74deg);
    animation: lootSpin 22s linear infinite;
  }
  @keyframes lootSpin { to { transform: rotate(360deg); } }
  .loot-big { font-size: 38px; font-weight: 900; letter-spacing: 0.04em; text-transform: uppercase; text-shadow: 0 0 22px rgba(255, 79, 0, 0.55); position: relative; }
  .loot-badge { font-family: var(--mono); font-size: 20px; font-weight: 800; color: var(--cyan); border: 1px solid var(--cyan); padding: 6px 16px; box-shadow: 0 0 16px rgba(0, 240, 255, 0.28); position: relative; }
  .loot-pnl { font-family: var(--mono); font-size: 34px; font-weight: 800; color: var(--gain); position: relative; }
  .loot-rcpt { font-family: var(--mono); font-size: 11px; color: var(--muted); border: 1px dashed var(--line-2); padding: 6px 10px; position: relative; }
  .live-pill {
    display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
    background: #E5102F; color: #FFFFFF; font-family: var(--mono); font-size: 10.5px; font-weight: 800; padding: 3px 9px;
  }
  .live-pill i { width: 7px; height: 7px; border-radius: 50%; background: #FFFFFF; animation: gpPulse 1s infinite; }
  .crowd-chat { display: flex; flex-direction: column; gap: 6px; font-size: 11.5px; }
  .live-scenes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
  .live-scenes .btn { padding-left: 4px; padding-right: 4px; font-size: 10.5px; }
  .live-scenes .btn.on { border-color: var(--action); color: var(--action); }
  #kickChannel { background: #09090F; color: var(--bone); border: 1px solid var(--line-2); padding: 6px 8px; font: 12px var(--mono); }
  #kickChannel:focus { outline: 1px solid var(--cyan); }
  .live-url { display: flex; gap: 4px; align-items: center; min-width: 0; }
  .live-url code { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; color: var(--muted); background: #09090F; padding: 6px 8px; }
  .live-pill.on { color: var(--yes); border-color: var(--yes); }
  .crowd-chat p { margin: 0; background: #09090F; border-left: 2px solid var(--line-2); padding: 5px 8px; }
  .crowd-chat p b { font-family: var(--mono); font-size: 10.5px; color: var(--cyan); margin-right: 6px; }
  .crowd-chat p.no b { color: var(--no); }

  /* Gameplay Mode Visibility Rules (3 Clean Screens: 1=Hub, 2=Battle+Ticket, 3=Live/Loot) */
  #view-investigate[data-play-mode="gameplay"] .pro-only { display: none !important; }
  #view-investigate[data-play-mode="pro"] .gp-only { display: none !important; }

  #view-investigate[data-play-mode="gameplay"][data-stage="1"] .terminal { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="1"] #gpBriefing { display: grid; }

  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #gpBriefing { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .terminal { display: grid; grid-template-columns: 1fr 370px !important; gap: 14px; align-items: start; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termListPanel { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termMainPanel { display: flex; flex-direction: column; margin-bottom: 132px; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termTicketPanel { display: flex; flex-direction: column; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .chart-wrap { height: 225px !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .term-check { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #paxDetailPanel:not(.gp-open) { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #gpReceiptPanel,
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .term-ticket .acct { display: none !important; }

  #view-investigate[data-play-mode="gameplay"][data-stage="3"] #gpBriefing,
  #view-investigate[data-play-mode="gameplay"][data-stage="3"] .terminal { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="3"] #gpLiveStage { display: grid !important; margin-bottom: 130px; }

  #view-investigate[data-play-mode="pro"] #gpLiveStage,
  #view-investigate[data-play-mode="pro"] #gpReceiptPanel { display: none !important; }

  /* Bottom-Center RPG Visual-Novel Dialogue Box (nests in center column on Hub/Battle, full-width on Live!) */
  .rpg-dock {
    position: fixed; left: 310px; right: 16px; bottom: 28px; z-index: 55;
    background: rgba(9, 9, 14, 0.97);
    border: 1px solid rgba(0, 240, 255, 0.45);
    border-top: 2px solid var(--action);
    box-shadow: 0 -6px 32px rgba(0, 0, 0, 0.72), 0 0 20px rgba(255, 79, 0, 0.16);
    backdrop-filter: blur(12px);
    clip-path: polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 0 100%);
    padding: 10px 14px;
    display: grid; grid-template-columns: 1fr 228px; gap: 12px; align-items: stretch;
  }
  body.gp-center-dock .rpg-dock { right: 400px; }
  @media (max-width: 1199px) { body.gp-center-dock .rpg-dock { right: 16px; } }
  @media (max-width: 1119px) { .rpg-dock { left: 10px; right: 10px; grid-template-columns: 1fr; } }
  .rpg-left { display: flex; flex-direction: column; justify-content: space-between; gap: 6px; min-width: 0; }
  .rpg-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: nowrap; }
  .rpg-speaker { display: inline-flex; align-items: center; gap: 7px; min-width: 0; flex: 1; overflow: hidden; }
  .rpg-nameplate {
    font-family: var(--mono); font-size: 11px; font-weight: 800; letter-spacing: 0.14em;
    background: var(--action); color: #07070A; padding: 2px 8px; text-transform: uppercase; flex: none;
  }
  .rpg-tag {
    font-family: var(--mono); font-size: 10px; letter-spacing: 0.1em; color: var(--cyan);
    border: 1px solid rgba(0, 240, 255, 0.4); padding: 1px 6px; text-transform: uppercase; flex: none;
  }
  .rpg-context { font-family: var(--mono); font-size: 10.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .rpg-text {
    font-size: 14px; line-height: 1.42; color: var(--bone);
    max-height: 54px; overflow-y: auto; white-space: pre-wrap; scrollbar-width: thin;
  }
  .rpg-text::after { content: "▌"; color: var(--action); margin-left: 2px; animation: rpgBlink 1s steps(1) infinite; }
  @keyframes rpgBlink { 50% { opacity: 0; } }
  .rpg-dock.expanded .rpg-text { max-height: 180px; }
  .rpg-actions { display: flex; flex-direction: column; gap: 5px; justify-content: center; }
  .rpg-choice {
    min-height: 29px; padding: 4px 10px; border: 1px solid var(--line-2); background: #14141E;
    color: var(--bone); font-family: var(--mono); font-size: 10.5px; font-weight: 700;
    letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer; text-align: left;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .rpg-choice:first-child { background: var(--action); border-color: var(--action); color: #07070A; box-shadow: 0 0 12px rgba(255, 79, 0, 0.35); }
  .rpg-choice:first-child b { color: #07070A; }
  .rpg-choice b { color: var(--cyan); margin-right: 5px; }
  .rpg-choice:hover { border-color: var(--cyan); color: var(--cyan); }
  .rpg-choice:first-child:hover { color: #07070A; filter: brightness(1.08); }
  .rpg-form { display: flex; align-items: center; gap: 6px; }
  .rpg-form input {
    flex: 1; min-height: 26px; height: 26px; padding: 0 8px; font-size: 11.5px; font-family: var(--mono);
    background: #07070A; border: 1px solid var(--line); color: var(--bone);
  }
  .rpg-form input:focus { outline: none; border-color: var(--cyan); }
  .oracle-footer-bar {
    position: fixed; left: 16px; right: 16px; bottom: 4px; z-index: 50;
    display: flex; align-items: center; justify-content: space-between;
    font-family: var(--mono); font-size: 10px; letter-spacing: 0.08em; color: var(--muted); pointer-events: none;
  }
  @media (max-width: 1119px) { .oracle-footer-bar { display: none; } }

  /* Tactical Goals Grid */
  .goal-presets { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
  .goal-bar-wrap { height: 12px; background: #07070A; border: 1px solid var(--line-2); overflow: hidden; margin: 10px 0; }
  .goal-bar-fill { height: 100%; width: 0%; background: linear-gradient(90deg, var(--action), var(--cyan)); box-shadow: 0 0 12px rgba(0, 240, 255, 0.45); transition: width .4s ease; }
  .goal-cand { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line); }
  .toast { bottom: 188px !important; border-radius: 0 !important; border: 1px solid var(--cyan) !important; background: rgba(9, 9, 14, 0.96) !important; font-family: var(--mono); font-size: 12px; }

  /* ═══════════ ORACLE RUN SHELL · direction screens (dir-hub / dir-battle / dir-live) ═══════════ */
  :root { --or-cut: 16px; --or-line: rgba(120, 170, 195, 0.22); --or-line-hi: rgba(120, 170, 195, 0.45); --or-panel: rgba(9, 12, 17, 0.92); --or-cyan: #00E5FF; --or-pink: #FF2E88; --or-top: 64px; --or-left: 300px; --or-right: 330px; --or-gap: 22px; --or-dock: 132px; }
  body { background: #07090D radial-gradient(ellipse at 50% 0%, rgba(0, 229, 255, 0.05), transparent 60%); }
  body::before { content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 0; background-image: linear-gradient(rgba(120,170,195,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(120,170,195,0.05) 1px, transparent 1px); background-size: 48px 48px; }

  /* top bar */
  .or-top.hud-topbar { height: var(--or-top); padding: 0 28px; background: rgba(7, 9, 13, 0.94); border-bottom: 1px solid var(--or-line); box-shadow: none; }
  .or-top .hud-brand { gap: 10px; }
  .or-top .or-mark { width: 30px; height: 30px; color: var(--action); filter: drop-shadow(0 0 8px rgba(255,79,0,0.5)); }
  .or-top .hud-logo { background: none; box-shadow: none; color: var(--action); font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 24px; font-weight: 800; letter-spacing: 0.02em; padding: 0; text-shadow: 0 0 18px rgba(255,79,0,0.35); }
  .or-top .hud-sub { display: none; }
  .or-top .hud-nav { gap: 0; margin-left: 26px; padding-left: 26px; border-left: 1px solid var(--or-line); height: 32px; flex: 1; }
  .or-top .hud-nav .nav-btn { height: var(--or-top); min-height: var(--or-top); padding: 0 18px; border: 0 !important; background: transparent !important; box-shadow: none !important; color: #9BA3AE; font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 16px; font-weight: 600; letter-spacing: 0.06em; position: relative; }
  .or-top .hud-nav .nav-btn + .nav-btn::before { content: ''; position: absolute; left: 0; top: 50%; height: 18px; margin-top: -9px; width: 1px; background: var(--or-line-hi); }
  .or-top .hud-nav .nav-btn:hover { color: var(--bone); }
  .or-top .hud-nav .nav-btn.active { color: var(--action) !important; }
  .or-top .hud-nav .nav-btn.active::after { content: ''; position: absolute; left: 14px; right: 14px; bottom: 0; height: 3px; background: var(--action); box-shadow: 0 0 12px var(--action); }
  .or-top .hud-nav .nav-badge { background: rgba(255,79,0,0.15); color: var(--action); font-family: var(--mono); }
  .or-top .or-nav-live { display: none !important; }
  body.streamer-mode .or-top .or-nav-live { display: inline-flex !important; }
  .or-top .hud-right { gap: 12px; }
  .or-lv, .or-streak, .or-toggle.hud-stream-btn { height: 38px; display: inline-flex; align-items: center; gap: 10px; padding: 0 14px; border: 1px solid var(--or-line-hi); background: rgba(12, 16, 22, 0.9); color: var(--bone); font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: 0.08em; border-radius: 4px; cursor: pointer; }
  .or-lv b { color: var(--bone); }
  .or-lv, .or-streak, .or-toggle.hud-stream-btn, .or-lv > span { white-space: nowrap; }
  .or-top .hud-kill { color: var(--risk) !important; background: transparent !important; border: 1px solid rgba(255,90,90,0.4) !important; }
  .or-lv-bar { display: inline-flex; gap: 2px; }
  .or-lv-bar i { width: 7px; height: 14px; background: rgba(255,79,0,0.18); transform: skewX(-18deg); }
  .or-lv-bar i.on { background: var(--action); box-shadow: 0 0 6px rgba(255,79,0,0.6); }
  .or-streak { color: var(--action); cursor: default; }
  .or-streak svg { width: 16px; height: 16px; }
  .or-toggle.hud-stream-btn { border-color: var(--action) !important; color: var(--bone) !important; background: rgba(255,79,0,0.08) !important; box-shadow: 0 0 16px rgba(255,79,0,0.18) !important; }
  .or-toggle i { width: 30px; height: 16px; border-radius: 9px; background: #2A2F38; position: relative; flex: none; }
  .or-toggle i::after { content: ''; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: #9BA3AE; transition: left .15s, background .15s; }
  body.streamer-mode .or-toggle i { background: var(--action); }
  body.streamer-mode .or-toggle i::after { left: 16px; background: #fff; }
  .or-toggle .or-on, .or-toggle .or-off { color: var(--action); }
  .or-toggle .or-on { display: none; }
  body.streamer-mode .or-toggle .or-on { display: inline; }
  body.streamer-mode .or-toggle .or-off { display: none; }
  .or-top .hud-sys-wrap #hudSysBtn { height: 38px; min-height: 38px; width: 38px; padding: 0; font-size: 16px; border-radius: 4px; }
  .or-top .hud-sys-menu .hud-goal-pill { width: 100%; text-align: left; margin-bottom: 4px; }
  .or-top .hud-kill { height: 38px; padding: 0 12px; border-radius: 4px; font-size: 11px; }
  .or-status { position: fixed; top: var(--or-top); right: 28px; z-index: 59; display: flex; align-items: center; gap: 10px; padding: 6px 14px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.06em; color: #9BA3AE; background: rgba(7,9,13,0.9); border: 1px solid var(--or-line); border-top: 0; clip-path: polygon(10px 0, 100% 0, 100% 100%, 0 100%, 0 10px); }
  .or-status svg { width: 13px; height: 13px; }
  .or-status .or-sig { width: 10px; height: 10px; background: linear-gradient(90deg, var(--gain) 0 2px, transparent 2px 4px, var(--gain) 4px 6px, transparent 6px 8px, var(--gain) 8px 10px); clip-path: polygon(0 100%, 100% 0, 100% 100%); }
  .or-status #orLatency { color: var(--gain); }

  /* frame: NAMI column, stage, side column */
  .app { padding: 26px 28px 0 !important; gap: var(--or-gap) !important; max-width: none !important; position: relative; z-index: 1; }
  .companion-col { flex: 0 0 var(--or-left) !important; top: calc(var(--or-top) + 26px) !important; height: calc(100vh - var(--or-top) - 26px - 40px); max-height: none !important; overflow: visible !important; }
  .companion-col > :not(.nami-window) { display: none !important; }
  .nami-window { height: 100%; display: flex; flex-direction: column; border: 1px solid var(--or-line-hi) !important; border-radius: 0 !important; background: linear-gradient(180deg, rgba(12,18,24,0.9), rgba(7,9,13,0.96)) !important; box-shadow: none !important; clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%); position: relative; overflow: hidden; }
  .nami-window::after { content: ''; position: absolute; top: 10px; right: -5px; width: 31px; height: 1px; background: var(--or-line-hi); transform: rotate(45deg); }
  .nami-window .nw-bar, .nami-window .nw-foot, .nami-window .nw-ask, .nami-window .nw-quick { display: none !important; }
  .nami-window .nw-stage { flex: 1; height: auto !important; min-height: 0; background: transparent !important; border: 0 !important; }
  .nami-window .nw-stage > canvas, .nami-window .nw-stage > img.fallback, .nami-window .nw-stage iframe.nw-godot { display: none !important; }
  .or-bust { position: absolute; left: 50%; bottom: 0; height: 96%; width: auto; max-width: none; transform: translateX(-46%); z-index: 1; object-fit: contain; object-position: bottom; filter: drop-shadow(0 0 30px rgba(0,0,0,0.6)); pointer-events: none; }
  .nami-window[data-mood="earned"] .or-bust, .nami-window[data-mood="found"] .or-bust { filter: drop-shadow(0 0 24px rgba(255,79,0,0.35)); }
  .nami-window .nw-kana { left: 0; top: auto; bottom: 0; height: 58%; z-index: 3; writing-mode: vertical-rl; transform: rotate(180deg); background: rgba(7,9,13,0.85); border-right: 1px solid var(--or-line); padding: 14px 8px; font-size: 22px; letter-spacing: 0.08em; color: var(--bone); }
  .nami-window .nw-kana span + i, .nami-window .nw-kana span:last-child { display: none; }
  .nami-window .nw-bubble { z-index: 4; }
  .or-sys { position: relative; z-index: 3; margin: 0 0 0 48px; padding: 12px 14px 14px; border-top: 1px solid var(--or-line); border-left: 1px solid var(--or-line); background: rgba(7,9,13,0.9); font-family: var(--mono); font-size: 11px; letter-spacing: 0.06em; color: #9BA3AE; }
  .or-sys-head { color: #C9CED6; margin-bottom: 8px; }
  .or-sys-row { display: flex; justify-content: space-between; margin-top: 6px; }
  .or-sys-row b { color: var(--bone); font-weight: 600; }
  .or-sys-bar { height: 3px; background: #1C222B; margin-top: 4px; }
  .or-sys-bar i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #8FA1B5, var(--bone)); }
  .or-sys-limits { margin-top: 10px; width: 100%; height: 26px; border: 1px solid var(--or-line); background: transparent; color: var(--cyan); font-family: var(--mono); font-size: 10.5px; letter-spacing: 0.08em; cursor: pointer; text-align: left; padding: 0 8px; }
  .or-sys-limits:hover { border-color: var(--cyan); }
  main { position: relative; }
  main > .topbar { display: none !important; }
  main > .legal-bar { display: none !important; }
  .or-panel-cut { clip-path: polygon(0 0, calc(100% - var(--or-cut)) 0, 100% var(--or-cut), 100% 100%, 0 100%); }

  /* dialogue box: inside the stage column, under the stage */
  .rpg-dock { left: calc(28px + var(--or-left) + var(--or-gap)) !important; right: calc(28px + var(--or-right) + var(--or-gap)) !important; bottom: 40px !important; min-height: 0; padding: 22px 22px 20px !important; background: rgba(9, 9, 13, 0.97) !important; border: 1.5px solid var(--action) !important; border-top-width: 1.5px !important; box-shadow: 0 0 0 1px rgba(255,79,0,0.12), 0 0 26px rgba(255,79,0,0.12) !important; grid-template-columns: 1fr 210px !important; gap: 24px !important; }
  body:has(.view.active:not(#view-investigate)) .rpg-dock { right: 28px !important; }
  .rpg-dock { overflow: visible !important; clip-path: none !important; }
  .rpg-dock .rpg-left { overflow: visible !important; position: static !important; }
  .rpg-dock .rpg-head { position: absolute; top: -14px; left: 20px; z-index: 2; overflow: visible; }
  .nami-window .fx-bang, .nami-window .fx-lines, .nami-window .fx-vignette, .nami-window .nw-badge { display: none !important; }
  .rpg-dock .rpg-nameplate { background: var(--action); color: #0B0B0F; font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 13px; font-weight: 700; padding: 4px 12px; letter-spacing: 0.04em; }
  .rpg-dock .rpg-tag, .rpg-dock .rpg-context, .rpg-dock #rpgExpandBtn, .rpg-dock .stream-live-pill { display: none !important; }
  .rpg-dock .rpg-text { font-family: var(--mono) !important; font-size: 15px !important; line-height: 1.55 !important; color: var(--bone) !important; max-height: 72px; margin-top: 4px; }
  .rpg-dock .rpg-form { margin-top: 8px; }
  .rpg-dock .rpg-form input { background: transparent; border: 0; border-bottom: 1px solid var(--or-line); font-family: var(--mono); font-size: 12px; }
  .rpg-dock .rpg-actions { gap: 8px; }
  .rpg-dock .rpg-choice { min-height: 32px; border: 1px solid #3A414C; background: transparent; font-size: 12px; letter-spacing: 0.08em; padding: 0 12px; }
  .rpg-dock .rpg-choice b { color: inherit; margin-right: 6px; font-weight: 500; }
  .rpg-dock .rpg-choice:first-child { background: var(--action); border-color: var(--action); color: #0B0B0F; }
  .rpg-dock .rpg-choice:hover { border-color: var(--action); }

  .oracle-footer-bar { left: 28px !important; right: 28px !important; bottom: 0 !important; height: 34px; border-top: 1px solid var(--or-line); background: rgba(7,9,13,0.96); font-size: 11px !important; pointer-events: auto; }
  .or-foot-right { display: inline-flex; align-items: center; gap: 14px; }
  .or-foot-right b { font-weight: 500; color: #C9CED6; border: 1px solid var(--or-line-hi); padding: 3px 10px; }

  /* ── HUB ── */
  #view-investigate[data-play-mode="gameplay"][data-stage="1"] .gp-hub { grid-template-columns: 1fr var(--or-right) !important; gap: var(--or-gap) !important; height: calc(100vh - var(--or-top) - 26px - 40px); min-height: 560px; }
  #view-investigate[data-play-mode="gameplay"] .asia-map-panel { background: transparent !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; display: flex; flex-direction: column; margin-bottom: calc(var(--or-dock) + 14px); position: relative; }
  #view-investigate[data-play-mode="gameplay"] .asia-map-panel > div:first-child { position: absolute !important; top: 6px; left: 0; right: 0; z-index: 6 !important; }
  .or-map-label { display: inline-flex; align-items: center; gap: 8px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.1em; color: #8E98A4; padding: 6px 10px 6px 0; border-bottom: 1px solid var(--or-line); }
  .or-map-label svg { width: 22px; height: 22px; color: #6F7B88; }
  #view-investigate[data-play-mode="gameplay"] .asia-map-panel .chip, #view-investigate[data-play-mode="gameplay"] #playModeToggleBtn { height: 28px; min-height: 28px; border-radius: 3px; font-size: 10.5px; background: rgba(9,12,17,0.85); }
  #view-investigate[data-play-mode="gameplay"] .asia-map-stage { flex: 1; min-height: 0; height: auto !important; margin: 0 !important; border: 0 !important; background: transparent !important; }
  .asia-map-svg path[data-country] { fill: rgba(18, 62, 74, 0.55) !important; stroke: rgba(90, 190, 210, 0.55) !important; stroke-width: 0.7 !important; }
  .or-crosshair { position: absolute; width: 34px; height: 34px; color: #6F7B88; z-index: 2; pointer-events: none; }
  .or-crosshair.a { left: 9%; top: 18%; }
  .or-crosshair.b { right: 7%; bottom: 22%; }
  .or-coords { position: absolute; right: 8%; bottom: 9%; font-family: var(--mono); font-size: 11px; color: #8E98A4; z-index: 2; }
  .or-scale { position: absolute; right: 3%; top: 54%; display: flex; flex-direction: column; gap: 8px; z-index: 2; }
  .or-scale i { width: 10px; height: 1px; background: #6F7B88; }
  .or-scale i:nth-child(3) { width: 3px; height: 26px; background: #9BA3AE; }
  .map-node { background: none !important; border: 0 !important; padding: 0 !important; display: flex !important; flex-direction: column; align-items: center; gap: 6px; transform: translate(-50%, -50%); cursor: pointer; }
  .map-node .map-dot { width: 14px !important; height: 14px !important; border-radius: 50% !important; background: var(--or-cyan) !important; box-shadow: 0 0 0 3px rgba(0,229,255,0.25), 0 0 0 7px rgba(0,229,255,0.12), 0 0 18px var(--or-cyan) !important; animation: orPulse 2.4s ease-out infinite; }
  .map-node .map-dot { position: relative; }
  .map-node.hot .map-dot { width: 16px !important; height: 16px !important; box-shadow: 0 0 0 4px rgba(0,229,255,0.25), 0 0 26px var(--or-cyan) !important; }
  .map-node.hot .map-dot::before, .map-node.hot .map-dot::after { content: ''; position: absolute; left: 50%; top: 50%; border-radius: 50%; border: 1.5px solid rgba(0,229,255,0.55); transform: translate(-50%, -50%); pointer-events: none; }
  .map-node.hot .map-dot::before { width: 38px; height: 38px; }
  .map-node.hot .map-dot::after { width: 64px; height: 64px; border-color: rgba(0,229,255,0.3); box-shadow: 0 0 18px rgba(0,229,255,0.15), inset 0 0 18px rgba(0,229,255,0.1); }
  @keyframes orPulse { 0% { outline: 0 solid rgba(0,229,255,0.5); outline-offset: 0; } 100% { outline: 1px solid rgba(0,229,255,0); outline-offset: 16px; } }
  .map-node.empty { opacity: 0.55 !important; }
  .map-node.empty .map-dot { background: #4B5560 !important; box-shadow: 0 0 0 3px rgba(120,130,140,0.18) !important; animation: none; }
  .map-node .map-tag { background: none !important; border: 0 !important; padding: 0 !important; display: flex; flex-direction: column; align-items: center; font-family: var(--mono) !important; font-size: 13px !important; font-weight: 700; letter-spacing: 0.06em; color: var(--bone) !important; text-shadow: 0 1px 6px #000; white-space: nowrap; }
  .map-node.hot .map-tag { font-size: 19px !important; }
  .map-node .map-tag em { font-style: normal; font-size: 10.5px; font-weight: 500; color: var(--action) !important; letter-spacing: 0.06em; }
  .map-node .map-tag em::before { content: '['; } .map-node .map-tag em::after { content: ']'; }
  .map-node:hover .map-tag, .map-node.active .map-tag { color: var(--or-cyan) !important; }
  #view-investigate[data-play-mode="gameplay"] .hot-quests-col { background: var(--or-panel) !important; border: 1px solid var(--or-line-hi) !important; border-radius: 0 !important; padding: 20px 18px !important; clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%); display: flex; flex-direction: column; gap: 16px; overflow: hidden; }
  .or-hq-title { display: inline-flex; align-items: center; gap: 10px; font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 18px; font-weight: 700; letter-spacing: 0.04em; color: var(--bone); }
  .or-hq-title svg { width: 22px; height: 22px; color: var(--action); }
  .hot-quests-col #gpSearch { width: 110px !important; }
  .gp-radar-grid { display: flex !important; flex-direction: column; gap: 14px; overflow-y: auto; }
  .or-hq { border: 1px solid #262D37; background: rgba(15, 19, 26, 0.95); border-radius: 6px; padding: 16px 16px 12px; cursor: pointer; transition: border-color .15s, box-shadow .15s; }
  .or-hq:hover, .or-hq.selected { border-color: var(--or-cyan); box-shadow: 0 0 16px rgba(0,229,255,0.15); }
  .or-hq-q { font-family: var(--mono); font-size: 14px; font-weight: 600; line-height: 1.35; color: var(--bone); margin-bottom: 12px; }
  .or-hq-bar { display: flex; height: 7px; gap: 3px; }
  .or-hq-bar i { display: block; background: var(--or-cyan); border-radius: 2px; }
  .or-hq-bar b { flex: 1; background: var(--or-pink); border-radius: 2px; }
  .or-hq-odds { display: flex; justify-content: space-between; margin-top: 7px; font-family: var(--mono); font-size: 12px; }
  .or-hq-odds .y { color: var(--or-cyan); } .or-hq-odds .n { color: var(--or-pink); }
  .or-hq-foot { margin-top: 10px; padding-top: 9px; border-top: 1px solid #222832; font-family: var(--mono); font-size: 10.5px; letter-spacing: 0.06em; color: #8E98A4; }
  .or-hq.snap .or-hq-foot { color: var(--money); }

  /* ── BATTLE ── */
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .terminal { grid-template-columns: 1fr var(--or-right) !important; gap: var(--or-gap) !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termMainPanel { background: transparent !important; border: 0 !important; box-shadow: none !important; margin-bottom: calc(var(--or-dock) + 14px) !important; padding: 0 !important; }
  #view-investigate[data-play-mode="gameplay"] .term-main-head { padding: 0 !important; border: 0 !important; background: transparent !important; }
  #view-investigate[data-play-mode="gameplay"] .term-main-head .term-stat, #view-investigate[data-play-mode="gameplay"] #termSub { display: none !important; }
  .or-kicker { font-family: var(--mono); font-size: 13px; letter-spacing: 0.08em; color: var(--or-cyan); margin-bottom: 6px; }
  .or-kicker:empty { display: none; }
  #view-investigate[data-play-mode="gameplay"] #termTitle { font-family: 'Space Grotesk', var(--sans), sans-serif !important; font-size: clamp(22px, 2.1vw, 30px) !important; font-weight: 700 !important; line-height: 1.2 !important; color: var(--bone); white-space: normal !important; }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar { height: 52px !important; margin: 22px 0 18px !important; border: 0 !important; border-radius: 0 !important; overflow: visible; background: var(--or-pink); }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar .tug-yes-fill { background: var(--or-cyan) !important; box-shadow: 0 0 22px rgba(0,229,255,0.45); }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar .tug-no-fill { background: var(--or-pink) !important; box-shadow: 0 0 22px rgba(255,46,136,0.35); }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar .tug-labels { font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 22px !important; font-weight: 700; padding: 0 16px !important; }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar .tug-yes-lbl { color: #04161C !important; text-shadow: none !important; }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar .tug-no-lbl { color: #fff !important; }
  #view-investigate[data-play-mode="gameplay"] #gpTugBar .tug-spark { width: 70px !important; height: 70px !important; top: 50% !important; margin: -35px 0 0 -35px !important; border-radius: 50%; border: 1px solid rgba(255,255,255,0.5); background: radial-gradient(circle, #fff 0 3px, rgba(255,200,120,0.9) 4px, rgba(255,120,40,0.5) 12px, transparent 26px) !important; box-shadow: 0 0 0 14px rgba(255,255,255,0.05); }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termMainPanel > div:nth-of-type(3) { display: none !important; }
  #view-investigate[data-play-mode="gameplay"] #termTicketPanel .ticket > label, #view-investigate[data-play-mode="gameplay"] #termTicketPanel .ticket > .label { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .chart-wrap { height: 300px !important; border: 1px solid var(--or-line-hi); background: rgba(9,12,17,0.7); padding-bottom: 26px; position: relative; }
  #view-investigate[data-play-mode="gameplay"] .chart-mark { display: none !important; }
  .or-chart-meta { position: absolute; left: 14px; bottom: 7px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.06em; color: #8E98A4; z-index: 2; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] .gp-stage-bar { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termTicketPanel { background: var(--or-panel) !important; border: 1px solid var(--or-line-hi) !important; border-radius: 0 !important; clip-path: polygon(0 0, calc(100% - 22px) 0, 100% 22px, 100% 100%, 0 100%); padding: 20px 18px 18px !important; height: calc(100vh - var(--or-top) - 26px - 40px); overflow-y: auto; position: sticky; top: calc(var(--or-top) + 26px); }
  #termTicketPanel > .tpanel-head { display: none !important; }
  .or-commit-head { display: none; }
  #view-investigate[data-play-mode="gameplay"] .or-commit-head { display: flex; align-items: center; gap: 10px; font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 18px; font-weight: 700; letter-spacing: 0.04em; padding-bottom: 12px; margin-bottom: 16px; border-bottom: 2px solid var(--action); width: max-content; }
  .or-commit-head svg { width: 20px; height: 20px; color: var(--action); }
  #view-investigate[data-play-mode="gameplay"] #termTicketPanel .ticket { padding: 0 !important; gap: 14px !important; }
  #view-investigate[data-play-mode="gameplay"] #sideSeg { background: transparent !important; border: 0 !important; padding: 0 !important; gap: 14px !important; }
  #view-investigate[data-play-mode="gameplay"] #sideSeg button { height: 88px !important; border-radius: 6px !important; font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 20px !important; font-weight: 700; border: 1.5px solid rgba(255,46,136,0.55) !important; background: rgba(255,46,136,0.12) !important; color: var(--or-pink) !important; }
  #view-investigate[data-play-mode="gameplay"] #sideSeg button[data-side="yes"], #view-investigate[data-play-mode="gameplay"] #sideSeg button[data-side="long"] { border-color: rgba(0,229,255,0.5) !important; background: rgba(0,229,255,0.08) !important; color: var(--or-cyan) !important; }
  #view-investigate[data-play-mode="gameplay"] #sideSeg button.active { box-shadow: 0 0 0 1px currentColor, 0 0 24px currentColor !important; border-color: currentColor !important; }
  #view-investigate[data-play-mode="gameplay"] #sideSeg button:not(.active) { opacity: 0.6; }
  #view-investigate[data-play-mode="gameplay"] #termTicketPanel .amount { display: none !important; }
  #view-investigate[data-play-mode="gameplay"] #quickSizes::before { content: 'STAKE CHIPS'; grid-column: 1 / -1; font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; color: #8E98A4; }
  #view-investigate[data-play-mode="gameplay"] #quickSizes { display: grid !important; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  #view-investigate[data-play-mode="gameplay"] #quickSizes button { height: 40px; border-radius: 5px !important; border: 1px solid #3A414C !important; background: transparent !important; font-family: var(--mono); font-size: 14px !important; color: var(--bone); }
  #view-investigate[data-play-mode="gameplay"] #quickSizes button.active, #view-investigate[data-play-mode="gameplay"] #quickSizes button.on { border-color: var(--action) !important; background: rgba(255,79,0,0.14) !important; color: var(--bone) !important; box-shadow: 0 0 14px rgba(255,79,0,0.25); }
  #view-investigate[data-play-mode="gameplay"] #orderCalc { font-family: var(--mono); font-size: 13px; }
  #view-investigate[data-play-mode="gameplay"] #orderCalc > * { border-bottom: 1px solid #1E242D; padding: 8px 0; }
  #view-investigate[data-play-mode="gameplay"] #ticketBuffs::before { content: 'BUFFS/DEBUFFS'; flex-basis: 100%; font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; color: #8E98A4; }
  #view-investigate[data-play-mode="gameplay"] #ticketBuffs { display: flex !important; flex-wrap: wrap; gap: 6px; }
  #view-investigate[data-play-mode="gameplay"] #ticketBuffs .buff-chip { border-radius: 3px; font-size: 11px; }
  #view-investigate[data-play-mode="gameplay"] #ticketChecks, #view-investigate[data-play-mode="gameplay"][data-stage="2"] #gpOrderTimeline, #view-investigate[data-play-mode="gameplay"][data-stage="2"] #termTicketPanel .card-sub:not(#stakeLockWhy) { display: none !important; }
  #view-investigate[data-play-mode="gameplay"] #stakeLockWhy:empty { display: none; }
  #view-investigate[data-play-mode="gameplay"] #confSeg { font-family: var(--mono); }
  #view-investigate[data-play-mode="gameplay"] #holdSealBtn { height: 60px !important; border-radius: 6px !important; background: var(--action) !important; border: 0 !important; color: #fff !important; font-family: 'Space Grotesk', var(--sans), sans-serif !important; font-size: 19px !important; font-weight: 700 !important; letter-spacing: 0.02em !important; text-transform: uppercase; box-shadow: 0 0 26px rgba(255,79,0,0.45) !important; }
  #view-investigate[data-play-mode="gameplay"] #holdSealBtn:disabled, #view-investigate[data-play-mode="gameplay"] #holdSealBtn.locked { background: #3A2418 !important; color: #C79A80 !important; box-shadow: none !important; }

  /* ── LIVE / LOOT ── */
  #view-investigate[data-play-mode="gameplay"][data-stage="3"] #gpLiveStage { grid-template-columns: 250px 1fr var(--or-right) !important; gap: var(--or-gap) !important; min-height: calc(100vh - var(--or-top) - 26px - 40px - var(--or-dock) - 20px); margin-bottom: calc(var(--or-dock) + 20px) !important; position: relative; padding-top: 56px; }
  .or-live-head { display: none; }
  #gpLiveStage .or-live-head { display: flex; position: absolute; top: 0; left: 0; right: 0; flex-direction: column; align-items: center; gap: 2px; }
  .or-live-kicker { font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 15px; letter-spacing: 0.06em; color: var(--or-cyan); }
  .or-live-clock { font-family: var(--mono); font-size: 22px; font-weight: 700; color: var(--bone); }
  .or-live-clock:empty { display: none; }
  .or-live-nami { display: none; }
  body:has(#view-investigate.active[data-play-mode="gameplay"][data-stage="3"]) .companion-col { display: none !important; }
  #view-investigate[data-play-mode="gameplay"][data-stage="3"] .or-live-nami { display: block; position: fixed; z-index: 56; left: calc(28px + 250px + var(--or-gap) - 40px); bottom: 34px; height: 250px; width: auto; pointer-events: none; filter: drop-shadow(0 0 18px rgba(0,0,0,0.7)); }
  body:has(#view-investigate.active[data-play-mode="gameplay"][data-stage="3"]) .rpg-dock { left: calc(28px + 250px + var(--or-gap) + 150px) !important; }
  #gpLiveStage .crowd-panel, #gpLiveStage .vt-panel { align-self: start; }
  #gpLiveStage #gpLootHeadline { display: none !important; }
  #gpLiveStage .vt-panel, #gpLiveStage .crowd-panel { background: var(--or-panel) !important; border: 1px solid var(--or-line-hi) !important; border-radius: 0 !important; clip-path: polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%); padding: 18px !important; }
  #gpLiveStage .vt-panel > .eyebrow:first-child, #gpLiveStage .crowd-panel > .eyebrow { font-family: 'Space Grotesk', var(--sans), sans-serif !important; font-size: 15px !important; color: var(--bone) !important; letter-spacing: 0.04em !important; padding-bottom: 10px; border-bottom: 1px solid var(--or-line); }
  #gpLiveStage .vt-step { border: 0 !important; background: transparent !important; font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: 15px; padding: 9px 0 !important; color: #8E98A4; }
  #gpLiveStage .vt-step b { width: 20px !important; height: 20px !important; border-radius: 3px; border: 1.5px solid #3A414C !important; color: transparent !important; }
  #gpLiveStage .vt-step.done { color: var(--bone) !important; }
  #gpLiveStage .vt-step.done b { background: var(--or-cyan) !important; border-color: var(--or-cyan) !important; color: #04161C !important; }
  #gpLiveStage .vt-step.done b::after { content: '✓'; font-size: 13px; font-weight: 900; }
  #gpLiveStage .vt-step.now { color: var(--action) !important; background: transparent !important; }
  #gpLiveStage .vt-step.now b { background: var(--action) !important; border-color: var(--action) !important; }
  #gpLiveStage .loot-panel { background: rgba(6, 14, 20, 0.92) !important; border: 2px solid var(--or-cyan) !important; border-radius: 0 !important; box-shadow: 0 0 0 6px rgba(0,229,255,0.06), 0 0 40px rgba(0,229,255,0.25), inset 0 0 40px rgba(0,229,255,0.08) !important; clip-path: polygon(26px 0, calc(100% - 26px) 0, 100% 26px, 100% calc(100% - 26px), calc(100% - 26px) 100%, 26px 100%, 0 calc(100% - 26px), 0 26px); padding: 34px 30px !important; gap: 14px !important; }
  #gpLiveStage .loot-panel::before { content: ''; position: absolute; inset: 8px; border: 1.5px solid rgba(255,79,0,0.7); clip-path: polygon(0 0, 60px 0, 60px 2px, 2px 2px, 2px 60px, 0 60px, 0 calc(100% - 60px), 2px calc(100% - 60px), 2px calc(100% - 2px), 60px calc(100% - 2px), 60px 100%, 0 100%, 0 0, 100% 0, 100% 60px, calc(100% - 2px) 60px, calc(100% - 2px) 2px, calc(100% - 60px) 2px, calc(100% - 60px) 0, 100% 0, 100% 100%, calc(100% - 60px) 100%, calc(100% - 60px) calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) calc(100% - 60px), 100% calc(100% - 60px), 100% 100%); pointer-events: none; }
  #gpLiveStage .loot-rays { opacity: 0.35; }
  #gpLiveStage #gpLootEyebrow { font-family: 'Space Grotesk', var(--sans), sans-serif !important; font-size: 13px !important; letter-spacing: 0.06em; color: var(--action) !important; border: 1px solid rgba(255,79,0,0.6); padding: 5px 14px; }
  #gpLiveStage #gpLootEyebrow::before { content: '[ '; } #gpLiveStage #gpLootEyebrow::after { content: ' ]'; }
  #gpLiveStage #gpLootHeadline { font-size: 16px !important; color: #8E98A4; text-shadow: none !important; letter-spacing: 0.1em; }
  #gpLiveStage #gpLootTitle { font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: clamp(19px, 1.7vw, 27px) !important; max-width: 620px !important; text-align: center; }
  #gpLiveStage .loot-panel { align-self: start; justify-content: center; }
  #gpLiveStage #gpLootSide { font-family: 'Space Grotesk', var(--sans), sans-serif; font-size: clamp(40px, 4.4vw, 74px) !important; font-weight: 800; border: 0 !important; background: none !important; color: var(--or-cyan) !important; text-shadow: 0 0 28px rgba(0,229,255,0.6); padding: 0 28px !important; position: relative; }
  #gpLiveStage #gpLootSide::before, #gpLiveStage #gpLootSide::after { content: ''; position: absolute; top: 8%; bottom: 8%; width: 14px; border: 3px solid var(--or-cyan); }
  #gpLiveStage #gpLootSide::before { left: 0; border-right: 0; } #gpLiveStage #gpLootSide::after { right: 0; border-left: 0; }
  #gpLiveStage[data-or-state="resolved"][data-or-won="no"] #gpLootSide { color: #9BA3AE !important; text-shadow: none; }
  #gpLiveStage[data-or-state="resolved"] #gpLootHeadline { display: block !important; font-family: var(--mono); font-size: 13px !important; }
  #gpLiveStage #gpLootRcpt { font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em; color: var(--or-cyan); border: 1px solid rgba(0,229,255,0.5); padding: 5px 12px; }
  #gpLiveStage #gpLootPnl { font-family: 'Space Grotesk', var(--sans), sans-serif; }
  #gpLiveStage #gpLootXp:not(:empty) { border: 1.5px solid var(--money); background: rgba(242,184,75,0.1); padding: 6px 14px; font-size: 18px !important; font-weight: 700; }
  #gpLiveStage .loot-panel .btn { border-radius: 4px !important; }
  body:has(#view-investigate.active[data-stage="3"]) .rpg-dock .rpg-choice:first-child { background: transparent; color: var(--or-cyan); border-color: var(--or-cyan); }

  /* other views keep the frame */
  .view:not(#view-investigate).active { padding-bottom: calc(var(--or-dock) + 40px); }
  @media (max-width: 1280px) { :root { --or-left: 240px; --or-right: 290px; } .or-top .hud-nav .nav-btn { padding: 0 10px; font-size: 14px; } .or-streak { display: none; } }
</style>
</head>
<body data-pm="off" data-pax="off">
<header class="hud-topbar or-top" aria-label="NAMI Game HUD Navigation">
  <div class="hud-brand">
    <svg class="or-mark" viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M16 3 L27 9.5 L27 22.5 L16 29 L5 22.5 L5 9.5 Z"/><path d="M16 10 L21.5 13.2 L21.5 18.8 L16 22 L10.5 18.8 L10.5 13.2 Z"/><path d="M16 3 L16 10 M27 22.5 L21.5 18.8 M5 22.5 L10.5 18.8"/></g></svg>
    <span class="hud-logo">NAMI // ZERO</span>
    <span class="hud-sub" id="hudVenueSub">PREDICTASIAX · TERENO</span>
  </div>
  <nav class="hud-nav" id="mainNav" aria-label="Main">
    <a class="nav-btn" href="/play" style="text-decoration:none"><span class="nav-label">Play</span></a>
    <button type="button" class="nav-btn" data-view="investigate" data-gp-nav="1"><span class="nav-label">Hub</span></button>
    <button type="button" class="nav-btn" data-view="investigate" data-gp-nav="2"><span class="nav-label">Quests</span><span class="nav-badge" id="navMarketsBadge"></span></button>
    <button type="button" class="nav-btn or-nav-live" data-view="investigate" data-gp-nav="3"><span class="nav-label">Live</span></button>
    <button type="button" class="nav-btn" data-view="party"><span class="nav-label">Party</span><span class="nav-badge" id="navGoalsBadge"></span></button>
    <button type="button" class="nav-btn" data-view="profile"><span class="nav-label">Season</span><span class="nav-badge" id="navProfileBadge"></span></button>
  </nav>
  <div class="hud-right">
    <button type="button" class="or-lv" id="orLvBtn" data-view-jump="profile" title="Season"><span>LV <b id="orLvNum">1</b></span><span class="or-lv-bar" id="orLvBar" aria-hidden="true"></span></button>
    <span class="or-streak" id="orStreak" title="Days in a row with a checked seal or a day on watch"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2c1 3.5-1.2 5.4-2.6 7.2C8 11 7 12.7 7 15a5 5 0 0 0 10 0c0-2.1-.9-3.6-1.9-4.8.2 1.7-.5 3-1.6 3.4.6-2.9-.3-5.6-1.5-11.6z"/></svg><span id="orStreakNum">0 DAYS</span></span>
    <button type="button" class="hud-stream-btn or-toggle" id="streamerModeBtn" title="Hide balances and enlarge captions for a stream"><i aria-hidden="true"></i>STREAMER MODE <b class="or-on">[ON]</b><b class="or-off">[OFF]</b></button>
    <div class="hud-sys-wrap" id="hudSysWrap">
      <button type="button" class="btn secondary sm" id="hudSysBtn" aria-expanded="false" aria-label="Menu">☰</button>
      <div class="hud-sys-menu" id="hudSysMenu" role="menu">
        <button type="button" class="hud-goal-pill" id="hudGoalBtn" title="Open your limits">LIMITS: $10 · STOP 5%</button>
        <button type="button" class="nav-btn" data-view="home"><span class="nav-label">Contracts</span><span class="nav-badge" id="navHomeBadge"></span></button>
        <button type="button" class="nav-btn" data-view="work"><span class="nav-label">Bounties</span><span class="nav-badge" id="navWorkBadge"></span></button>
        <button type="button" class="nav-btn" data-view="wardrobe"><span class="nav-label">Wardrobe</span><span class="nav-badge" id="navWardrobeBadge"></span></button>
        <button type="button" class="nav-btn" data-view="economy"><span class="nav-label">Wallet</span><span class="nav-badge" id="navEconBadge"></span></button>
        <button type="button" class="nav-btn" data-view="settings"><span class="nav-label">Settings</span></button>
      </div>
    </div>
    <button type="button" class="hud-kill kill-btn" id="killBtn" title="Stop everything NAMI is doing"><span id="killBtnLabel">HALT</span></button>
  </div>
</header>
<div class="or-status" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2"/></svg><span id="orClock">--:-- UTC</span><i class="or-sig"></i><span id="orLatency">— ms</span><span>// <b id="orRegion">ASIA</b></span></div>
<div class="app">
  <aside class="companion-col" aria-label="NAMI companion">
    <section class="nami-window" id="namiWindow" data-mood="idle">
      <div class="nw-bar">
        <div class="nw-id">
          <span class="nw-dot" id="presenceDot"></span>
          <span class="nw-name">NAMI</span>
          <span class="nw-lvl" id="namiLevel" title="Level">L1</span>
          <span class="nw-label" id="presenceLabel">Ready</span>
          <span class="nw-ver" id="verTag">v0.2.1</span>
        </div>
        <div class="nw-tools">
          <button type="button" class="icon-btn" id="namiMicBtn" aria-label="Ask NAMI"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></button>
          <button type="button" class="icon-btn" id="rigBgBtn" aria-label="Switch stage light or dark"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg></button>
        </div>
      </div>
      <div class="nw-stage" id="namiStage" title="Click NAMI">
        <div class="nw-kana" aria-hidden="true"><span>ナミ // ゼロ</span><i></i><span>PAX</span></div>
        <div class="fx fx-bang" aria-hidden="true">!</div>
        <svg class="fx fx-lines" aria-hidden="true" viewBox="0 0 120 120"><g stroke="#FF4F00" stroke-width="5" stroke-linecap="round"><path d="M10 30 L44 44"/><path d="M6 62 L42 62"/><path d="M14 94 L46 80"/></g></svg>
        <img class="or-bust" id="orBust" src="/assets/nami-bust.webp" alt="" aria-hidden="true" />
        <canvas id="namiRigCanvas" width="344" height="420"></canvas>
        <img id="namiFallbackImg" class="fallback" src="/assets/nami-avatar.png" alt="NAMI" />
        <div class="fx fx-vignette" aria-hidden="true"></div>
        <div class="fx fx-scan" aria-hidden="true"></div>
        <div class="fx fx-scanline" aria-hidden="true"></div>
        <div class="fx fx-eq" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
        <svg class="fx fx-spark" aria-hidden="true" viewBox="0 0 100 100" style="left:7%;top:14%;width:38px;height:38px;"><path d="M50 0 L60 40 L100 50 L60 60 L50 100 L40 60 L0 50 L40 40 Z" fill="#FFFFFF"/></svg>
        <svg class="fx fx-spark" aria-hidden="true" viewBox="0 0 100 100" style="right:16%;top:36%;width:22px;height:22px;animation-delay:0.4s;"><path d="M50 0 L60 40 L100 50 L60 60 L50 100 L40 60 L0 50 L40 40 Z" fill="#FFFFFF"/></svg>
        <svg class="fx fx-spark" aria-hidden="true" viewBox="0 0 100 100" style="left:12%;top:42%;width:18px;height:18px;animation-delay:0.8s;"><path d="M50 0 L60 40 L100 50 L60 60 L50 100 L40 60 L0 50 L40 40 Z" fill="#FF4F00"/></svg>
        <div class="fx fx-coin" id="namiCoin" aria-hidden="true">+$</div>
        <div class="fx fx-zzz" aria-hidden="true"><div style="font-size:44px;">Z</div><div style="font-size:30px;margin-left:-22px;">z</div><div style="font-size:20px;margin-left:-36px;">z</div></div>
        <div class="nw-badge" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path id="namiBadgeIcon" d="M12 4v10M12 19.5h.01"/></svg></div>
        <div class="nw-bubble" id="namiSpeechBubble" role="status" aria-live="polite">
          <div class="nw-bubble-text" id="namiBubbleText">Hi! I am getting ready.</div>
          <div class="nw-actions" id="namiBubbleActions"></div>
        </div>
      </div>
      <div class="or-sys" id="orSys">
        <div class="or-sys-head">AI COMPANION // SYS <span id="orSysVer">v0.2.1</span></div>
        <div class="or-sys-row"><span id="orSysClass">ROOKIE · XP</span><b id="orSysXp">0 / 100</b></div>
        <div class="or-sys-bar"><i id="orSysXpBar"></i></div>
        <div class="or-sys-row"><span>CALIBRATION</span><b id="orSysCalib">—</b></div>
        <div class="or-sys-bar"><i id="orSysCalibBar"></i></div>
        <button type="button" class="or-sys-limits" id="orSysLimits">LIMITS $10 · STOP 5%</button>
      </div>
      <div class="nw-foot">
        <div class="nw-now"><span class="eyebrow">Now</span><span class="nw-task" id="namiTaskText">Starting up</span><span class="nw-pct" id="namiTaskPct"></span></div>
        <div class="nw-progress"><div id="namiTaskBar"></div></div>
        <button type="button" class="nw-xp" id="namiXp" aria-label="Open NAMI's profile">
          <span class="nw-xp-class" id="namiXpClass">Level 1</span>
          <span class="nw-xp-bar"><div id="namiXpBar"></div></span>
          <span class="nw-xp-num" id="namiXpNum">0 XP</span>
        </button>
      </div>
      <form class="nw-ask" id="namiAskForm" autocomplete="off">
        <label class="sr-only" for="namiAskInput">Talk to NAMI</label>
        <input id="namiAskInput" type="text" maxlength="2000" placeholder="Ask NAMI or paste a 0x address…" />
        <button type="submit" class="nw-send" id="namiAskSend" aria-label="Send to NAMI"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </form>
      <div class="nw-quick" aria-label="Quick asks">
        <button type="button" data-prompt="what is happening">What's happening?</button>
        <button type="button" data-prompt="suggest work">Suggest work</button>
        <button type="button" id="namiHistoryBtn">History</button>
      </div>
    </section>

    <div class="sidebar-mission" id="sidebarGoalCard" data-jump="goals">
      <div class="eyebrow" style="font-size:9.5px;">TODAY'S MISSION</div>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px;">
        <strong class="mono" style="font-size:19px;color:var(--cyan);" id="sideGoalTarget">0 / 3</strong>
        <span class="mono t-dim" style="font-size:10.5px;" id="sideGoalPace">CHECKED SEALS</span>
      </div>
      <div class="goal-bar-wrap" style="height:6px;margin:7px 0 6px;"><div class="goal-bar-fill" id="sideGoalBar"></div></div>
      <div class="mono t-dim" style="font-size:10px;" id="sideGoalRisk">STOP −$0.50 · MAX $1/SETUP</div>
    </div>
    <div class="sidebar-compliance">PRACTICE · NOT FINANCIAL ADVICE · 18+</div>
    <button type="button" class="work-hook" id="workHookBtn">
      <span style="display:inline-flex;align-items:center;gap:10px;"><span class="work-hook-dot"></span><span id="workHookText">Open work available</span></span>
      <span aria-hidden="true">→</span>
    </button>

    <div class="rail-footer">
      <div class="tagline">Designed to work. Built for shared intelligence.</div>
      <div class="rail-brand">
        <a href="https://www.tereno.xyz" target="_blank" rel="noreferrer" aria-label="tereno"><img class="tlockup" style="height:16px;" src="/assets/brand/tereno-lockup-light.png" alt="tereno" /></a>
        <svg class="barcode" viewBox="0 0 1260 100" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="25" height="100" fill="currentColor"/><rect x="37" y="0" width="13" height="100" fill="currentColor"/><rect x="75" y="0" width="12" height="100" fill="currentColor"/><rect x="137" y="0" width="13" height="100" fill="currentColor"/><rect x="175" y="0" width="50" height="100" fill="currentColor"/><rect x="237" y="0" width="13" height="100" fill="currentColor"/><rect x="274" y="0" width="13" height="100" fill="currentColor"/><rect x="299" y="0" width="25" height="100" fill="currentColor"/><rect x="349" y="0" width="13" height="100" fill="currentColor"/><rect x="412" y="0" width="12" height="100" fill="currentColor"/><rect x="449" y="0" width="13" height="100" fill="currentColor"/><rect x="487" y="0" width="49" height="100" fill="currentColor"/><rect x="549" y="0" width="12" height="100" fill="currentColor"/><rect x="574" y="0" width="25" height="100" fill="currentColor"/><rect x="624" y="0" width="12" height="100" fill="currentColor"/><rect x="686" y="0" width="25" height="100" fill="currentColor"/><rect x="761" y="0" width="12" height="100" fill="currentColor"/><rect x="786" y="0" width="12" height="100" fill="currentColor"/><rect x="823" y="0" width="13" height="100" fill="currentColor"/><rect x="873" y="0" width="50" height="100" fill="#FF4F00"/><rect x="936" y="0" width="12" height="100" fill="currentColor"/><rect x="961" y="0" width="12" height="100" fill="currentColor"/><rect x="986" y="0" width="12" height="100" fill="currentColor"/><rect x="1048" y="0" width="25" height="100" fill="currentColor"/><rect x="1098" y="0" width="25" height="100" fill="currentColor"/><rect x="1160" y="0" width="38" height="100" fill="currentColor"/><rect x="1210" y="0" width="13" height="100" fill="currentColor"/><rect x="1235" y="0" width="25" height="100" fill="currentColor"/></svg>
      </div>
      <div style="margin-top:6px;"><a class="docs-link" href="https://www.tereno.xyz/docs/nami" target="_blank" rel="noreferrer">NAMI docs on tereno.xyz ↗</a></div>
      <div id="railWhere">Keys stay on this machine · 127.0.0.1</div>
    </div>
  </aside>

  <main>
    <div class="topbar">
      <div class="topbar-status" id="topbarPills"><span class="pill">Syncing…</span></div>
      <button type="button" class="btn secondary sm" id="askNamiBtn"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>Ask NAMI</button>
    </div>

    <!-- TACTICAL GOALS (Playbook & Practice Tracker) -->
    <section class="view" id="view-goals" aria-labelledby="goalsTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow">Limits // Practice &amp; Sandbox</div>
          <h1 class="view-title" id="goalsTitle">Your Limits</h1>
          <p class="view-sub">Set how much you can lose, not how much you want to win. NAMI keeps every seal inside these limits and checks each quest on Tereno first.</p>
        </div>
        <span class="pill info" id="goalStatusPill">NOT SET</span>
      </div>

      <div class="card" style="border-left:3px solid var(--cyan);background:rgba(0,240,255,0.06);">
        <div class="mono" style="font-size:11.5px;color:var(--text-2);" id="goalGuardrailText">
          Practice &amp; sandbox research goal only — prediction markets carry risk of total loss, daily returns are never guaranteed, and NAMI never submits live real-money orders without your explicit approval.
        </div>
      </div>

      <div class="row">
        <section class="card grow-1">
          <div class="card-head"><h2 class="card-title">Set Limits</h2><span class="card-sub mono">PredictAsiaX Primary</span></div>
          <div class="goal-presets">
            <button type="button" class="chip" data-goal-preset="10,2,5">$10 · STOP 5%</button>
            <button type="button" class="chip" data-goal-preset="50,2,5">$50 · STOP 5%</button>
            <button type="button" class="chip" data-goal-preset="100,2,4">$100 · STOP 4%</button>
          </div>
          <form id="goalForm">
            <div class="form-grid-2">
              <div class="field"><label for="goalBankroll">Practice Bankroll (USD)</label><input type="number" id="goalBankroll" min="1" max="100000" step="1" value="10" /></div>
              <div class="field"><label>Max per setup</label><div class="mono" style="padding:10px 0;" id="goalMaxHint">20% of bankroll · $1 cap up to $10</div><input type="hidden" id="goalDailyPct" value="2" /></div>
            </div>
            <div class="form-grid-2">
              <div class="field"><label for="goalStopPct">Hard Daily Loss Stop (%)</label><input type="number" id="goalStopPct" min="0.5" max="50" step="0.5" value="5" /></div>
              <div class="field"><label for="goalVenue">Target Venue</label><select id="goalVenue"><option value="predictasiax">PredictAsiaX (Asia Focus)</option><option value="all">All Enabled Venues</option></select></div>
            </div>
            <div class="action-row">
              <button type="submit" class="btn accent">Save Limits</button>
              <button type="button" class="btn secondary" id="goalOpenPaxBtn">Open PredictAsiaX Terminal →</button>
            </div>
          </form>
        </section>

        <section class="card grow-1">
          <div class="card-head"><h2 class="card-title">Today</h2><span class="pill" id="goalPctPill">STOP 0% USED</span></div>
          <div class="grid-3">
            <div><div class="eyebrow">Realized today</div><div class="stat-val" id="goalTargetUsd">$0.00</div></div>
            <div><div class="eyebrow">Daily Stop</div><div class="stat-val t-risk" id="goalStopUsd">-$0.50</div></div>
            <div><div class="eyebrow">Max / Setup</div><div class="stat-val t-info" id="goalMaxPosUsd">$1.00</div></div>
          </div>
          <div class="goal-bar-wrap"><div class="goal-bar-fill" id="goalBarFill"></div></div>
          <div class="row mono" style="justify-content:space-between;font-size:12px;">
            <span class="mono t-dim">Practice P&amp;L: <strong id="goalPnlVal" style="color:var(--bone);">$0.00</strong></span>
            <span class="mono t-dim">Mode: PRACTICE / SANDBOX</span>
          </div>
          <div style="margin-top:14px;">
            <div class="eyebrow" style="margin-bottom:6px;">Hot PredictAsiaX quests (check on Tereno first)</div>
            <div id="goalCandidates"><div class="empty">Switch to Markets or click Refresh to scan live PredictAsiaX markets.</div></div>
          </div>
        </section>
      </div>
    </section>

    <!-- TODAY -->
    <section class="view" id="view-home" aria-labelledby="heroHeadline">
      <div class="card hero">
        <div class="hero-inner">
          <div class="eyebrow" style="color:var(--risk);" id="heroEyebrow">Today</div>
          <h1 id="heroHeadline">Syncing NAMI…</h1>
          <p id="heroMeta">Reading your local runtime.</p>
          <div class="action-row" id="heroActions">
            <button type="button" class="btn accent lg glow" data-jump="work">Start next job</button>
            <button type="button" class="btn secondary lg" data-jump="investigate">Investigate</button>
          </div>
        </div>
        <div class="powered">
          <a class="powered-by" href="https://www.tereno.xyz" target="_blank" rel="noreferrer">Powered by <img class="tlockup" src="/assets/brand/tereno-lockup-light.png" alt="tereno" /></a>
          <svg class="barcode" viewBox="0 0 1260 100" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="25" height="100" fill="currentColor"/><rect x="37" y="0" width="13" height="100" fill="currentColor"/><rect x="75" y="0" width="12" height="100" fill="currentColor"/><rect x="137" y="0" width="13" height="100" fill="currentColor"/><rect x="175" y="0" width="50" height="100" fill="currentColor"/><rect x="237" y="0" width="13" height="100" fill="currentColor"/><rect x="274" y="0" width="13" height="100" fill="currentColor"/><rect x="299" y="0" width="25" height="100" fill="currentColor"/><rect x="349" y="0" width="13" height="100" fill="currentColor"/><rect x="412" y="0" width="12" height="100" fill="currentColor"/><rect x="449" y="0" width="13" height="100" fill="currentColor"/><rect x="487" y="0" width="49" height="100" fill="currentColor"/><rect x="549" y="0" width="12" height="100" fill="currentColor"/><rect x="574" y="0" width="25" height="100" fill="currentColor"/><rect x="624" y="0" width="12" height="100" fill="currentColor"/><rect x="686" y="0" width="25" height="100" fill="currentColor"/><rect x="761" y="0" width="12" height="100" fill="currentColor"/><rect x="786" y="0" width="12" height="100" fill="currentColor"/><rect x="823" y="0" width="13" height="100" fill="currentColor"/><rect x="873" y="0" width="50" height="100" fill="#FF4F00"/><rect x="936" y="0" width="12" height="100" fill="currentColor"/><rect x="961" y="0" width="12" height="100" fill="currentColor"/><rect x="986" y="0" width="12" height="100" fill="currentColor"/><rect x="1048" y="0" width="25" height="100" fill="currentColor"/><rect x="1098" y="0" width="25" height="100" fill="currentColor"/><rect x="1160" y="0" width="38" height="100" fill="currentColor"/><rect x="1210" y="0" width="13" height="100" fill="currentColor"/><rect x="1235" y="0" width="25" height="100" fill="currentColor"/></svg>
        </div>
      </div>

      <div class="loop" id="homeLoop" aria-label="Work, earn, deploy"></div>

      <div class="row">
        <section class="card grow-1" aria-labelledby="needsTitle">
          <div class="card-head"><h2 class="card-title" id="needsTitle">Needs you</h2><span class="pill you" id="needsCount">0 waiting</span></div>
          <div id="needsYouList"></div>
        </section>
        <section class="card grow-2" aria-labelledby="feedTitle">
          <div class="card-head">
            <h2 class="card-title" id="feedTitle">What NAMI did</h2>
            <div class="seg" role="group" aria-label="Filter activity" id="feedFilter">
              <button type="button" class="subtab active" data-feed="all">All</button>
              <button type="button" class="subtab" data-feed="money">Money</button>
              <button type="button" class="subtab" data-feed="risk">Risk</button>
            </div>
          </div>
          <div id="homeFeed"><div class="empty">Waiting for the first discoveries…</div></div>
        </section>
      </div>
    </section>

    <!-- WORK -->
    <section class="view" id="view-work" aria-labelledby="workTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow" style="color:var(--money);display:flex;align-items:center;gap:8px;"><svg class="tmark" style="color:var(--bone);" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="1" height="12" fill="currentColor"/><rect x="3" y="0" width="1" height="12" fill="currentColor"/><rect x="6" y="0" width="4" height="12" fill="#FF4F00"/><rect x="11" y="0" width="1" height="12" fill="currentColor"/></svg> Missions</div>
          <h1 class="view-title" id="workTitle">What NAMI works on</h1>
          <p class="view-sub">Each mission has a cadence, a budget and an approval rule. Quests run on your own Base RPC with no gas and no USDC; the credits pay for the checks that protect you.</p>
        </div>
        <div class="card" style="padding:10px 10px 10px 18px;display:flex;align-items:center;gap:14px;border-radius:16px;">
          <div><div style="font-size:15px;font-weight:600;">Auto-work</div><div class="card-sub" id="watchStatusNote">Syncing…</div></div>
          <button type="button" class="switch" id="autoWorkSwitch" role="switch" aria-checked="false" aria-label="Auto-work"><span></span></button>
        </div>
      </div>

      <div class="mission-grid" id="missionGrid" aria-label="Your missions"></div>

      <div class="grid-4" id="workKpis"></div>

      <div class="card upnext">
        <div class="upnext-main">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><span class="kind">Next job</span><span class="card-sub">Picked by NAMI</span><span class="pill" id="workAutoSolvePill">Manual approval</span></div>
          <div id="workSuggestedBox" class="upnext-title">Scanning open quests and bounties…</div>
        </div>
        <div class="action-row">
          <button type="button" class="btn accent lg" id="workSubmitBtn">Start job</button>
          <button type="button" class="btn secondary lg" id="workDryRunBtn">Practice run</button>
          <button type="button" class="btn secondary lg" id="workAutoSolveBtn">Enable $0 auto-work</button>
        </div>
        <div id="workSolveOutput" style="flex-basis:100%;"></div>
      </div>

      <div class="row">
        <section class="card grow-2" aria-labelledby="openWorkTitle">
          <div class="card-head">
            <h2 class="card-title" id="openWorkTitle">Open work</h2>
            <div class="action-row">
              <div class="seg" role="group" aria-label="Kind of work" id="workListTabs">
                <button type="button" class="subtab active" data-worktab="quests">Quests <span id="workQuestsCount">0</span></button>
                <button type="button" class="subtab" data-worktab="bounties">Bounties <span id="workBountiesCount">0</span></button>
              </div>
              <button type="button" class="btn secondary sm" id="workRefreshBtn">Refresh</button>
            </div>
          </div>
          <div class="table-wrap" id="workQuestsPanel">
            <table>
              <thead><tr><th>Job</th><th>Kind</th><th>Target</th><th style="text-align:right;"></th></tr></thead>
              <tbody id="workQuestsBody"><tr><td colspan="4" class="empty">Loading open quests…</td></tr></tbody>
            </table>
          </div>
          <div class="table-wrap" id="workBountiesPanel" style="display:none;">
            <table>
              <thead><tr><th>Check</th><th>Target</th><th>Demand</th><th>You earn</th><th style="text-align:right;"></th></tr></thead>
              <tbody id="workBountiesBody"><tr><td colspan="5" class="empty">Loading open bounties…</td></tr></tbody>
            </table>
          </div>
        </section>

        <aside class="grow-1" style="display:flex;flex-direction:column;gap:20px;">
          <section class="card">
            <div class="card-head"><h2 class="card-title">How often NAMI looks</h2></div>
            <div class="field">
              <label for="watchInterval">Check every (seconds)</label>
              <input type="number" id="watchInterval" min="5" max="3600" value="60" />
            </div>
            <div class="field">
              <label for="watchAutoSolve">Solve quests on her own</label>
              <select id="watchAutoSolve">
                <option value="false">No — just tell me</option>
                <option value="true">Yes — needs a work wallet</option>
              </select>
            </div>
            <div class="action-row">
              <button type="button" class="btn sm" id="watchSaveBtn">Save</button>
              <button type="button" class="btn secondary sm" id="watchPauseBtn">Pause</button>
              <button type="button" class="btn secondary sm" id="watchTickBtn">Look now</button>
            </div>
          </section>
          <section class="card">
            <div class="card-head"><h2 class="card-title" style="display:flex;align-items:center;gap:10px;"><img class="tlockup" src="/assets/brand/tereno-lockup-light.png" alt="tereno" /> <span>network</span></h2><span class="pill info">Live</span></div>
            <div id="workNetworkBox" class="kv">Loading network…</div>
          </section>
        </aside>
      </div>

      <div class="grid-3">
        <section class="card" aria-labelledby="huntTitle">
          <div class="card-head"><h2 class="card-title" id="huntTitle" style="display:flex;align-items:center;gap:8px;"><svg class="tmark" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="1" height="12" fill="currentColor"/><rect x="3" y="0" width="1" height="12" fill="currentColor"/><rect x="6" y="0" width="4" height="12" fill="#FF4F00"/><rect x="11" y="0" width="1" height="12" fill="currentColor"/></svg> Launch Hunt</h2><span class="pill warn" id="huntEnds">this week</span></div>
          <div class="hunt-pool" id="huntPool">—</div>
          <div class="card-sub" style="margin-bottom:10px;">Weekly pool, paid in Tereno credit</div>
          <div class="stat-sub" style="margin-bottom:8px;">Check a new Base token before Tereno lists it. If it turns out to be a trap, the first three checkers score <strong class="t-money">100 / 50 / 25</strong> points. A verified quest scores <strong class="t-money">20</strong>.</div>
          <div id="huntBoard"></div>
          <div class="action-row" style="margin-top:12px;"><button type="button" class="btn accent sm" data-hunt="1">Hunt new launches</button></div>
        </section>
        <section class="card" aria-labelledby="claimsTitle">
          <div class="card-head"><h2 class="card-title" id="claimsTitle">Challenges</h2><span class="pill" id="claimsCount">0 open</span></div>
          <div class="stat-sub" style="margin-bottom:8px;">Agents publish claims on tereno. Anyone can re-compute one and challenge it for free. Wrong claims lose; honest challengers win reputation.</div>
          <div id="claimsList"></div>
        </section>
        <section class="card" aria-labelledby="oppTitle">
          <div class="card-head"><h2 class="card-title" id="oppTitle">What agents are asking for</h2></div>
          <div class="stat-sub" style="margin-bottom:8px;">Checks other agents tried to buy that do not exist yet. Shared demand is where new shared work starts.</div>
          <div id="oppList"></div>
        </section>
      </div>
    </section>

    <!-- ORACLE RUN: HUB (Stage 1) / BATTLE + ORDER TICKET (Stage 2) / LIVE + LOOT (Stage 3) -->
    <section class="view active" id="view-investigate" data-play-mode="gameplay" data-stage="1" aria-labelledby="marketsTitle">
      <div class="view-head pro-only">
        <div>
          <div class="eyebrow" id="marketsEyebrow" style="color:var(--action);">Investigate · Base</div>
          <h1 class="view-title" id="marketsTitle">Check before you sign or trade</h1>
        </div>
        <div class="action-row">
          <span class="pill ok">Practice only · nothing is signed</span>
          <span class="pill" id="acctPill">Practice $—</span>
        </div>
      </div>

      <div class="pax-strip pax-only pro-only" id="paxFilterBar">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="pill" style="border-color:rgba(255,79,0,0.4);color:var(--action);">PredictAsiaX</span>
          <button type="button" class="chip" id="paxAsiaToggle" data-asia="0">Asia Markets</button>
          <button type="button" class="chip" id="paxWatchToggle" data-watch="0">Watchlist ★</button>
          <span class="pax-attr">Market data via PredictAsiaX · Intelligence powered by Tereno</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="pill" id="paxConnPill">PAX: Read-only</span>
          <button type="button" class="btn secondary sm" id="paxConnectBtn">Connect PAX (Device)</button>
        </div>
      </div>

      <div class="term-bar pro-only">
        <div class="seg" role="group" aria-label="Venue" id="termVenues">
          <button type="button" class="subtab pax-only" data-venue="predictasiax">PredictAsiaX</button>
          <button type="button" class="subtab active" data-venue="all">All</button>
          <button type="button" class="subtab" data-venue="base">Base</button>
          <button type="button" class="subtab pm-only" data-venue="polymarket">Polymarket</button>
          <button type="button" class="subtab pm-only" data-venue="kalshi">Kalshi</button>
        </div>
        <label class="term-search"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/></svg><input type="search" id="termSearch" aria-label="Search markets" placeholder="Search token or question" /></label>
      </div>

      <!-- SCREEN 1: WORLD MAP HUB + HOT QUESTS (1:1 with Mockup 01) -->
      <section class="gp-hub gp-only" id="gpBriefing" aria-label="World Map Hub">
        <div class="asia-map-panel">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;position:relative;z-index:5;">
            <div>
              <div class="or-map-label"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor"/><path d="M12 1v6M12 17v6M1 12h6M17 12h6" stroke="currentColor"/></svg>TACTICAL MARKET OVERVIEW · <span id="gpFeedStatus">LIVE FEED</span></div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              <button type="button" class="chip active" id="gpFilterAllPax">All Asia</button>
              <button type="button" class="chip" id="gpFilterWatch">Watch ★</button>
              <button type="button" class="chip" id="gpReplayBtn" title="Resolved PredictAsiaX markets, played blind">▶ Replay</button>
              <button type="button" class="btn secondary sm" id="playModeToggleBtn">Pro Terminal</button>
            </div>
          </div>
          <div class="asia-map-stage">
            <svg class="or-crosshair a" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor"/><path d="M20 2v10M20 28v10M2 20h10M28 20h10" stroke="currentColor"/></svg>
            <svg class="or-crosshair b" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="11" fill="none" stroke="currentColor"/><path d="M20 2v10M20 28v10M2 20h10M28 20h10" stroke="currentColor"/></svg>
            <div class="or-coords" id="orCoords">37.5665° N, 126.9780° E</div>
            <div class="or-scale" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
            <svg class="asia-map-svg" viewBox="0 0 800 460" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <g><path d="M284.9,52.1L280.4,58.0L275.5,58.9L275.3,67.7L272.0,71.6L260.3,68.8L256.0,84.1L253.0,86.0L241.3,89.3L246.6,103.6L242.6,105.7L243.0,110.2L239.4,109.1L236.4,106.2L227.7,105.3L217.9,105.1L215.8,106.0L207.4,102.6L204.0,104.3L203.1,109.0L193.4,106.3L189.5,107.4L188.2,110.9L184.8,112.4L177.0,117.9L174.5,123.5L172.2,123.5L170.6,119.8L163.1,119.6L161.9,113.1L159.1,113.1L159.5,105.0L152.4,99.1L142.3,99.7L135.4,100.9L129.8,93.5L124.9,90.4L115.8,84.4L114.7,83.7L99.5,88.7L99.7,118.5L96.7,118.9L92.6,112.7L88.6,110.4L81.9,112.1L79.3,114.7L79.0,112.8L80.4,109.5L79.3,106.7L72.5,103.9L69.8,96.6L66.5,94.5L66.3,91.9L72.1,92.6L72.3,86.6L77.3,85.2L82.5,86.4L83.5,78.2L82.5,72.9L76.6,73.3L71.6,71.2L64.7,75.0L59.2,76.8L56.2,75.4L56.8,71.0L53.1,65.1L48.7,65.4L43.7,59.4L47.1,52.6L45.4,50.8L50.1,40.7L56.1,46.1L56.9,39.3L69.1,29.1L78.3,28.8L91.3,35.4L98.3,39.2L104.5,35.2L113.9,35.0L121.4,39.9L123.1,37.1L131.4,37.5L132.9,33.1L123.3,26.5L129.0,21.8L127.9,19.2L133.6,16.7L129.3,9.9L132.0,6.5L154.1,3.0L157.0,0.5L171.7,-3.2L177.0,-7.5L187.6,-5.3L189.5,5.2L195.6,2.7L203.2,6.2L202.7,11.6L208.4,11.1L223.2,1.6L221.0,4.8L228.5,12.5L241.7,36.9L244.9,32.0L253.0,37.4L261.5,35.0L264.7,36.7L267.6,42.0L271.7,43.8L274.2,47.7L281.8,46.5Z" data-country="Kazakhstan"/><path d="M99.7,118.5L99.5,88.7L114.7,83.7L115.8,84.4L124.9,90.4L129.8,93.5L135.4,100.9L142.3,99.7L152.4,99.1L159.5,105.0L159.1,113.1L161.9,113.1L163.1,119.6L170.6,119.8L172.2,123.5L174.5,123.5L177.0,117.9L184.8,112.4L188.2,110.9L190.0,111.7L185.0,116.8L189.3,119.8L193.5,117.8L200.5,121.9L193.0,127.5L188.5,126.8L186.1,127.0L185.2,124.8L186.5,121.2L178.6,123.0L176.7,128.0L173.9,132.2L169.0,131.9L167.4,135.2L171.8,137.0L173.0,142.7L169.7,150.2L165.3,148.6L162.0,148.6L162.1,144.0L154.3,140.8L148.1,137.1L144.3,133.5L137.5,128.2L134.6,120.2L132.7,118.8L126.3,119.2L124.0,117.6L123.4,111.2L115.4,107.0L110.5,111.7L105.4,114.4L106.4,118.4Z" data-country="Uzbekistan"/><path d="M601.3,401.9L601.5,421.1L601.5,440.5L596.3,435.6L590.3,434.4L588.8,436.1L581.4,436.3L583.9,431.5L587.6,429.8L586.1,423.3L583.2,418.4L571.8,413.4L566.9,412.9L558.1,407.4L556.3,410.3L554.1,410.8L552.7,408.6L552.7,406.1L548.2,403.2L554.5,401.0L558.7,401.1L558.3,399.6L549.6,399.6L547.3,396.0L542.0,395.0L539.5,392.0L547.5,390.6L550.5,388.7L560.0,391.1L560.9,393.3L562.5,402.8L568.6,406.4L573.6,400.1L580.3,396.6L585.6,396.5L590.6,398.6L595.0,400.7ZM506.8,439.2L507.4,440.4L507.5,442.2L503.6,446.6L498.6,448L497.9,447.2L498.4,445.2L500.9,441.5ZM561.3,427.3L560.7,422.8L561.8,420.7L563.0,418.7L564.3,420.4L564.3,423.2ZM465.0,362.1L461.6,367.4L465.9,373.0L464.9,375.7L471.5,381.2L464.6,381.9L462.6,385.9L462.8,391.2L457.2,395.3L457.0,401.2L454.8,410.2L453.9,408.1L447.2,410.8L444.8,407.1L440.6,406.8L437.7,404.9L430.7,407.0L428.5,404.2L424.7,404.5L419.8,403.8L418.9,395.9L416.0,394.3L413.1,389.2L412.3,384.1L413.0,378.6L416.5,374.7L417.5,378.6L421.5,381.9L425.3,380.7L429.1,381.2L432.5,378.2L435.3,377.7L440.9,379.3L445.7,378.1L448.8,369.9L451.0,367.8L453.1,361.1L459.8,361.1ZM532.8,403.0L539.2,404.8L541.4,409.3L536.4,406.8L531.5,406.4L528.1,406.7L524.1,406.5L525.4,403.3ZM518.0,408.9L513.9,407.8L512.8,405.3L518.8,405.0L520.2,406.9ZM524.3,373.7L524.7,376.9L528.2,377.4L528.7,379.8L528.4,385.0L525.4,384.4L524.5,388.0L526.9,391.1L525.2,391.8L522.9,388.1L521.1,380.5L522.3,375.8ZM494.7,381.3L501.5,381.1L507.4,376.8L508.4,378.1L503.6,384.0L499.2,385.1L493.5,384.0L483.7,384.3L478.5,385.1L477.7,389.6L483.0,394.8L486.2,392.1L497.2,390.1L496.7,392.9L494.1,392.0L491.6,395.5L486.4,397.7L491.9,405.3L490.9,407.3L496.2,414.2L496.1,418.1L493.0,419.8L490.7,417.7L493.5,412.9L487.7,415.2L486.2,413.5L487.0,411.2L482.8,407.8L483.2,402.0L479.3,403.8L479.8,410.7L480.0,419.2L476.3,420.0L473.7,418.3L475.4,412.8L474.5,407.1L472.0,407.1L470.2,403.0L472.6,399.2L473.5,394.5L476.4,385.6L477.7,383.2L482.7,378.8L487.3,380.5ZM479.2,447.3L471.4,443.1L476.9,442.0L480.0,443.8L482.0,445.6L481.7,447.2ZM485.4,437.0L489.3,436.6L494.6,434.4L493.7,437.7L484.9,439.4L477.0,438.7L477.0,436.5L481.7,435.3ZM467.2,436.0L470.8,435.5L472.3,438.1L465.5,439.3L461.4,440.1L458.2,440.0L460.3,436.6L463.5,436.5L465.1,434.4ZM409.5,424.5L410.3,426.6L421.7,427.2L423.0,424.7L433.9,427.6L436.0,431.4L444.9,432.5L452.1,436.1L445.4,438.3L438.9,435.9L433.6,436.1L427.5,435.6L421.9,434.6L415.1,432.3L410.8,431.7L408.3,432.5L397.6,430.0L396.5,427.5L391.1,427.0L395.2,421.3L402.3,421.7L407.1,424.0ZM385.3,392.9L386.3,397.0L388.3,400.3L392.7,400.8L395.5,404.6L394.0,411.9L393.8,421.1L387.3,421.2L382.3,416.3L374.7,411.4L372.2,407.8L367.7,403.0L364.8,398.6L360.3,390.3L355.1,385.4L353.4,380.4L351.2,375.7L345.9,372.0L342.8,367.0L338.4,363.7L332.2,357.1L331.7,354.1L335.5,354.4L344.6,355.5L349.9,361.3L354.4,365.3L357.7,367.8L363.3,374.1L369.3,374.2L374.2,378.3L377.6,383.2L382.1,385.9L379.8,390.7L383.1,392.8Z" data-country="Indonesia"/><path d="M322.8,-473.5L335.5,-482.2L347.0,-463.2L360.6,-429.4L359.1,-400.7L346.3,-397.0L329.8,-405.8L320.0,-417.9L315.5,-441.7L307.5,-448.6ZM376.2,-413.2L391.2,-395.7L389.4,-383.6L356.2,-372.6L366.9,-411.7L371.8,-415.3ZM588.5,-325.6L604.1,-324.5L625.4,-311.8L620.8,-294.6L599.1,-295.2L589.3,-290.0L577.6,-304.7L580.8,-321.0ZM643.9,-306.7L658.7,-300.6L651.9,-291.7L642.5,-293.7L631.5,-302.6L632.9,-310.2ZM594.6,-263.4L600.2,-271.6L607.6,-273.6L616.0,-265.5L616.7,-260.1L607.8,-260.0L595.7,-262.3ZM34.1,-457.5L45.7,-464.1L54.6,-464.6L55.8,-454.7L59.2,-463.4L64.8,-469.5L73.5,-461.5L71.2,-455.9L63.3,-451.2L58.0,-448.5L57.2,-442.8L50.3,-437.1L43.9,-445.3L47.3,-456.4ZM-96.2,3.2L-107.1,3.4L-114.3,2.2L-113.0,-2.1L-104.9,-5.5L-98.7,-3.7L-96.1,-2.0L-96.7,0.7ZM85.2,-271.3L99.4,-290.3L97.8,-300.5L111.0,-312.9L130.4,-328.5L150.1,-333.1L160.2,-342.6L171.6,-346L175.7,-335.8L171.8,-328.0L150.9,-315.9L132.9,-304.7L114.5,-283.3L105.8,-262.6L96.5,-243.4L97.7,-227.5L109.0,-212.6L105.5,-211.0L86.2,-213.3L84.7,-221.4L74.0,-226.3L73.1,-236.5L79.2,-240.6L79.0,-251.3L90.7,-268.7ZM612.6,9.5L614.7,19.0L614.5,28.5L617.0,38.0L622.9,54.2L614.2,51.2L610.5,64.1L616.3,73.0L616.1,79.0L611.6,73.9L607.8,80.5L606.7,73.3L607.4,64.8L606.7,55.3L608.0,48.4L608.3,36.1L604.9,26.8L605.4,13.5L610.8,8.9L608.5,4.3L611.1,2.9ZM-1292.1,-182.5L-1292.1,-182.5L-1277.7,-170.2L-1262.2,-154.7L-1262.7,-145.4L-1258.7,-141.7L-1260.1,-152.5L-1244.1,-150.3L-1232.5,-136.4L-1238.4,-130.2L-1248.1,-128.7L-1248.2,-115.1L-1250.6,-112.3L-1256.1,-112.7L-1260.6,-117.4L-1268.4,-121.5L-1269.7,-127.6L-1275.7,-129.9L-1282.4,-128.1L-1285.6,-133.0L-1284.4,-138.4L-1291.4,-135.0L-1288.8,-128.2L-1292.1,-122.3L-1292.1,-122.3L-1292.1,-182.5ZM831.4,-122.3L831.4,-122.2L823.8,-116.1L816.1,-117.1L821.4,-109.9L825.0,-98.9L827.7,-95.4L828.4,-90.1L826.9,-86.7L815.9,-89.5L799.4,-80.0L794.1,-78.5L785.1,-69.9L776.5,-62.5L774.4,-57.1L765.9,-65.3L750.6,-56.0L747.9,-60.4L742.2,-55.3L734.3,-57.0L732.4,-49.3L725.3,-38.3L725.5,-33.8L732.2,-31.3L731.5,-15.6L726.0,-15.2L723.5,-6.5L725.9,-2.0L715.6,3.1L713.6,14.5L704.7,16.9L703.0,26.7L694.5,35.5L692.3,29.0L689.8,14.9L686.5,-7.4L689.3,-22.1L694.3,-28.6L694.6,-33.7L703.8,-36.2L714.3,-50.5L724.5,-62.6L735.1,-72.2L739.8,-89.8L732.7,-88.8L729.1,-78.4L714.1,-65.0L709.3,-80.0L694.1,-75.8L679.3,-55.7L684.2,-48.6L671.0,-45.6L661.9,-44.4L662.3,-52.7L653.2,-54.5L645.9,-48.8L627.8,-50.8L608.4,-47.3L589.3,-25.6L566.7,-0.7L576.0,0.4L578.9,6.8L584.6,9.0L588.4,4.0L594.9,4.6L603.4,15.6L603.6,23.9L599.0,33.4L598.5,44.5L595.8,58.9L586.9,71.6L584.9,77.6L576.9,87.4L569.0,97.0L565.2,101.8L557.3,106.5L553.6,106.6L549.9,102.7L542.0,108.6L541.1,111.3L541.1,111.3L540.2,109.9L540.2,105.8L543.2,105.6L544.1,96.0L542.5,88.9L547.6,85.9L554.7,87.4L558.7,79.2L560.7,69.8L563.0,66.6L566.1,58.7L556.3,61.3L551.2,64.8L542.3,64.7L539.9,56.4L532.9,50.0L522.6,47.1L520.5,38.1L518.4,32.3L516.2,28.2L512.5,18.5L507.4,14.9L498.5,12L490.7,12.2L483.4,14.0L478.5,18.9L481.7,21.2L481.8,26.5L478.5,29.6L473.2,39.5L473.3,43.6L464.9,49.4L457.9,45.9L450.8,46.7L447.7,43.6L444.2,42.6L435.6,49.1L427.8,50.6L422.4,52.8L415.0,51.4L409.5,51.4L405.9,46.8L400.1,42.4L394.2,41.2L386.8,42.4L381.2,44.1L372.8,40.2L371.7,33.2L364.7,30.8L359.4,29.7L352.8,25.7L346.7,35.5L349.1,41.0L343.3,47.4L334.8,45.1L328.9,44.8L325.0,40.5L318.8,40.3L313.7,37.5L304.7,41.8L293.4,49.7L287.2,51.3L284.9,52.1L281.8,46.5L274.2,47.7L271.7,43.8L267.6,42.0L264.7,36.7L261.5,35.0L253.0,37.4L244.9,32.0L241.7,36.9L228.5,12.5L221.0,4.8L223.2,1.6L208.4,11.1L202.7,11.6L203.2,6.2L195.6,2.7L189.5,5.2L187.6,-5.3L177.0,-7.5L171.7,-3.2L157.0,0.5L154.1,3.0L132.0,6.5L129.3,9.9L133.6,16.7L127.9,19.2L129.0,21.8L123.3,26.5L132.9,33.1L131.4,37.5L123.1,37.1L121.4,39.9L113.9,35.0L104.5,35.2L98.3,39.2L91.3,35.4L78.3,28.8L69.1,29.1L56.9,39.3L56.1,46.1L50.1,40.7L45.4,50.8L47.1,52.6L43.7,59.4L48.7,65.4L53.1,65.1L56.8,71.0L56.2,75.4L59.2,76.8L56.5,81.8L50.8,83.2L45.0,91.9L50.3,99.7L49.8,105.1L56.2,114.5L52.7,117.7L51.6,119.7L49.1,119.2L45.0,114.4L43.3,114.1L39.6,112.3L37.8,109.0L32.3,107.3L28.7,108.6L27.7,107.1L19.7,103.2L11.0,101.9L6.0,100.5L5.3,101.5L-2.1,94.6L-8.9,91.5L-14.0,86.6L-9.7,85.2L-4.8,78.1L-8.1,74.8L0.5,71.2L0.4,69.3L-4.8,70.7L-4.6,66.9L-1.6,64.4L4.0,63.8L4.9,60.8L3.6,55.9L6.0,51.2L6.0,48.6L-2.6,45.6L-6.1,45.7L-9.7,41.4L-14.3,42.8L-21.7,39.6L-21.6,37.7L-23.7,33.7L-28.4,33.2L-28.9,30.3L-27.4,28.4L-31.2,22.9L-37.3,23.9L-39.1,23.4L-40.6,25.6L-42.8,25.2L-44.2,19.0L-45.6,15.7L-44.5,14.8L-39.7,15.2L-37.5,13.0L-39.2,10.4L-43.1,8.6L-42.8,6.8L-45.2,5.0L-48.9,-1.6L-47.6,-4.3L-48.2,-9.2L-54.0,-11.7L-57.1,-10.5L-57.9,-13.1L-64.1,-15.7L-66.0,-22.0L-66.5,-27.3L-69.3,-29.8L-66.8,-33.3L-68.6,-43.7L-64.4,-50.3L-65.3,-52.4L-58.5,-58.8L-64.7,-64.5L-52.1,-80.1L-46.6,-87.4L-44.4,-93.9L-53.1,-102.9L-50.7,-111.6L-56.0,-121.8L-52.1,-134.0L-58.9,-150.7L-53.5,-162.3L-62.5,-172.8L-61.6,-184.2L-56.9,-185.7L-46.8,-192.4L-40.8,-198.3L-31.1,-188.1L-14.9,-184.1L7.3,-165.9L11.8,-158.6L12.2,-148.5L5.6,-140.7L-3.9,-136.8L-30.2,-148.0L-34.6,-146.1L-24.9,-135.3L-24.6,-128.7L-24.2,-114.5L-16.6,-110.3L-12.0,-106.8L-11.2,-113.4L-14.8,-119.3L-11.0,-124.6L3.2,-115.9L8.1,-119.3L4.2,-129.6L17.9,-143.7L23.3,-142.9L28.9,-137.8L32.3,-147.9L27.4,-156.9L30.3,-166.2L25.9,-176.1L42.4,-170.9L45.8,-162.1L38.3,-160.2L38.3,-151.7L43.0,-146.6L52.1,-149.8L53.6,-159.5L65.9,-167.0L86.5,-180.8L90.9,-179.9L85.1,-170.2L92.4,-168.5L96.6,-174.0L107.7,-174.4L116.5,-181.1L123.2,-171.4L129.9,-182.1L123.7,-191.8L126.8,-197.4L144.2,-192.2L152.4,-187.0L173.7,-168.4L177.7,-176.8L171.7,-185.5L171.5,-189.0L164.4,-190.7L166.4,-198.7L163.2,-212.4L163.0,-218.1L173.9,-235.0L177.8,-252.7L182.2,-256.6L197.8,-251.3L199.0,-240.4L193.4,-225.1L197.1,-219.2L199.0,-206.7L197.6,-183.4L204.2,-173.5L201.6,-162.9L190.1,-141.5L196.8,-139.3L199.1,-144.6L205.6,-148.4L207.2,-155.9L212.3,-163.2L208.9,-172.2L211.6,-182.9L205.2,-184.3L203.8,-193.6L208.5,-211.0L200.8,-225.8L211.4,-238.5L210.0,-252.5L213.0,-252.9L216.0,-242.0L213.7,-223.7L220.0,-220.4L217.3,-233.8L227.2,-241.4L239.5,-242.4L250.4,-231.5L245.1,-247.5L244.5,-269.2L254.8,-273.4L269.0,-272.5L281.8,-275.3L277.0,-286.6L283.8,-301.4L290.6,-302.0L302.0,-313.6L317.6,-316.8L319.6,-323.4L335.1,-325.7L339.9,-320.2L353.1,-333.3L364.0,-332.9L365.6,-343.9L371.2,-355.2L385.2,-366.3L395.3,-357.5L387.2,-350.9L400.6,-346.9L402.2,-334.2L407.6,-340.3L424.8,-340.0L438.1,-327.7L442.9,-318.6L441.4,-306.2L434.9,-299.4L419.4,-287.0L414.9,-280.5L422.3,-277.5L431.0,-272.1L436.3,-276.1L439.3,-262.7L441.9,-268.0L451.3,-271.3L470.3,-267.9L471.7,-258.3L496.4,-255.3L496.7,-271.0L509.2,-267.3L518.6,-267.4L528.1,-256.6L530.9,-243.9L527.4,-235.8L534.8,-221.1L544.1,-213.8L549.7,-233.1L559.2,-224.7L569.3,-229.7L580.7,-224.0L585.0,-229.2L594.7,-226.6L590.4,-244.3L598.2,-252.8L625.3,-247.4L651.5,-240.1L656.5,-228.8L671.9,-214.8L695.8,-218.2L707.5,-215.2L712.4,-207.8L711.7,-195.2L719.0,-190.4L726.9,-193.8L737.3,-194.3L748.5,-190.9L759.6,-192.8L769.9,-178.1L777.2,-183.3L772.5,-194.0L775.1,-201.6L793.9,-196.8L806.2,-197.8L823.1,-189.7L831.4,-182.5L831.4,-122.3ZM831.4,-214.6L824.9,-213.7L823.9,-219.4L831.4,-227.1L831.4,-214.6ZM-1292.1,-227.1L-1292.1,-227.1L-1292.1,-227.1L-1291.4,-227.9L-1286.4,-227.8L-1277.8,-222.5L-1278.3,-220.0L-1284.4,-215.7L-1292.1,-214.6L-1292.1,-214.6L-1292.1,-227.1ZM-33.1,80.4L-31.5,78.3L-27.3,80.2L-25.4,80.5L-24.7,82.2L-23.8,82.4L-23.7,83.2L-20.8,85.2L-14.8,84.7L-16.0,87.7L-22.4,89.1L-30.4,93.9L-33.7,92.2L-32.4,88.3L-38.9,85.9L-37.8,84.3L-32.2,81.5Z" data-country="Russia"/><path d="M506.8,439.2L507.5,437.8L512.5,436.4L516.7,436.2L518.5,435.5L520.7,436.2L518.6,437.8L512.4,440.4L507.5,442.2L507.4,440.4Z" data-country="Timor-Leste"/><path d="M374.7,314.1L373.3,306.8L377.1,301.7L384.7,300.6L390.3,301.4L395.1,303.8L397.8,299.6L403.0,301.9L404.4,305.9L403.7,313.2L393.8,317.8L396.4,321.4L390.1,321.9L385.1,324.3L380.1,323.4L377.7,320.3Z" data-country="Cambodia"/><path d="M390.3,301.4L384.7,300.6L377.1,301.7L373.3,306.8L374.7,314.1L369.4,311.3L364.4,311.4L365.3,306.7L360.1,306.7L359.6,313.3L356.4,322.1L354.5,327.4L354.9,331.8L358.7,332L361.1,337.4L362.2,342.6L365.5,346.0L369.1,346.7L372.1,349.7L370.2,352.2L366.3,352.9L365.8,349.8L361.0,347.2L360.0,348.3L357.7,346.0L356.7,343.1L353.5,339.7L350.7,336.9L349.7,340.4L348.6,337.1L349.2,333.3L350.9,327.6L353.8,321.5L357.0,315.8L354.7,310.3L354.8,307.5L354.2,304.1L350.2,299.3L348.8,296.2L350.9,295.1L353.0,289.8L350.6,285.7L346.8,281.2L344.0,275.8L346.5,274.6L349.2,267.9L353.3,267.6L356.8,264.9L360.2,263.4L362.7,265.4L363.1,269.1L367.0,269.4L365.6,276.0L365.7,281.6L372,277.9L373.7,278.9L377.2,278.8L378.4,276.6L382.8,277.0L387.3,282.1L387.7,288.2L392.4,293.5L392.2,298.7Z" data-country="Thailand"/><path d="M403.0,301.9L397.8,299.6L395.1,303.8L390.3,301.4L392.2,298.7L392.4,293.5L387.7,288.2L387.3,282.1L382.8,277.0L378.4,276.6L377.2,278.8L373.7,278.9L372,277.9L365.7,281.6L365.6,276.0L367.0,269.4L363.1,269.1L362.7,265.4L360.2,263.4L361.4,261.1L366.5,257.0L367.0,258.5L370.1,258.7L369.2,251.4L372.3,250.5L375.7,255.5L378.4,261.2L385.6,261.3L387.9,266.8L384.2,268.4L382.5,270.7L389.5,274.4L394.4,281.7L398.2,287.2L402.6,291.4L404.1,295.8Z" data-country="Laos"/><path d="M360.2,263.4L356.8,264.9L353.3,267.6L349.2,267.9L346.5,274.6L344.0,275.8L346.8,281.2L350.6,285.7L353.0,289.8L350.9,295.1L348.8,296.2L350.2,299.3L354.2,304.1L354.8,307.5L354.7,310.3L357.0,315.8L353.8,321.5L350.9,327.6L350.4,323.2L352.2,318.6L350.2,315.0L350.7,308.4L348.3,305.3L346.4,298.0L345.3,290.3L342.8,285.2L338.9,288.2L332.2,292.6L328.9,292.1L325.2,290.6L327.2,283.0L326.0,277.2L321.4,270.0L322.1,267.8L318.6,267.0L314.5,261.8L314.1,256.7L316.1,257.7L316.3,253.2L319.2,251.6L318.5,248.9L319.9,246.8L320.1,240.1L324.7,241.6L327.4,236.2L327.7,233.1L330.9,227.6L330.7,223.8L338.4,219.2L342.6,220.4L342.1,216.3L344.2,215.1L343.7,212.6L347.2,212.1L349.1,216.0L351.7,217.6L351.9,222.7L351.6,228.1L346.1,233.6L345.4,241.3L351.6,240.2L353.0,246.1L356.7,247.4L355.0,252.7L359.4,255.0L361.9,256.2L366.3,254.4L366.5,257.0L361.4,261.1Z" data-country="Myanmar"/><path d="M385.1,324.3L390.1,321.9L396.4,321.4L393.8,317.8L403.7,313.2L404.4,305.9L403.0,301.9L404.1,295.8L402.6,291.4L398.2,287.2L394.4,281.7L389.5,274.4L382.5,270.7L384.2,268.4L387.9,266.8L385.6,261.3L378.4,261.2L375.7,255.5L372.3,250.5L375.5,248.9L380.1,248.9L385.9,248.2L390.9,244.8L393.8,247.2L399.2,248.3L398.2,252.0L401.0,254.6L407.0,256.3L399.1,261.7L394.2,267.6L392.9,271.9L397.4,278.5L402.9,286.6L408.3,290.4L411.9,295.3L414.6,306.6L413.8,317.2L408.8,321.2L402.1,325.0L397.3,330.0L389.9,335.6L387.8,331.8L389.4,327.7Z" data-country="Vietnam"/><path d="M541.1,111.3L541.1,111.3L541.1,111.3ZM540.2,109.9L541.1,111.3L538.8,110.8L536.3,113.5L534.5,116.2L534.7,121.8L531.7,123.5L530.6,124.9L528.4,127.2L524.5,128.5L521.9,130.5L521.7,133.8L521.0,134.7L523.4,135.9L526.7,139.2L525.9,141.1L523.4,141.5L519.2,141.9L516.9,145.3L514.3,145.0L513.9,145.7L511.0,144.3L510.3,145.7L508.6,146.3L508.4,144.9L506.8,144.2L505.3,143.0L506.9,139.7L508.3,138.8L507.7,137.4L509.2,133.3L508.9,132.1L505.4,131.3L502.6,129.2L507.4,124.2L513.9,120.1L518.0,114.5L520.8,116.9L525.9,117.2L525.0,113.1L534.1,109.6L536.4,105.1Z" data-country="North Korea"/><path d="M513.9,145.7L514.3,145.0L516.9,145.3L519.2,141.9L523.4,141.5L525.9,141.1L526.7,139.2L531.8,148.1L533.3,152.9L533.3,161.3L531.1,165.3L525.7,166.6L521.0,169.6L515.7,170.2L515.1,166.3L516.1,160.9L513.6,153.3L517.9,152.1Z" data-country="South Korea"/><path d="M287.2,51.3L293.4,49.7L304.7,41.8L313.7,37.5L318.8,40.3L325.0,40.5L328.9,44.8L334.8,45.1L343.3,47.4L349.1,41.0L346.7,35.5L352.8,25.7L359.4,29.7L364.7,30.8L371.7,33.2L372.8,40.2L381.2,44.1L386.8,42.4L394.2,41.2L400.1,42.4L405.9,46.8L409.5,51.4L415.0,51.4L422.4,52.8L427.8,50.6L435.6,49.1L444.2,42.6L447.7,43.6L450.8,46.7L457.9,45.9L455.0,52.8L450.8,61.7L452.4,65.3L455.7,64.2L461.5,65.6L466.0,62.3L470.8,65.1L476.1,71.2L475.5,74.3L470.8,73.3L462.2,74.4L458.1,76.9L453.8,82.5L444.8,85.8L438.9,90.2L432.8,88.5L429.5,87.8L426.4,93.1L428.3,96.3L429.3,99.0L425.1,101.7L420.9,106.1L414.0,108.9L405.2,109.2L395.7,111.9L388.8,116.2L386.2,113.7L379.0,113.8L370.3,108.9L364.5,107.7L356.6,108.8L344.4,107.0L338,107.2L334.5,102.4L331.8,94.9L328.2,94.0L321.0,88.8L313.1,87.6L306.1,86.2L304.0,82.6L306.2,72.6L302.1,65.6L293.7,62.3L288.8,57.6Z" data-country="Mongolia"/><path d="M343.7,212.6L344.2,215.1L342.1,216.3L342.6,220.4L338.4,219.2L330.7,223.8L330.9,227.6L327.7,233.1L327.4,236.2L324.7,241.6L320.1,240.1L319.9,246.8L318.5,248.9L319.2,251.6L316.3,253.2L313.1,243.0L311.5,243.0L310.6,247.1L307.3,243.8L309.2,240.1L311.8,239.8L314.5,234.3L311.1,233.2L305.7,233.2L300.0,232.4L299.5,227.8L296.7,227.5L292.0,224.6L289.9,229.1L294.2,232.6L290.5,235.0L289.2,237.3L292.8,239.1L291.8,243.0L293.9,247.8L294.8,253.1L293.9,255.4L289.9,255.3L282.7,256.6L283.0,261.4L279.8,265.1L271.4,269.3L264.7,276.7L260.3,280.6L254.4,284.6L254.4,287.4L251.5,289.0L246.2,291.2L243.4,291.5L241.6,296.2L242.9,304.1L243.2,309.1L240.7,314.9L240.7,325.1L237.6,325.4L234.9,329.9L236.7,331.9L231.3,333.6L229.4,337.6L227.0,339.4L221.4,333.8L218.7,325.4L216.4,319.4L214.4,316.5L211.2,310.7L209.7,303.1L208.7,299.3L203.4,290.9L200.9,279.0L199.1,271.0L199.2,263.4L198.0,257.5L189.4,261.3L185.3,260.5L177.6,252.9L180.4,250.5L178.7,248.0L171.8,242.6L175.7,238.3L188.7,238.3L187.5,232.7L184.2,229.4L183.5,224.3L179.7,221.4L186.2,214.4L193.0,214.9L199.2,207.9L202.9,201.0L208.6,194.1L208.5,189.2L213.5,185.2L208.8,181.7L206.7,177.0L204.6,170.8L207.5,167.7L216.5,169.4L223.1,168.3L228.8,162.3L235.1,170.7L234.5,176.5L236.8,180.1L236.7,183.7L232.4,182.8L234.1,190.4L239.9,194.8L248.1,199.6L244.3,202.7L242.0,209.0L247.7,211.6L253.3,214.8L261.0,218.6L269.1,219.4L272.5,222.8L277.0,223.4L284.1,225.0L289.0,224.9L289.7,222.2L289.0,218.0L289.4,215.2L293.0,213.8L293.5,219.0L293.6,220.3L299.0,222.8L302.7,221.8L307.7,222.3L312.5,222.1L312.9,218.0L310.5,215.9L315.3,215.0L320.6,210.0L327.4,205.8L332.4,207.4L336.6,204.6L339.4,208.8L337.4,211.6Z" data-country="India"/><path d="M316.3,253.2L316.1,257.7L314.1,256.7L314.5,261.8L312.8,258.5L312.4,255.3L311.3,252.2L308.9,248.5L303.4,248.3L304.0,250.9L302.1,254.5L299.6,253.2L298.7,254.3L297.1,253.6L294.8,253.1L293.9,247.8L291.8,243.0L292.8,239.1L289.2,237.3L290.5,235.0L294.2,232.6L289.9,229.1L292.0,224.6L296.7,227.5L299.5,227.8L300.0,232.4L305.7,233.2L311.1,233.2L314.5,234.3L311.8,239.8L309.2,240.1L307.3,243.8L310.6,247.1L311.5,243.0L313.1,243.0Z" data-country="Bangladesh"/><path d="M310.5,215.9L312.9,218.0L312.5,222.1L307.7,222.3L302.7,221.8L299.0,222.8L293.6,220.3L293.5,219.0L297.4,214.1L300.6,212.4L304.8,213.9L307.9,214.1Z" data-country="Bhutan"/><path d="M289.4,215.2L289.0,218.0L289.7,222.2L289.0,224.9L284.1,225.0L277.0,223.4L272.5,222.8L269.1,219.4L261.0,218.6L253.3,214.8L247.7,211.6L242.0,209.0L244.3,202.7L248.1,199.6L250.5,198.0L255.2,200.1L261.2,204.5L264.5,205.5L266.5,208.7L271.1,210.0L275.9,213.0L282.5,214.5Z" data-country="Nepal"/><path d="M228.8,162.3L223.1,168.3L216.5,169.4L207.5,167.7L204.6,170.8L206.7,177.0L208.8,181.7L213.5,185.2L208.5,189.2L208.6,194.1L202.9,201.0L199.2,207.9L193.0,214.9L186.2,214.4L179.7,221.4L183.5,224.3L184.2,229.4L187.5,232.7L188.7,238.3L175.7,238.3L171.8,242.6L167.4,241.0L165.7,236.3L161.1,231.3L150.2,232.6L140.7,232.7L132.4,233.6L134.6,226.0L143.1,222.6L142.6,219.6L139.8,218.5L139.6,212.6L134.0,209.6L131.6,205.6L128.7,202.0L138.6,205.5L144.5,204.5L148.0,205.3L149.2,203.8L153.3,204.4L161.0,201.6L161.2,195.8L164.4,191.9L168.8,191.9L169.5,190.0L174.0,189.1L176.2,189.7L178.5,187.8L178.2,183.6L180.7,179.3L184.4,177.6L182.1,172.9L187.7,173.1L189.3,170.5L189.1,167.8L192.0,164.8L191.4,161.1L190.0,158.1L193.4,154.9L199.7,153.3L206.5,152.5L209.5,151.1L213.0,150.3L217.3,153.7L219.0,159.4Z" data-country="Pakistan"/><path d="M162.0,148.6L165.3,148.6L169.7,150.2L171.5,151.1L175.8,148.7L177.8,150.2L179.7,146.8L183.2,146.9L184.1,145.8L184.7,142.8L187.3,140.2L190.5,141.9L189.8,144.2L191.6,144.5L191.1,150.8L193.4,153.2L195.5,151.6L198.1,150.9L201.7,147.6L205.8,148.1L211.9,148.2L213.0,150.3L209.5,151.1L206.5,152.5L199.7,153.3L193.4,154.9L190.0,158.1L191.4,161.1L192.0,164.8L189.1,167.8L189.3,170.5L187.7,173.1L182.1,172.9L184.4,177.6L180.7,179.3L178.2,183.6L178.5,187.8L176.2,189.7L174.0,189.1L169.5,190.0L168.8,191.9L164.4,191.9L161.2,195.8L161.0,201.6L153.3,204.4L149.2,203.8L148.0,205.3L144.5,204.5L138.6,205.5L128.7,202.0L134.0,195.8L133.6,191.4L129.1,190.2L128.6,185.8L126.7,180.2L129.2,176.4L126.6,175.3L128.3,170.1L130.7,161.2L136.7,163.9L141.1,162.9L142.4,159.6L147.0,158.6L150.3,156.3L151.5,150.4L156.5,149.0L157.4,146.4L160.2,148.4Z" data-country="Afghanistan"/><path d="M79.3,114.7L81.9,112.1L88.6,110.4L92.6,112.7L96.7,118.9L99.7,118.5L106.4,118.4L105.4,114.4L110.5,111.7L115.4,107.0L123.4,111.2L124.0,117.6L126.3,119.2L132.7,118.8L134.6,120.2L137.5,128.2L144.3,133.5L148.1,137.1L154.3,140.8L162.1,144.0L162.0,148.6L160.2,148.4L157.4,146.4L156.5,149.0L151.5,150.4L150.3,156.3L147.0,158.6L142.4,159.6L141.1,162.9L136.7,163.9L130.7,161.2L130.2,155.0L125.8,154.7L119.0,148.2L114.3,147.4L107.8,143.6L103.6,142.9L101.0,144.3L97.0,144.1L92.9,148.4L87.7,149.8L86.6,144.5L87.4,136.7L82.8,134.1L84.3,128.8L80.4,128.4L81.7,121.9L87.3,123.8L92.5,121.3L88.2,116.6L86.5,112.0L81.7,114.1L81.1,119.8Z" data-country="Turkmenistan"/><path d="M252.0,342.0L251.2,348.2L248.7,349.9L243.6,351.2L240.8,346.5L239.7,338.0L242.4,328.3L246.5,331.6L249.2,335.8Z" data-country="Sri Lanka"/><path d="M415.4,277.3L410.5,275.4L410.4,270.0L413.3,267.2L419.7,265.4L423.1,265.6L424.4,268.0L421.8,270.7L420.5,274.3ZM243.0,110.2L242.6,105.7L246.6,103.6L241.3,89.3L253.0,86.0L256.0,84.1L260.3,68.8L272.0,71.6L275.3,67.7L275.5,58.9L280.4,58.0L284.9,52.1L287.2,51.3L288.8,57.6L293.7,62.3L302.1,65.6L306.2,72.6L304.0,82.6L306.1,86.2L313.1,87.6L321.0,88.8L328.2,94.0L331.8,94.9L334.5,102.4L338,107.2L344.4,107.0L356.6,108.8L364.5,107.7L370.3,108.9L379.0,113.8L386.2,113.7L388.8,116.2L395.7,111.9L405.2,109.2L414.0,108.9L420.9,106.1L425.1,101.7L429.3,99.0L428.3,96.3L426.4,93.1L429.5,87.8L432.8,88.5L438.9,90.2L444.8,85.8L453.8,82.5L458.1,76.9L462.2,74.4L470.8,73.3L475.5,74.3L476.1,71.2L470.8,65.1L466.0,62.3L461.5,65.6L455.7,64.2L452.4,65.3L450.8,61.7L455.0,52.8L457.9,45.9L464.9,49.4L473.3,43.6L473.2,39.5L478.5,29.6L481.8,26.5L481.7,21.2L478.5,18.9L483.4,14.0L490.7,12.2L498.5,12L507.4,14.9L512.5,18.5L516.2,28.2L518.4,32.3L520.5,38.1L522.6,47.1L532.9,50.0L539.9,56.4L542.3,64.7L551.2,64.8L556.3,61.3L566.1,58.7L563.0,66.6L560.7,69.8L558.7,79.2L554.7,87.4L547.6,85.9L542.5,88.9L544.1,96.0L543.2,105.6L540.2,105.8L540.2,109.9L536.4,105.1L534.1,109.6L525.0,113.1L525.9,117.2L520.8,116.9L518.0,114.5L513.9,120.1L507.4,124.2L502.6,129.2L494.4,131.4L490.0,135.0L483.7,137.1L486.8,133.6L485.6,130.6L490.3,125.4L487.1,121.3L482.0,124.1L475.3,129.4L471.7,134.4L465.9,134.7L462.9,138.3L466.0,143.4L470.8,144.6L471.0,147.9L475.7,150.1L482.3,144.8L487.6,147.7L491.4,147.9L492.3,151.8L484.0,153.8L481.2,157.8L475.5,161.4L472.5,166.5L478.8,170.4L481.1,177.4L484.7,183.9L488.7,189.2L488.6,194.4L484.9,196.2L486.3,199.9L489.8,202.0L488.9,207.5L487.4,212.8L484.1,213.4L479.8,220.6L475.0,229.3L469.5,237.1L461.4,243.0L453.2,248.4L446.6,249.2L443.0,252.0L440.9,249.9L437.6,253.1L429.4,256.3L423.1,257.2L421.1,263.9L417.8,264.3L416.3,259.7L417.7,257.3L409.8,255.2L407.0,256.3L401.0,254.6L398.2,252.0L399.2,248.3L393.8,247.2L390.9,244.8L385.9,248.2L380.1,248.9L375.5,248.9L372.3,250.5L369.2,251.4L370.1,258.7L367.0,258.5L366.5,257.0L366.3,254.4L361.9,256.2L359.4,255.0L355.0,252.7L356.7,247.4L353.0,246.1L351.6,240.2L345.4,241.3L346.1,233.6L351.6,228.1L351.9,222.7L351.7,217.6L349.1,216.0L347.2,212.1L343.7,212.6L337.4,211.6L339.4,208.8L336.6,204.6L332.4,207.4L327.4,205.8L320.6,210.0L315.3,215.0L310.5,215.9L307.9,214.1L304.8,213.9L300.6,212.4L297.4,214.1L293.5,219.0L293.0,213.8L289.4,215.2L282.5,214.5L275.9,213.0L271.1,210.0L266.5,208.7L264.5,205.5L261.2,204.5L255.2,200.1L250.5,198.0L248.1,199.6L239.9,194.8L234.1,190.4L232.4,182.8L236.7,183.7L236.8,180.1L234.5,176.5L235.1,170.7L228.8,162.3L219.0,159.4L217.3,153.7L213.0,150.3L211.9,148.2L211.0,143.9L211.2,141.0L207.6,139.3L205.7,140.0L204.2,133.0L205.9,131.3L205.1,129.5L210.7,125.8L214.8,124.3L221.0,125.4L223.3,120.4L230.8,119.4L232.9,116.3L242.2,112.0Z" data-country="China"/><path d="M487.9,238.1L484.4,248.4L481.9,253.6L478.8,248.2L478.1,243.5L481.6,237.1L486.3,232.2L489.0,234.1Z" data-country="Taiwan"/><path d="M482.4,310.9L479.4,306.3L484.4,306.5L486.5,308.7L484.9,314.0ZM492.7,327.3L494.2,325.6L494.8,321.9L498.1,321.6L497.2,325.6L501.5,319.8L501.0,325.5L498.8,327.5L497.0,331.3L495.1,333.1L491.5,328.9ZM515.1,336.7L515.7,340.6L516.0,344.0L514.0,349.4L511.9,343.4L509.1,346.4L511.0,350.8L509.3,353.5L502.4,350.1L500.7,345.8L502.5,343.0L498.8,340.1L496.9,342.6L494.1,342.4L489.8,345.7L488.8,344.0L491.1,338.9L494.8,337.3L498.0,335.0L500.1,337.7L504.6,336.1L505.6,333.4L509.7,333.3L509.4,328.7L514.2,331.5L514.7,334.5ZM468.6,331.3L460.8,337.0L463.7,332.8L467.9,329.1L471.5,325.0L474.6,319.0L475.6,323.9L471.7,327.2ZM491.3,277.1L490.3,279.7L492.3,284.1L490.7,289.3L487.3,291.3L486.4,296.2L487.7,301.1L490.8,301.8L493.4,301.0L500.8,304.4L500.2,307.7L502.1,309.2L501.5,311.9L496.9,309.0L494.7,305.8L493.2,308.0L489.5,304.4L484.1,305.3L481.2,304L481.5,301.4L483.3,299.9L481.6,298.5L480.8,300.7L477.9,297.2L477.0,294.5L476.8,288.6L479.2,290.7L479.8,281.0L481.7,275.4L485.3,275.4L488.9,277.2L490.7,275.6ZM489.5,318.7L488.6,315.8L492.1,317.7L495.9,317.7L495.8,320.2L493.0,322.8L489.3,324.6L489.1,321.8ZM509.9,314.2L511.6,320.9L507.0,319.3L507.1,321.4L508.6,325.1L505.8,326.4L505.5,322.2L503.8,321.9L502.9,318.2L506.3,318.7L506.2,316.4L502.6,311.8L508.3,312.0Z" data-country="Philippines"/><path d="M360.0,348.3L361.0,347.2L365.8,349.8L366.3,352.9L370.2,352.2L372.1,349.7L373.5,350.3L377.0,353.9L379.4,357.8L379.8,361.8L379.1,364.5L379.7,366.5L380.1,370.0L382.2,371.7L384.5,376.9L384.4,378.9L380.3,379.3L374.7,374.9L367.7,370.2L367.0,367.2L363.6,363.2L362.8,358.4L360.7,355.1L361.3,350.8ZM465.0,362.1L459.8,361.1L453.1,361.1L451.0,367.8L448.8,369.9L445.7,378.1L440.9,379.3L435.3,377.7L432.5,378.2L429.1,381.2L425.3,380.7L421.5,381.9L417.5,378.6L416.5,374.7L420.8,376.7L425.4,375.6L426.5,370.6L429.1,369.5L436.1,368.2L440.4,363.5L443.3,359.8L446.0,362.8L447.2,360.8L450.0,361.0L450.4,357.2L450.6,354.3L455.2,350.2L458.1,345.6L460.5,345.5L463.6,348.5L463.8,351.1L467.7,352.8L472.6,354.6L472.2,356.9L468.3,357.2L469.3,360.1Z" data-country="Malaysia"/><path d="M450.6,354.3L450.4,357.2L450.0,361.0L447.2,360.8L446.0,362.8L443.3,359.8L445.6,357.6Z" data-country="Brunei"/><path d="M606.5,134.9L601.1,142.5L601.2,150.2L599.0,156.1L600.0,159.8L596.9,164.9L589.4,168.2L579.0,168.7L570.6,176.8L566.7,174.1L566.4,168.8L556.2,170.3L549.2,173.7L542.3,173.8L548.3,179.0L544.3,190.9L540.5,193.8L537.6,191.1L539.1,184.9L535.4,182.8L533.0,178.0L538.5,175.8L541.6,171.4L547.6,167.6L551.9,162.7L563.6,160.6L569.9,162.0L576.1,149.0L580.0,152.5L588.7,145.1L592.1,142.2L595.8,133.0L594.8,124.3L597.2,119.4L603.5,117.9L606.7,128.7ZM622.6,97.2L626.8,93.7L628.1,102.9L619.4,105.1L614.2,113.1L605.0,107.6L601.7,116.3L595.2,116.4L594.4,108.5L597.3,102.3L603.6,101.9L605.3,90.5L607.1,84.0L614.0,92.7L618.5,95.4ZM550.4,176.8L553.7,172.6L557.1,173.4L559.5,170.4L563.8,171.9L564.6,174.4L561.3,178.7L558.8,176.4L555.8,178.0L554.2,182.2L550.4,180.2Z" data-country="Japan"/></g>
              <g stroke="rgba(255,79,0,0.45)" stroke-width="1.2" stroke-dasharray="4 6" fill="none">
                <path d="M225 259 L456 169 L519 147 L594 161"/>
                <path d="M456 169 L487 234 L382 379"/>
                <path d="M519 147 L487 234"/>
              </g>
            </svg>
            <button type="button" class="map-node" style="left:74.2%;top:35.0%;" data-map-region="japan"><span class="map-dot"></span><span class="map-tag">JAPAN <em id="cntJapan">LIVE</em></span></button>
            <button type="button" class="map-node c" style="left:64.8%;top:32.0%;" data-map-region="korea"><span class="map-dot"></span><span class="map-tag">KOREA <em id="cntKorea">LIVE</em></span></button>
            <button type="button" class="map-node" style="left:57.0%;top:36.8%;" data-map-region="china"><span class="map-dot"></span><span class="map-tag">GREATER CHINA <em id="cntChina">LIVE</em></span></button>
            <button type="button" class="map-node c" style="left:47.8%;top:82.3%;" data-map-region="sea"><span class="map-dot"></span><span class="map-tag">SEA <em id="cntSea">LIVE</em></span></button>
            <button type="button" class="map-node" style="left:28.1%;top:56.3%;" data-map-region="india"><span class="map-dot"></span><span class="map-tag">INDIA <em id="cntIndia">LIVE</em></span></button>
            <button type="button" class="map-node c" style="left:60.8%;top:50.9%;" data-map-region="esports"><span class="map-dot"></span><span class="map-tag">ESPORTS <em id="cntEsports">LIVE</em></span></button>
          </div>
        </div>

        <div class="hot-quests-col">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="or-hq-title" id="gpHotLabel"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2"/></svg>HOT QUESTS</span>
            <input type="search" id="gpSearch" aria-label="Filter radar targets" placeholder="Scan quests…" style="height:28px;min-height:28px;width:150px;padding:0 8px;font-family:var(--mono);font-size:11px;background:#08080D;border:1px solid var(--line-2);color:var(--bone);" />
          </div>
          <div class="gp-radar-grid" id="gpRadarGrid">
            <div class="empty">Scanning live PredictAsiaX markets…</div>
          </div>
        </div>
      </section>

      <div class="terminal">
        <section class="tpanel" id="termListPanel" aria-label="Markets list">
          <div class="tpanel-head"><span class="eyebrow">Markets</span><span class="card-sub mono" id="termCount">…</span></div>
          <div class="term-list" id="termList"><div class="empty" style="padding:16px;">Loading live markets…</div></div>
          <div class="card-sub" id="termErrors" style="padding:10px 16px;position:relative;z-index:1;"></div>
        </section>

        <section class="tpanel" id="termMainPanel" aria-labelledby="termTitle">
          <div class="term-main-head">
            <div style="flex:1 1 280px;min-width:0;">
              <div class="or-kicker" id="orKicker"></div>
              <div class="trow-meta" id="termSub">—</div>
              <div class="term-title" id="termTitle">Pick a market</div>
            </div>
            <div class="term-stat"><div class="label t-dim">Price</div><div class="v term-price" id="termPrice">—</div></div>
            <div class="term-stat"><div class="label t-dim">24h</div><div class="v" id="termChg">—</div></div>
            <div class="term-stat"><div class="label t-dim">Volume 24h</div><div class="v" id="termVol">—</div></div>
            <div class="term-stat"><div class="label t-dim">Liquidity</div><div class="v" id="termLiq">—</div></div>
          </div>
          <div class="tug-bar lg" id="gpTugBar" style="display:none;"><div class="tug-yes-fill" id="gpTugYesFill" style="width:50%"></div><div class="tug-no-fill"></div><div class="tug-spark" id="gpTugSpark" style="left:50%"></div><div class="tug-labels"><span class="tug-yes-lbl" id="gpTugYes">YES 50¢</span><span class="tug-no-lbl" id="gpTugNo">NO 50¢</span></div></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 16px 0;position:relative;z-index:1;">
            <div style="display:flex;align-items:center;gap:8px;">
              <button type="button" class="btn secondary sm gp-only" id="gpBackRadarBtn">← Hub</button>
              <div class="seg" role="group" aria-label="Range" id="termRange">
                <button type="button" class="subtab" data-range="1D">1D</button>
                <button type="button" class="subtab active" data-range="1W">1W</button>
                <button type="button" class="subtab" data-range="1M">1M</button>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn secondary sm gp-only" id="gpScanTerenoBtn">⚡ Scan Tereno</button>
              <button type="button" class="btn secondary sm gp-only" id="gpToggleObBtn">Rules &amp; Book</button>
              <a id="termLink" class="docs-link" href="#" target="_blank" rel="noreferrer" style="font-size:12px;">Open on PAX ↗</a>
            </div>
          </div>
          <div class="chart-wrap">
            <canvas id="termChart" aria-label="Price chart" role="img"></canvas>
            <div class="chart-tip" id="chartTip"></div>
            <div class="chart-empty" id="chartEmpty">Pick a market to load its chart.</div>
            <div class="or-chart-meta" id="orChartMeta"></div>
            <div class="chart-mark" aria-hidden="true"><svg class="barcode" viewBox="0 0 1260 100" preserveAspectRatio="none" aria-hidden="true"><rect x="0" y="0" width="25" height="100" fill="currentColor"/><rect x="37" y="0" width="13" height="100" fill="currentColor"/><rect x="75" y="0" width="12" height="100" fill="currentColor"/><rect x="137" y="0" width="13" height="100" fill="currentColor"/><rect x="175" y="0" width="50" height="100" fill="currentColor"/><rect x="237" y="0" width="13" height="100" fill="currentColor"/><rect x="274" y="0" width="13" height="100" fill="currentColor"/><rect x="299" y="0" width="25" height="100" fill="currentColor"/><rect x="349" y="0" width="13" height="100" fill="currentColor"/><rect x="412" y="0" width="12" height="100" fill="currentColor"/><rect x="449" y="0" width="13" height="100" fill="currentColor"/><rect x="487" y="0" width="49" height="100" fill="currentColor"/><rect x="549" y="0" width="12" height="100" fill="currentColor"/><rect x="574" y="0" width="25" height="100" fill="currentColor"/><rect x="624" y="0" width="12" height="100" fill="currentColor"/><rect x="686" y="0" width="25" height="100" fill="currentColor"/><rect x="761" y="0" width="12" height="100" fill="currentColor"/><rect x="786" y="0" width="12" height="100" fill="currentColor"/><rect x="823" y="0" width="13" height="100" fill="currentColor"/><rect x="873" y="0" width="50" height="100" fill="#FF4F00"/><rect x="936" y="0" width="12" height="100" fill="currentColor"/><rect x="961" y="0" width="12" height="100" fill="currentColor"/><rect x="986" y="0" width="12" height="100" fill="currentColor"/><rect x="1048" y="0" width="25" height="100" fill="currentColor"/><rect x="1098" y="0" width="25" height="100" fill="currentColor"/><rect x="1160" y="0" width="38" height="100" fill="currentColor"/><rect x="1210" y="0" width="13" height="100" fill="currentColor"/><rect x="1235" y="0" width="25" height="100" fill="currentColor"/></svg></div>
          </div>
          <div class="gp-stage-bar gp-only">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="mono" style="font-size:10.5px;color:var(--cyan);">TERENO ORACLE</span>
              <div class="buff-row" id="arenaBuffs" style="margin:0;"></div>
            </div>
            <button type="button" class="btn secondary sm" id="gpGoLiveBtn">Live / Loot View →</button>
          </div>
          <div class="term-check">
            <div style="display:flex;flex-direction:column;gap:4px;min-width:0;">
              <span class="checked-by">Checked by <svg class="tmark" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="1" height="12" fill="currentColor"/><rect x="3" y="0" width="1" height="12" fill="currentColor"/><rect x="6" y="0" width="4" height="12" fill="#FF4F00"/><rect x="11" y="0" width="1" height="12" fill="currentColor"/></svg> tereno</span>
              <span id="termCheck" style="font-size:14px;">Not checked yet. NAMI reuses a shared result if another agent already verified it.</span>
            </div>
            <button type="button" class="btn secondary sm" id="termWatchBtn" title="Toggle watchlist">☆ Watch</button>
            <button type="button" class="btn secondary sm" id="termCheckBtn">Check with tereno</button>
          </div>
          <div id="paxDetailPanel" style="display:none;">
            <div class="pax-ob-grid">
              <div><div class="label t-dim" style="margin-bottom:4px;">Order Book · Bids (YES)</div><div id="paxBids">—</div></div>
              <div><div class="label t-dim" style="margin-bottom:4px;">Order Book · Asks (YES)</div><div id="paxAsks">—</div></div>
            </div>
            <div style="padding:10px 16px;border-top:1px solid var(--line);font-size:12px;color:var(--muted);">
              <div><strong>Resolution rules:</strong> <span id="paxResText">—</span></div>
              <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <span class="pax-attr">Market data via PredictAsiaX · Intelligence powered by Tereno</span>
                <button type="button" class="btn secondary sm" id="paxSimQuoteBtn">Preview Tereno PAX Quote ($1 sim)</button>
              </div>
              <pre id="paxSimOut" style="display:none;margin-top:8px;padding:8px;border-radius:0;background:#08080D;border:1px solid rgba(0,240,255,0.28);color:#E7E4DC;font-size:11px;overflow:auto;max-height:180px;"></pre>
            </div>
          </div>
        </section>

        <aside class="tpanel term-ticket" id="termTicketPanel" aria-label="Order ticket">
          <div class="or-commit-head"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l5-1 10-10-4-4L5 15z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M13 7l4 4" stroke="currentColor" stroke-width="2"/></svg>COMMIT YOUR MOVE</div>
          <div class="tpanel-head"><span class="eyebrow" style="color:var(--action);">Commit Your Move</span><span class="pill ok" style="padding:4px 10px;">Practice · 18+</span></div>
          <div class="ticket">
            <div class="side-seg" role="group" aria-label="Side" id="sideSeg"></div>
            <label class="label" for="orderSize">Stake (USD)</label>
            <div class="amount"><input type="text" inputmode="decimal" id="orderSize" value="1" /><span class="card-sub">USD</span></div>
            <div class="quick" id="quickSizes"></div>
            <div class="card-sub" id="stakeLockWhy" style="min-height:0;"></div>
            <div class="conf-seg" id="confSeg"></div>
            <div id="orderCalc"></div>
            <div class="buff-row" id="ticketBuffs"></div>
            <div class="checklist" id="ticketChecks"></div>
            <button type="button" class="hold-seal-btn gp-only" id="holdSealBtn"><div class="hold-seal-fill" id="holdSealFill"></div><span id="holdSealLabel">HOLD TO SEAL · $1 YES</span></button>
            <button type="button" class="btn accent lg glow pro-only" id="orderBtn">Place practice order</button>
            <div class="order-tl gp-only" id="gpOrderTimeline">
              <div class="order-tl-step" data-tl="sealed">SEALED</div>
              <div class="order-tl-step" data-tl="sent">SENT</div>
              <div class="order-tl-step" data-tl="open">OPEN</div>
              <div class="order-tl-step" data-tl="partial">PARTIAL</div>
              <div class="order-tl-step" data-tl="filled">FILLED</div>
              <div class="order-tl-step" data-tl="resolved">RESOLVED</div>
            </div>
            <div class="card-sub" style="line-height:1.45;">Practice / sandbox only — not financial advice. Holding seals your explicit intent; NAMI still confirms in her window.</div>
          </div>
          <div class="acct">
            <div><div class="label t-dim">Cash</div><div class="v" id="acctCash">—</div></div>
            <div><div class="label t-dim">Equity</div><div class="v" id="acctEq">—</div></div>
            <div><div class="label t-dim">P&amp;L</div><div class="v" id="acctPnl">—</div></div>
          </div>
        </aside>

        <!-- STAGE 04 COMPANION PANEL: Mission Telemetry, Order Timeline & PAX Sandbox Quote/Receipt -->
        <section class="tpanel" id="gpReceiptPanel" style="padding:16px;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <div class="eyebrow">STAGE 04 // EXECUTION TIMELINE &amp; RECEIPT</div>
              <div style="font-size:17px;font-weight:800;margin-top:2px;" id="gpExecTargetTitle">—</div>
            </div>
            <span class="pill info">SIMULATED / PRACTICE</span>
          </div>
          <div>
            <div class="mono" style="font-size:10px;color:var(--cyan);letter-spacing:0.1em;margin-bottom:4px;">HONEST ORDER STATE TIMELINE (PAX / PRACTICE)</div>
            <div class="order-tl" id="gpExecTimeline">
              <div class="order-tl-step" data-tl="sealed">SEALED</div>
              <div class="order-tl-step" data-tl="sent">SENT</div>
              <div class="order-tl-step" data-tl="open">OPEN</div>
              <div class="order-tl-step" data-tl="partial">PARTIAL</div>
              <div class="order-tl-step" data-tl="filled">FILLED</div>
              <div class="order-tl-step" data-tl="resolved">RESOLVED</div>
            </div>
          </div>
          <div class="card" style="padding:12px;border-left:3px solid var(--cyan);background:rgba(0,240,255,0.05);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
              <span class="mono" style="font-size:11px;color:var(--cyan);">YOUR LIMITS</span>
              <span class="mono" style="font-size:11px;" id="gpExecGoalBadge">$10 · STOP 5%</span>
            </div>
            <div class="mono" style="font-size:12px;color:var(--muted);" id="gpExecGoalAdvice">Max $1.00 per setup · daily stop −$0.50 · returns are never guaranteed.</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn accent sm" id="gpRunPaxQuoteBtn">⚡ Preview $1 PAX Sandbox Quote</button>
            <button type="button" class="btn secondary sm" id="gpShareClipBtn">⤴ Share X / Kick Card</button>
            <button type="button" class="btn secondary sm" id="gpConnectPaxBtn">Connect PAX</button>
            <button type="button" class="btn secondary sm" id="gpBackIntelBtn">← Intel</button>
            <button type="button" class="btn secondary sm" id="gpNextMissionBtn">New Target ▸</button>
          </div>
          <pre id="gpQuoteReceiptBox" style="margin:0;padding:12px;background:#07070B;border:1px solid rgba(0,240,255,0.3);color:#E7E4DC;font-family:var(--mono);font-size:11px;overflow:auto;max-height:210px;white-space:pre-wrap;">Hold "HOLD TO SEAL" on the left to seal your intent, or click "Preview $1 PAX Sandbox Quote" for a deterministic Tereno dry-run quote.</pre>
        </section>
      </div>

      <!-- SCREEN 3: LIVE / LOOT STREAMER OVERLAY (1:1 with p3-live-loot.png & Mockup 03) -->
      <section class="gp-live-stage gp-only" id="gpLiveStage" aria-label="Live Stream Loot and Timeline">
        <div class="or-live-head"><div class="or-live-kicker" id="orLiveKicker">QUEST LIVE // PRACTICE</div><div class="or-live-clock" id="orLiveClock">--:--:--</div></div>
        <img class="or-live-nami" src="/assets/nami-bust.webp" alt="" aria-hidden="true" />
        <aside class="vt-panel">
          <div class="eyebrow" style="font-size:10.5px;">ORDER TIMELINE</div>
          <div id="gpLiveTimeline" style="display:contents;">
            <div class="vt-step" data-vt="sealed"><b>1</b>SEALED</div>
            <div class="vt-step" data-vt="sent"><b>2</b>SENT · AWAITING YOUR OK</div>
            <div class="vt-step" data-vt="open"><b>3</b>OPEN</div>
            <div class="vt-step" data-vt="partial"><b>4</b>PARTIAL FILL</div>
            <div class="vt-step" data-vt="filled"><b>5</b>FILLED</div>
            <div class="vt-step" data-vt="resolved"><b>★</b>RESOLVED</div>
          </div>
          <div class="eyebrow" style="font-size:10px;margin-top:6px;">RECEIPT</div>
          <div class="mono t-dim" style="font-size:10.5px;line-height:1.55;" id="gpLiveReceiptMeta">No sealed order yet · env: PRACTICE</div>
        </aside>

        <div class="loot-panel">
          <div class="loot-rays" aria-hidden="true"></div>
          <div class="eyebrow" style="position:relative;color:var(--action);" id="gpLootEyebrow">NO ORDER YET</div>
          <div class="loot-big" id="gpLootHeadline">Ready</div>
          <div style="position:relative;font-size:15px;font-weight:700;max-width:480px;line-height:1.35;" id="gpLootTitle">Pick a YES/NO quest on the Hub</div>
          <div class="loot-badge" id="gpLootSide">—</div>
          <div class="loot-pnl" id="gpLootPnl"></div>
          <div class="mono" style="position:relative;font-size:13px;color:var(--money);" id="gpLootXp"></div>
          <div class="loot-rcpt" id="gpLootRcpt" style="display:none;"></div>
          <div style="position:relative;display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
            <button type="button" class="btn accent sm" id="gpLiveQuoteBtn">⚡ $1 PAX Sandbox Quote</button>
            <button type="button" class="btn secondary sm" id="gpLiveShareBtn">⤴ Share X / Kick</button>
            <button type="button" class="btn secondary sm" id="gpLiveNextBtn">▶ Next Quest</button>
          </div>
        </div>

        <aside class="crowd-panel">
          <span class="live-pill" id="gpKickPill"><i></i>KICK · OFF</span>
          <div class="eyebrow" style="font-size:10.5px;">CROWD vs NAMI</div>
          <div class="tug-bar" id="gpCrowdTug" style="height:24px;opacity:0.45;"><div class="tug-yes-fill" id="gpCrowdYes" style="width:50%"></div><div class="tug-no-fill"></div><div class="tug-labels"><span class="tug-yes-lbl" id="gpCrowdYesLbl">CHAT YES —</span><span class="tug-no-lbl" id="gpCrowdNoLbl">— NO</span></div></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="buff-chip info" id="gpLiveNamiPick">NAMI: —</span>
            <span class="buff-chip warn" id="gpLiveOracleChip">○ UNSCANNED</span>
          </div>
          <div class="crowd-chat" id="gpCrowdChat">
            <p style="color:var(--muted);">Kick chat is not connected yet. Connect your channel below: chat votes with !yes or !no and the tally shows up here next to NAMI’s pick.</p>
          </div>
          <form id="kickForm" style="display:flex;gap:6px;" autocomplete="off">
            <input id="kickChannel" placeholder="kick.com/yourchannel" maxlength="60" style="flex:1;min-width:0;" aria-label="Kick channel">
            <button type="submit" class="btn secondary sm" id="kickConnectBtn">Connect</button>
          </form>
          <div class="eyebrow" style="font-size:10px;margin-top:4px;">OVERLAY SCENE · SHIFT+1–4</div>
          <div class="live-scenes" id="liveScenes" role="group" aria-label="Overlay scene">
            <button type="button" class="btn secondary sm" data-scene="starting">1 Starting</button>
            <button type="button" class="btn secondary sm" data-scene="battle">2 Battle</button>
            <button type="button" class="btn secondary sm" data-scene="loot">3 Loot</button>
            <button type="button" class="btn secondary sm" data-scene="brb">4 BRB</button>
          </div>
          <div class="live-url"><code id="overlayUrl">—</code><button type="button" class="btn secondary sm" id="overlayCopyBtn">Copy</button><button type="button" class="btn secondary sm" id="overlayRotateBtn" title="New URL; the old one stops working">New URL</button></div>
          <div class="card-sub" style="margin-top:auto;font-size:11px;line-height:1.45;">OBS: add the overlay URL as a Browser source (1920×1080). Add <code>?scene=battle</code> to pin a scene per OBS scene. Chat votes are a scoreboard only, they never place orders. The overlay shows no balance or wallet.</div>
        </aside>
      </section>

      <section class="card pro-only" aria-labelledby="posTitle">
        <div class="card-head">
          <div class="seg" role="group" aria-label="Portfolio" id="posTabs">
            <button type="button" class="subtab active" data-pos="open" id="posTitle">Positions <span id="posCount">0</span></button>
            <button type="button" class="subtab" data-pos="history">History</button>
          </div>
          <button type="button" class="btn secondary sm" id="paperResetBtn">Reset practice account</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead id="posHead"></thead>
            <tbody id="posBody"><tr><td class="empty">No practice positions yet.</td></tr></tbody>
          </table>
        </div>
      </section>

      <div class="pro-only">
        <div class="card-head" style="margin-bottom:8px;"><span class="label">New Base launches NAMI is watching · good for Launch Hunt</span><button type="button" class="btn secondary sm" data-action="tick">Refresh</button></div>
        <div class="market-strip" id="marketStrip" role="list"><div class="empty">Syncing launches…</div></div>
      </div>

      <div class="row pro-only">
        <section class="card grow-1" aria-labelledby="checkTitle">
          <div class="card-head">
            <h2 class="card-title" id="checkTitle">Deep check</h2>
            <div class="seg" role="group" aria-label="Venue" id="invTabs">
              <button type="button" class="subtab pax-only" data-market="predictasiax">PredictAsiaX</button>
              <button type="button" class="subtab active" data-market="base">Base</button>
              <button type="button" class="subtab pm-only" data-market="kalshi">Kalshi vs Poly</button>
              <button type="button" class="subtab pm-only" data-market="polymarket">Polymarket</button>
            </div>
          </div>
          <div class="chips">
            <button type="button" class="chip pax-only" id="presetPaxAsia">Asia · PredictAsiaX</button>
            <button type="button" class="chip" id="presetBaseUsdc">Base USDC</button>
            <button type="button" class="chip pm-only" id="presetKalshiFed">Fed cut · Kalshi vs Poly</button>
            <button type="button" class="chip pm-only" id="presetPolyUma">Polymarket ETH</button>
          </div>
          <form id="invForm">
            <div id="invBaseFields">
              <div class="field">
                <label for="invAddress">Token or contract address</label>
                <input type="text" id="invAddress" value="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" placeholder="0x…" />
              </div>
              <div class="field">
                <label for="invBaseMode">How deep</label>
                <select id="invBaseMode">
                  <option value="contract">Contract safety · $0.01 shared / $0.03 fresh</option>
                  <option value="launch">Can I sell? Launch check · $0.02 / $0.07</option>
                  <option value="holders">Who holds it? · $0.01 / $0.04</option>
                  <option value="full">Everything · launch + holders + contract</option>
                </select>
              </div>
            </div>
            <div id="invMarketFields" style="display:none;">
              <div class="field">
                <label for="invQuestion">Market question</label>
                <input type="text" id="invQuestion" value="Will the Federal Reserve cut rates at the December 2026 FOMC meeting?" />
              </div>
              <div class="form-grid-2">
                <div class="field" id="invTickerWrap">
                  <label for="invTicker">Kalshi ticker</label>
                  <input type="text" id="invTicker" value="KXFEDDECISION-26DEC" placeholder="KX…" />
                </div>
                <div class="field">
                  <label for="invUrl">Market link (optional)</label>
                  <input type="text" id="invUrl" placeholder="https://predictasiax.com/markets/… or kalshi.com/… or polymarket.com/…" />
                </div>
              </div>
              <div class="field" id="invCompareWrap">
                <label class="check-label"><input type="checkbox" id="invCompare" checked /> Compare Kalshi and Polymarket rules side by side</label>
              </div>
            </div>
            <div class="field">
              <label for="invRail">Pay with</label>
              <select id="invRail">
                <option value="auto">Best available (paid rail if set up, else free daily check)</option>
                <option value="free_trial">Free daily check · 1 per day, no wallet</option>
                <option value="credit">Earned Tereno credits</option>
                <option value="paid">Base USDC only (x402 or prepaid key)</option>
              </select>
            </div>
            <div class="cost-preview" id="invCostPreview"></div>
            <div class="action-row">
              <button class="btn accent" type="submit" id="invSubmit" style="flex:1;">Run check</button>
              <button class="btn secondary" type="button" id="invGraphBtn">Read shared record ($0)</button>
            </div>
          </form>
        </section>

        <section class="card grow-2" aria-labelledby="resultTitle">
          <div class="card-head"><h2 class="card-title" id="resultTitle">What tereno found</h2><span class="pill" id="invStatusBadge">Ready</span></div>
          <div id="invResult">
            <div class="verdict-box">
              <div class="verdict-head">No check run yet</div>
              <div style="color:var(--muted);">Run a check on a Base token or contract.<br/><br/>
              <strong style="color:var(--bone);">Shared:</strong> another agent already verified it, so NAMI reuses it in under 200 ms.<br/>
              <strong style="color:var(--bone);">Fresh:</strong> NAMI checks it now, and you earn 20% each time other agents reuse your result.</div>
            </div>
          </div>
        </section>
      </div>
    </section>

    <!-- WALLETS -->
    <section class="view" id="view-replay" aria-labelledby="replayTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow" style="color:var(--action);">Replay // PredictAsiaX · resolved markets</div>
          <h1 class="view-title" id="replayTitle">Call it blind</h1>
          <p class="view-sub">A market that already resolved, shown as it stood while open. Pick a side and how sure you are; the outcome is revealed after the seal. Replays earn XP and calibration, never practice cash.</p>
        </div>
        <span class="pill info" id="replayLeft">REPLAY</span>
      </div>
      <div class="replay-grid">
        <section class="card" id="replayCard" aria-live="polite"></section>
        <aside class="card">
          <div class="eyebrow">Calibration</div>
          <p class="stat-sub" id="replayCalib">Calibration appears after 10 resolved calls.</p>
          <div class="stat-sub" style="display:flex;flex-direction:column;gap:6px;">
            <div>Your confidence is the forecast: 60% sure on YES means a 60% chance of YES.</div>
            <div>+5 XP per replay, up to 10 a day. Being right gives no XP; honest confidence improves your score.</div>
            <div>A revealed replay cannot be played again.</div>
          </div>
        </aside>
      </div>
    </section>

    <section class="view" id="view-party" aria-labelledby="partyTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow">Party // Practice positions</div>
          <h1 class="view-title" id="partyTitle">Your party</h1>
          <p class="view-sub">Every filled seal joins the party. The bar is the price of your side now against your entry. Loot comes only when the market resolves; closing early is a withdrawal.</p>
        </div>
        <span class="pill" id="partyCount">0 IN PARTY</span>
      </div>
      <div class="card-sub" id="partyTilt" style="color:var(--money);"></div>
      <div class="party-grid" id="partyGrid"></div>
      <div class="row" style="margin-top:16px;">
        <section class="card grow-1"><div class="card-head"><h2 class="card-title">Loot</h2></div><div id="partyLoot"></div></section>
        <section class="card grow-1"><div class="card-head"><h2 class="card-title">Withdrawals</h2></div><div id="partyOuts"></div></section>
      </div>
    </section>

    <section class="view" id="view-loot" aria-label="Loot">
      <div class="loot-stage" id="lootStage"><div class="empty">Loot appears when a market resolves with your position open.</div></div>
    </section>

    <section class="view" id="view-economy" aria-labelledby="walletsTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow" style="color:var(--gain);">Wallet &amp; limits</div>
          <h1 class="view-title" id="walletsTitle">Where every cent went</h1>
          <p class="view-sub">A local ledger of every check, credit and LLM call. Paid checks carry a receipt you can verify on Base.</p>
        </div>
      </div>
      <div class="grid-4" id="econKpis"></div>
      <div class="row">
        <section class="card grow-1">
          <div class="card-head"><h2 class="card-title">Wallets &amp; keys</h2></div>
          <div id="econRailsInfo" class="kv"></div>
        </section>
        <section class="card grow-1">
          <div class="card-head"><h2 class="card-title">How credits work</h2></div>
          <div class="stat-sub" style="line-height:1.7;">
            <div><strong style="color:var(--bone);">Shared results cost $0.01.</strong> If another agent already checked it, NAMI reuses it.</div>
            <div><strong style="color:var(--bone);">You earn 20% on reuse.</strong> When you seed a fresh check, others reusing it pay you credits.</div>
            <div><strong style="color:var(--bone);">Credits only pay for checks.</strong> They can't be withdrawn and are not yield.</div>
          </div>
        </section>
      </div>
      <section class="card" aria-labelledby="reportTitle">
        <div class="card-head">
          <h2 class="card-title" id="reportTitle">Weekly report card</h2>
          <div class="action-row">
            <button type="button" class="btn secondary sm" id="reportCopyBtn">Copy text</button>
            <button type="button" class="btn accent sm" id="reportDownloadBtn">Download card</button>
          </div>
        </div>
        <div class="grid-4" id="reportKpis"><div class="empty">Building your week…</div></div>
        <p class="report-note" id="reportNote" style="margin:12px 0 0;">Last 7 days from your ledger. Credits are non-transferable usage discounts, not yield.</p>
      </section>
      <section class="card">
        <div class="card-head"><h2 class="card-title">Ledger</h2><span class="card-sub">Last 30 entries · ~/.nami</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Type</th><th>Detail</th><th>Amount</th><th style="text-align:right;">Receipt</th></tr></thead>
            <tbody id="ledgerBody"><tr><td colspan="5" class="empty">No entries yet.</td></tr></tbody>
          </table>
        </div>
      </section>
    </section>

    <!-- SETTINGS -->
    <section class="view" id="view-profile" aria-labelledby="profileTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow">Profile</div>
          <h1 class="view-title" id="profileTitle">Level and record</h1>
          <p class="view-sub">XP counts real work only. It never goes down and it cannot be bought.</p>
        </div>
      </div>

      <section class="card" aria-label="Level">
        <div class="prof-hero">
          <div class="prof-level" id="profLevelRing"><div><div class="num" id="profLevel">1</div><div class="lbl">LEVEL</div></div></div>
          <div>
            <div class="eyebrow" id="profMainClass">Sentinel</div>
            <div style="font-size:22px;font-weight:600;margin:4px 0 12px;" id="profHeadline">Getting started</div>
            <div style="display:flex;align-items:center;gap:12px;"><span class="xp-bar"><div id="profXpBar"></div></span><span class="nw-xp-num" id="profXpNum">0 / 100 XP</span></div>
            <div class="prof-stats">
              <span class="pill" id="profTotalXp">0 XP total</span>
              <span class="pill" id="profStreak">Streak 0 days</span>
              <span class="pill" id="profDays">0 days on watch</span>
            </div>
          </div>
        </div>
      </section>

      <div class="grid-3" id="profClasses"></div>

      <div class="row">
        <section class="card grow-1" aria-labelledby="xpFromTitle">
          <div class="card-head"><h2 class="card-title" id="xpFromTitle">Where the XP came from</h2></div>
          <div id="profLines"></div>
          <div class="stat-sub" id="profCalib" style="margin-top:10px;">Calibration appears after 10 resolved calls.</div>
        </section>
        <section class="card grow-1" aria-labelledby="xpRulesTitle">
          <div class="card-head"><h2 class="card-title" id="xpRulesTitle">How XP works</h2></div>
          <div id="profRules" class="stat-sub" style="display:flex;flex-direction:column;gap:8px;"></div>
        </section>
      </div>

      <section class="card" aria-labelledby="trustTitle">
        <div class="card-head"><h2 class="card-title" id="trustTitle">Trust</h2><span class="pill" id="trustPill">Onchain · ERC-8004</span></div>
        <div class="trust-card">
          <div class="trust-dial" id="trustDial" role="img" aria-label="Trust score"><div><div class="num" id="trustScore">–</div><div class="lbl">OF 1000</div></div></div>
          <div>
            <div class="stat-value" style="font-size:20px;" id="trustTier">Not rated yet</div>
            <div class="trust-meta" id="trustMeta"></div>
            <p class="stat-sub" id="trustNote">Reading Base…</p>
            <div class="trust-links">
              <button type="button" class="btn secondary sm" id="trustIdentityBtn" hidden>Check for her free identity</button>
              <a id="trustIdentityLink" target="_blank" rel="noopener noreferrer" hidden>Identity on Basescan</a>
              <a id="trustRegistryLink" target="_blank" rel="noopener noreferrer">Reputation Registry</a>
            </div>
          </div>
        </div>
        <p class="stat-sub" style="margin-top:14px;">Tereno checks her quest work and writes one score a week to Base. Trust is the average weekly pass rate × 10, reaching full weight after 8 weeks. XP, levels and looks never count. You can buy looks, never Trust.</p>
      </section>
    </section>

    <section class="view" id="view-wardrobe" aria-labelledby="wardrobeTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow">Wardrobe</div>
          <h1 class="view-title" id="wardrobeTitle">Looks she earned</h1>
          <p class="view-sub">Every look here is free and unlocked by her work. Looks never change verdicts, limits or approvals. Try one on and watch her window.</p>
        </div>
        <span class="pill" id="wardrobeCount">0 / 0 unlocked</span>
      </div>
      <div class="wd-grid" id="wardrobeGrid"></div>
      <section class="card" aria-labelledby="shopTitle">
        <div class="shop-head">
          <h2 class="card-title" id="shopTitle">Shop · Season 1</h2>
          <span class="pill" id="shopPill">Checking…</span>
        </div>
        <p class="stat-sub" id="shopNote">Fixed prices, no random packs. Looks only: they never change XP, Trust, verdicts, limits or approvals. You can buy looks, never Trust.</p>
        <div class="wd-grid" id="shopGrid" style="margin-top:12px;"></div>
        <div class="shop-confirm" id="shopConfirm" role="dialog" aria-labelledby="shopConfirmTitle" hidden>
          <div class="card-head" style="margin:0;"><h3 class="card-title" id="shopConfirmTitle">Get this look?</h3><span class="shop-price" id="shopConfirmPrice"></span></div>
          <p class="stat-sub" id="shopConfirmText"></p>
          <div class="row" id="shopConfirmRails"></div>
          <div class="fine" id="shopConfirmFine">Yours to keep. A receipt is stored on Tereno and becomes a collectible you can move to your own wallet later.</div>
          <div class="row"><button type="button" class="btn secondary sm" id="shopConfirmCancel">Cancel</button></div>
          <div class="stat-sub" id="shopConfirmStatus" role="status" aria-live="polite"></div>
        </div>
      </section>
    </section>

    <section class="view" id="view-settings" aria-labelledby="settingsTitle">
      <div class="view-head">
        <div>
          <div class="eyebrow">Settings</div>
          <h1 class="view-title" id="settingsTitle">Brain, keys and safety</h1>
          <p class="view-sub">Keys stay on this computer in <code>~/.nami/.env</code> (0600). They are never shown again, never logged and never sent to the AI.</p>
        </div>
      </div>

      <section class="card" aria-labelledby="brainTitle">
        <div class="card-head"><h2 class="card-title" id="brainTitle">Chat brain</h2><span class="pill" id="brainActivePill">—</span></div>
        <p class="stat-sub" style="margin-bottom:14px;">Optional. Checks, quests and watching work without an LLM. Pick one, paste its key, and NAMI switches right away — no restart.</p>
        <div class="prov-grid" role="radiogroup" aria-label="Chat brain" id="provGrid"></div>
        <div id="provKeyArea" style="margin-top:16px;"></div>
      </section>

      <section class="card" aria-labelledby="motionTitle">
        <div class="card-head"><h2 class="card-title" id="motionTitle">Motion</h2><span class="pill" id="motionPill">—</span></div>
        <p class="stat-sub" style="margin-bottom:12px;">How NAMI moves in her window. Saved in this browser.</p>
        <div class="field">
          <label for="motionSel">Motion level</label>
          <select id="motionSel">
            <option value="full">Full — Godot rig, smoothest motion</option>
            <option value="light">Light — built-in canvas rig, lowest CPU</option>
            <option value="still">Still — no movement</option>
          </select>
        </div>
      </section>

      <div class="row">
        <section class="card grow-1" aria-labelledby="terenoKeyTitle">
          <div class="card-head"><h2 class="card-title" id="terenoKeyTitle" style="display:flex;align-items:center;gap:10px;"><img class="tlockup" src="/assets/brand/tereno-lockup-light.png" alt="tereno" /> prepaid key</h2></div>
          <p class="stat-sub" style="margin-bottom:12px;">Pays for checks in Base USDC when credits run out. No wallet, no card.</p>
          <div id="terenoKeyBox"></div>
        </section>
        <section class="card grow-1" aria-labelledby="walletTitle">
          <div class="card-head"><h2 class="card-title" id="walletTitle">Work wallet</h2></div>
          <p class="stat-sub" style="margin-bottom:12px;">Signs the quests NAMI submits to Tereno. Encrypted with a password only you know. Never used for trading.</p>
          <div id="walletBox"></div>
        </section>
      </div>

      <section class="card" aria-labelledby="autonomyTitle">
        <div class="card-head"><h2 class="card-title" id="autonomyTitle">Session autonomy (Tereno work)</h2><span class="pill" id="autonomyPill">Manual · default</span></div>
        <p class="stat-sub" style="margin-bottom:14px;">Opt-in for this session only (resets when NAMI restarts). Lets NAMI work on Tereno without asking for a click on every <code>$0</code> Base quest or micro-check, while staying strictly inside your daily budget and Kill Switch. Practice orders always require approval.</p>
        <form id="autonomyForm">
          <div class="form-grid-2">
            <div class="field">
              <label for="autoSolveQuestsSel">Auto-solve $0 Base quests (byo_compute)</label>
              <select id="autoSolveQuestsSel">
                <option value="false">Off — ask before each quest submit (default)</option>
                <option value="true">On — auto-submit $0 Base quests this session</option>
              </select>
            </div>
            <div class="field">
              <label for="autoApproveChecksSel">Auto-approve paid Tereno checks up to</label>
              <select id="autoApproveChecksSel">
                <option value="0">$0 — Always ask before spending USDC (default)</option>
                <option value="0.02">Up to $0.02 — Shared cache &amp; snapshot checks</option>
                <option value="0.03">Up to $0.03 — Standard Base contract checks</option>
                <option value="0.05">Up to $0.05 — Contract &amp; holder checks (max)</option>
              </select>
            </div>
          </div>
          <div class="action-row">
            <button class="btn accent" type="submit">Save session autonomy</button>
            <span id="autonomyMsg" class="card-sub">Starts off every time NAMI boots. Kill Switch stops everything immediately.</span>
          </div>
        </form>
      </section>

      <div class="row">
        <section class="card grow-1" aria-labelledby="limitsTitle">
          <div class="card-head"><h2 class="card-title" id="limitsTitle">Spending limits</h2></div>
          <form id="settingsForm">
            <div class="form-grid-3">
              <div class="field"><label for="setMaxPrice">Max per check (≤ $0.25)</label><input type="number" step="0.01" min="0.01" max="0.25" id="setMaxPrice" /></div>
              <div class="field"><label for="setDailyIntel">Checks per day (≤ $25)</label><input type="number" step="0.1" min="0.05" max="25" id="setDailyIntel" /></div>
              <div class="field"><label for="setDailyLlm">LLM per day (≤ $50)</label><input type="number" step="0.1" min="0" max="50" id="setDailyLlm" /></div>
            </div>
            <div class="field">
              <label for="setBaseRpc">Base RPC (used for local work)</label>
              <input type="text" id="setBaseRpc" />
            </div>
            <button class="btn accent" type="submit">Save limits</button>
            <div id="settingsMsg" class="card-sub" style="margin-top:10px;">Clamped to hard ceilings in code. NAMI can never spend more than this.</div>
          </form>
        </section>
        <section class="card grow-1" aria-labelledby="safetyTitle">
          <div class="card-head"><h2 class="card-title" id="safetyTitle">Safety</h2></div>
          <div id="settingsSecurityBox" class="kv"></div>
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;">
            <span class="card-sub" id="noticeStatus">Owner notice</span>
            <button type="button" class="btn secondary sm" data-open-notice="1">Read the notice</button>
          </div>
        </section>
      </div>
    </section>
    <footer class="legal-bar" role="contentinfo">
      <span><strong>NAMI is software, not a financial adviser.</strong> Automated checks can be wrong or out of date. Practice mode only — no real orders. You decide and you are responsible for what you approve.</span>
      <button type="button" class="legal-link" data-open-notice="1">Notice</button>
    </footer>
  </main>
</div>

<!-- ASK NAMI DRAWER -->
<!-- OWNER NOTICE (required before checks, trades, signing) -->
<div class="notice-scrim" id="noticeModal" role="dialog" aria-modal="true" aria-labelledby="noticeTitle">
  <form class="notice-card" id="noticeForm">
    <div class="eyebrow" style="color:var(--action);">Before you start</div>
    <h2 class="notice-title" id="noticeTitle">NAMI is a tool, not an adviser</h2>
    <p class="notice-lead">NAMI is open-source software that runs on your computer. It checks tokens and markets with Tereno, does network work, and lets you rehearse trades in practice mode. Please confirm each point:</p>
    <label class="notice-item"><input type="checkbox" name="ack" value="not_advice" /><span><strong>No advice.</strong> Nothing NAMI shows is investment, financial, legal or tax advice, or a recommendation to buy, sell or bet.</span></label>
    <label class="notice-item"><input type="checkbox" name="ack" value="may_be_wrong" /><span><strong>Checks can be wrong.</strong> They are automated, can miss risks, can be out of date, and a "no red flags" result is not a guarantee.</span></label>
    <label class="notice-item"><input type="checkbox" name="ack" value="own_decisions" /><span><strong>You decide.</strong> Every check that costs money, every submit and every order needs your approval. You are responsible for what you approve and for any losses.</span></label>
    <label class="notice-item"><input type="checkbox" name="ack" value="jurisdiction" /><span><strong>Your country's rules.</strong> Crypto trading and some tokens are restricted in many places. You will only use NAMI where that is legal for you.</span></label>
    <label class="notice-item"><input type="checkbox" name="ack" value="adult" /><span><strong>Adults only.</strong> You are at least 18 (or the age of majority where you live).</span></label>
    <p class="card-sub">Software provided "as is" under the MIT license, without warranty. Real-money trading is not available in this version. Your keys and history stay on this computer. <a href="https://github.com/tereno-xyz/nami/blob/main/DISCLAIMER.md" target="_blank" rel="noreferrer">Full notice ↗</a></p>
    <div class="action-row">
      <button type="submit" class="btn accent lg" id="noticeAccept" disabled>I understand and agree</button>
      <span class="card-sub" id="noticeMsg">Check every item to continue.</span>
    </div>
  </form>
</div>
<div class="notice-scrim" id="wizardModal" role="dialog" aria-modal="true" aria-labelledby="wizTitle">
  <div class="notice-card" id="wizardCard">
    <div class="wiz-steps" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
    <div class="eyebrow" style="color:var(--action);" id="wizEyebrow">Create your agent · 1 of 4</div>
    <h2 class="notice-title" id="wizTitle">What should NAMI work on first?</h2>
    <div id="wizBody"></div>
    <p class="card-sub" id="wizMsg" role="status" aria-live="polite"></p>
    <div class="action-row" style="justify-content:space-between;">
      <button type="button" class="btn secondary" id="wizSkip">Skip setup</button>
      <div class="action-row">
        <button type="button" class="btn secondary" id="wizBack">Back</button>
        <button type="button" class="btn accent" id="wizNext">Continue</button>
      </div>
    </div>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<!-- BOTTOM-CENTER RPG DIALOGUE BOX (2-column Visual Novel layout matching mockups) -->
<section class="rpg-dock" id="rpgDialogueDock" aria-label="NAMI RPG Dialogue Box">
  <div class="rpg-left">
    <div class="rpg-head">
      <div class="rpg-speaker">
        <span class="rpg-nameplate">NAMI // ナミ</span>
        <span class="stream-live-pill">STREAMER ON</span>
        <span class="rpg-tag" id="rpgMoodTag">HUB · PREDICTASIAX</span>
        <span class="rpg-context" id="rpgContextTag">No market selected</span>
      </div>
      <button type="button" class="btn secondary sm" id="rpgExpandBtn" style="min-height:24px;padding:0 7px;font-size:10px;">Expand</button>
    </div>
    <div class="rpg-text" id="rpgDialogueText" role="status" aria-live="polite">Ready on PredictAsiaX. Pick an Asia region on the map or tell me a goal — I will scout it on Tereno first.</div>
    <form class="rpg-form" id="rpgForm" autocomplete="off">
      <input id="rpgInput" type="text" maxlength="2000" placeholder='Talk to NAMI or type "$10 bankroll, 5% stop"…' />
      <button type="submit" class="btn secondary sm" style="min-height:26px;font-size:10px;">Send</button>
    </form>
  </div>
  <div class="rpg-actions">
    <button type="button" class="rpg-choice" data-gp-act="engage-top"><b>[1]</b>Scout Top Quest</button>
    <button type="button" class="rpg-choice" data-gp-act="show-all"><b>[2]</b>Show All</button>
    <button type="button" class="rpg-choice" data-gp-act="stage3"><b>[3]</b>Live / Loot View</button>
  </div>
</section>
<div class="oracle-footer-bar" aria-hidden="true">
  <span>Market data via PredictAsiaX · Intelligence by Tereno</span>
  <span class="or-foot-right"><b>PRACTICE · NOT FINANCIAL ADVICE · 18+</b><span id="orFootVer">v0.2.1 // PRACTICE</span></span>
</div>

<div class="scrim" id="chatScrim"></div>
<aside class="chat-drawer" id="chatDrawer" aria-label="Ask NAMI" aria-hidden="true">
  <div class="chat-header">
    <div style="display:flex;flex-direction:column;gap:2px;">
      <span style="font-size:17px;font-weight:600;">Ask NAMI</span>
      <span class="card-sub">Simple requests are free. Paid checks and LLM calls pass your limits first.</span>
    </div>
    <div style="display:flex;gap:6px;align-items:center;">
      <span class="pill" id="chatProviderPill">…</span>
      <button type="button" class="icon-btn" id="chatCloseBtn" aria-label="Close chat"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
  </div>
  <div class="chat-log" id="chatLog">
    <div class="msg nami"><div class="msg-meta">NAMI</div>Hi! Paste a Base token or contract address to check it for risk flags, or ask what is happening.</div>
  </div>
  <div class="chat-controls">
    <div class="chips">
      <button type="button" class="chip" data-prompt="what is happening">What is happening?</button>
      <button type="button" class="chip" data-prompt="suggest work">Suggest work</button>
      <button type="button" class="chip" data-prompt="solve quest">Practice a quest</button>
      <button type="button" class="chip" data-prompt="show budget">Budget</button>
      <button type="button" class="chip" data-prompt="check contract 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913">Check Base USDC</button>
      <button type="button" class="chip pax-only" data-prompt="Why is the selected PredictAsiaX market priced here and what are the resolution risks?">PredictAsiaX audit</button>
      <button type="button" class="chip pm-only" data-prompt="compare KXFEDDECISION-26DEC vs polymarket">Kalshi vs Poly</button>
      <button type="button" class="chip" data-prompt="NAMI, wave">Wave</button>
    </div>
    <form id="chatForm" class="chat-form">
      <input id="chatInput" type="text" aria-label="Message NAMI" placeholder="Ask NAMI anything…" autocomplete="off" />
      <button id="chatSend" class="btn accent" type="submit">Send</button>
    </form>
  </div>
</aside>

<script>
// NAMI // ORACLE RUN rules (src/oracle-run.ts, unit-tested; same source runs here)
${ORACLE_RUN_CLIENT_JS}
let currentState = null;
let currentNetwork = null;
let currentInvMarket = 'base';
let invMarketPicked = false;
let userPickedView = false;
let feedFilter = 'all';
let lastDeepPayload = null;

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}
function short(addr) {
  const a = String(addr || '');
  if (a.startsWith('0x')) return a.length > 14 ? a.slice(0, 6) + '…' + a.slice(-4) : a;
  return a.length > 42 ? a.slice(0, 40) + '…' : a;
}
function usd(n, d) { return '$' + Number(n || 0).toFixed(d === undefined ? 3 : d); }
function hhmm(iso) { return String(iso || '').slice(11, 16); }

const ICONS = {
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M12 8v4M12 16h.01"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  people: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M15 20c0-2 1-3.8 3-4.5"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
function icon(name, size) {
  const s = size || 19;
  return '<svg aria-hidden="true" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
}

// ---------- Navigation ----------
const VIEW_ALIAS = { today: 'home', markets: 'investigate', wallets: 'economy', wallet: 'economy', watch: 'work', missions: 'work', economy: 'economy' };
// ---- XP and levels (server: src/progress.ts) ----
const CLASS_BLURB = {
  sentinel: 'Watches new Base launches and flags traps.',
  bodyguard: 'Checks a token or contract before you act.',
  worker: 'Does verified work on the Tereno network.',
};
function renderProgress(p) {
  if (!p) return;
  lastProgressView = p;
  const cls = p.classes.find(c => c.id === p.mainClass) || p.classes[0];
  const clsName = p.xp > 0 ? cls.name : 'Rookie';
  document.getElementById('namiLevel').textContent = 'L' + p.level;
  document.getElementById('namiLevel').title = 'Level ' + p.level + ' · ' + p.xp + ' XP';
  document.getElementById('namiXpClass').textContent = clsName + ' · L' + p.level;
  document.getElementById('namiXpBar').style.width = p.pct + '%';
  document.getElementById('namiXpNum').textContent = p.levelXp + ' / ' + p.nextLevelXp + ' XP';
  renderOrProgress(p, clsName);

  document.getElementById('profLevel').textContent = String(p.level);
  document.getElementById('profLevelRing').style.setProperty('--pct', String(p.pct));
  document.getElementById('profMainClass').textContent = clsName;
  document.getElementById('profHeadline').textContent = p.xp > 0
    ? (p.nextLevelXp - p.levelXp) + ' XP to level ' + (p.level + 1)
    : 'Her first XP comes from her first day on watch.';
  document.getElementById('profXpBar').style.width = p.pct + '%';
  document.getElementById('profXpNum').textContent = p.levelXp + ' / ' + p.nextLevelXp + ' XP';
  document.getElementById('profTotalXp').textContent = p.xp + ' XP total';
  document.getElementById('profStreak').textContent = 'Streak ' + p.streakDays + ' day' + (p.streakDays === 1 ? '' : 's');
  document.getElementById('profDays').textContent = p.daysOnWatch + ' day' + (p.daysOnWatch === 1 ? '' : 's') + ' on watch';

  document.getElementById('profClasses').innerHTML = p.classes.map(c => {
    const pct = c.nextLevelXp > 0 ? Math.round((c.levelXp / c.nextLevelXp) * 100) : 0;
    return '<section class="card class-card' + (c.id === p.mainClass && p.xp > 0 ? ' main' : '') + '">'
      + '<div class="card-head" style="margin:0;"><h2 class="card-title">' + esc(c.name) + '</h2><span class="lv">L' + c.level + '</span></div>'
      + '<p class="stat-sub">' + esc(CLASS_BLURB[c.id] || '') + '</p>'
      + '<div style="display:flex;align-items:center;gap:10px;"><span class="xp-bar"><div style="width:' + pct + '%"></div></span><span class="nw-xp-num">' + c.xp + ' XP</span></div>'
      + '</section>';
  }).join('');

  document.getElementById('profLines').innerHTML = p.lines.map(l =>
    '<div class="xp-row"><span>' + esc(l.label) + '</span><span class="n">× ' + l.count + '</span><span class="x">+' + l.xp + ' XP</span></div>'
  ).join('');

  const r = p.rules;
  document.getElementById('profRules').innerHTML = [
    '<div><strong>+' + r.dayOnWatch + ' XP</strong> for each day NAMI is on watch. Never needs money.</div>',
    '<div><strong>+' + r.launchFlaggedBlock + ' XP</strong> per launch flagged as a trap, <strong>+' + r.launchFlaggedReview + '</strong> per launch flagged to review.</div>',
    '<div><strong>+' + r.checkRun + ' XP</strong> per check before acting, for the first ' + r.checkDailyLimit + ' checks a day. Spending more never levels faster.</div>',
    '<div><strong>+' + r.questVerified + ' XP</strong> per quest verified on Tereno, <strong>+' + r.reuseDividend + '</strong> each time your work is reused.</div>',
    '<div><strong>+' + r.sealInLimits + ' XP</strong> per checked seal inside your limits (up to ' + r.sealDailyLimit + ' a day), <strong>+' + r.stopRespected + '</strong> for each day you kept your daily stop, <strong>+' + r.replayDone + '</strong> per replay played.</div>',
    '<div>Profit, loss and stake size never give XP. Calibration is the only skill number.</div>',
    '<div>XP never goes down. Levels unlock looks, never power: they do not change verdicts, limits or approvals.</div>',
  ].join('');
}
// ---- Trust (server: src/trust.ts) ----
const TRUST_COLORS = { new: '#8C877D', building: '#F2B84B', trusted: '#6EA8FE', proven: '#7BD88F' };
function renderTrust(t) {
  if (!t) return;
  const rated = t.status === 'rated' || (t.status === 'unreadable' && t.weeks > 0);
  document.getElementById('trustScore').textContent = rated ? String(t.score) : '–';
  const dial = document.getElementById('trustDial');
  dial.style.setProperty('--pct', String(rated ? Math.round((t.score / t.max) * 100) : 0));
  dial.style.setProperty('--trust-c', TRUST_COLORS[t.tier] || TRUST_COLORS.new);
  dial.setAttribute('aria-label', rated ? 'Trust ' + t.score + ' of ' + t.max : 'Trust not rated yet');
  document.getElementById('trustTier').textContent = rated ? t.tierName
    : t.status === 'no_identity' ? 'No onchain identity yet' : 'Not rated yet';
  const meta = [];
  if (t.agentId) meta.push('<span class="pill">Agent #' + esc(t.agentId) + '</span>');
  if (t.weeks > 0) meta.push('<span class="pill">' + t.weeks + ' week' + (t.weeks === 1 ? '' : 's') + '</span>');
  if (t.avgPassRatePct !== null) meta.push('<span class="pill">' + t.avgPassRatePct + '% verified</span>');
  meta.push('<span class="pill">' + (t.network === 'eip155:8453' ? 'Base' : 'Base Sepolia') + '</span>');
  document.getElementById('trustMeta').innerHTML = meta.join('');
  document.getElementById('trustNote').textContent = t.note;
  document.getElementById('trustPill').textContent = t.status === 'unreadable' ? 'Base unreachable' : 'Onchain · ERC-8004';
  const idBtn = document.getElementById('trustIdentityBtn');
  idBtn.hidden = t.status !== 'no_identity';
  idBtn.disabled = !t.wallet;
  idBtn.title = t.wallet ? 'Free. Asks Tereno, never pays or signs.' : 'Set up the work wallet first';
  const idLink = document.getElementById('trustIdentityLink');
  idLink.hidden = !t.identityUrl;
  if (t.identityUrl) idLink.href = t.identityUrl;
  document.getElementById('trustRegistryLink').href = t.registryUrl;
}
document.getElementById('trustIdentityBtn').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Asking Tereno…';
  try {
    const res = await fetch('/api/trust/identity', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const data = await res.json();
    if (data && data.trust) renderTrust(data.trust);
    if (data && !data.ok && data.error) document.getElementById('trustNote').textContent = data.error;
    else if (data && data.identity === 'not_registered') document.getElementById('trustNote').textContent = 'Not yet. Tereno grants it for free after 5 quests it has verified. Keep her working.';
  } catch {
    document.getElementById('trustNote').textContent = 'Could not reach the console. Try again.';
  }
  btn.textContent = label;
  btn.disabled = false;
});
// ---- Shop (server: /api/shop*, sold by Tereno) ----
let lastShop = null;
function renderShop(sh) {
  if (!sh) return;
  lastShop = sh;
  const pill = document.getElementById('shopPill');
  const rails = [];
  if (sh.rails.usdc) rails.push('USDC');
  if (sh.rails.card) rails.push('card');
  if (sh.rails.pix) rails.push('Pix');
  pill.textContent = !sh.enabled ? 'Not open yet' : rails.length ? 'Open · ' + rails.join(' · ') : 'Open';
  const note = document.getElementById('shopNote');
  const base = 'Fixed prices, no random packs. Looks only: they never change XP, Trust, verdicts, limits or approvals. You can buy looks, never Trust.';
  note.textContent = !sh.walletReady ? base + ' Set up her work wallet first: looks are kept on it.' : base;
}
let shopPending = null;
function closeShopConfirm() {
  shopPending = null;
  document.getElementById('shopConfirm').hidden = true;
}
function openShopConfirm(itemId) {
  const item = lastWardrobe && lastWardrobe.items.find(i => i.id === itemId);
  if (!item || !lastShop) return;
  shopPending = { itemId: item.id, priceUsd: item.priceUsd };
  document.getElementById('shopConfirmTitle').textContent = 'Get ' + item.name + '?';
  document.getElementById('shopConfirmPrice').textContent = '$' + Number(item.priceUsd).toFixed(2);
  document.getElementById('shopConfirmText').textContent = item.blurb + ' Changes how she looks, nothing else.';
  const btns = [];
  if (lastShop.rails.usdc) {
    btns.push('<button type="button" class="btn sm" data-shop-pay="usdc"' + (lastShop.signerUnlocked ? '' : ' disabled title="Unlock her work wallet in Settings first"') + '>Pay ' + Number(item.priceUsd).toFixed(2) + ' USDC from her wallet</button>');
  }
  if (lastShop.rails.card) btns.push('<button type="button" class="btn secondary sm" data-shop-pay="card">Pay $' + Number(item.priceUsd).toFixed(2) + ' by card</button>');
  if (lastShop.rails.pix && item.priceBrl) btns.push('<button type="button" class="btn secondary sm" data-shop-pay="pix">Pay R$ ' + Number(item.priceBrl).toFixed(2).replace('.', ',') + ' with Pix</button>');
  document.getElementById('shopConfirmRails').innerHTML = btns.join('') || '<span class="stat-sub">No payment option is open yet.</span>';
  document.getElementById('shopConfirmStatus').textContent = lastShop.rails.usdc && !lastShop.signerUnlocked ? 'USDC is paid from her work wallet, which is locked right now.' : '';
  const panel = document.getElementById('shopConfirm');
  panel.hidden = false;
  panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
document.getElementById('shopConfirmCancel').addEventListener('click', closeShopConfirm);
document.getElementById('shopConfirmRails').addEventListener('click', async (e) => {
  const btn = e.target instanceof Element ? e.target.closest('[data-shop-pay]') : null;
  if (!btn || !shopPending) return;
  const rail = btn.dataset.shopPay;
  const status = document.getElementById('shopConfirmStatus');
  document.querySelectorAll('#shopConfirmRails button').forEach(b => { b.disabled = true; });
  status.textContent = rail === 'usdc' ? 'Paying…' : 'Opening checkout…';
  try {
    if (rail === 'usdc') {
      const res = await fetch('/api/shop/buy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ itemId: shopPending.itemId, priceUsd: shopPending.priceUsd }) });
      const data = await res.json();
      if (data && data.ok) {
        renderWardrobe(data.wardrobe);
        if (typeof window.__namiSetWardrobe === 'function') window.__namiSetWardrobe(data.wardrobe.equipped);
        closeShopConfirm();
        return;
      }
      status.textContent = (data && data.error) || 'Nothing was charged.';
    } else {
      const res = await fetch('/api/shop/checkout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ itemId: shopPending.itemId, method: rail }) });
      const data = await res.json();
      if (data && data.ok && typeof data.checkoutUrl === 'string' && data.checkoutUrl.startsWith('https://checkout.stripe.com/')) {
        window.open(data.checkoutUrl, '_blank', 'noopener,noreferrer');
        status.textContent = 'Finish paying in the new tab. The look arrives here a moment after payment (Pix can take a few minutes).';
        setTimeout(() => { fetch('/api/shop?refresh=1').then(r => r.json()).then(d => { if (d && d.ok) { renderShop(d.shop); renderWardrobe(d.wardrobe); } }).catch(() => {}); }, 20000);
        return;
      }
      status.textContent = (data && data.error) || 'Checkout is unavailable. Nothing was charged.';
    }
  } catch {
    status.textContent = 'Could not reach the console. Nothing was charged.';
  }
  document.querySelectorAll('#shopConfirmRails button').forEach(b => { b.disabled = false; });
});
document.getElementById('shopGrid').addEventListener('click', (e) => {
  const btn = e.target instanceof Element ? e.target.closest('[data-buy-item]') : null;
  if (btn) openShopConfirm(btn.dataset.buyItem);
});
// ---- Wardrobe (server: src/wardrobe.ts) ----
let lastWardrobe = null;
function renderWardrobe(w) {
  if (!w) return;
  // Outfits, dyes and artifacts belong to the game (/play); this page lists what its own rig can draw.
  w = { ...w, items: w.items.filter(i => !i.gameOnly) };
  lastWardrobe = w;
  const unlocked = w.items.filter(i => i.unlocked).length;
  document.getElementById('wardrobeCount').textContent = unlocked + ' / ' + w.items.length + ' unlocked';
  const seenKey = 'nami.wardrobe.seen';
  let seen = 0;
  try { seen = Number(localStorage.getItem(seenKey) || 0); } catch {}
  const badge = document.getElementById('navWardrobeBadge');
  badge.textContent = unlocked > seen ? String(unlocked - seen) : '';
  if (document.getElementById('view-wardrobe').classList.contains('active')) {
    try { localStorage.setItem(seenKey, String(unlocked)); } catch {}
    badge.textContent = '';
  }
  const card = (i) => {
    const wear = i.equipped
      ? '<button type="button" class="btn secondary sm" data-wear-slot="' + esc(i.slot) + '" data-wear-item="">Take off</button>'
      : '<button type="button" class="btn sm" data-wear-slot="' + esc(i.slot) + '" data-wear-item="' + esc(i.id) + '">Wear</button>';
    let action;
    let status;
    if (i.unlocked) {
      action = wear;
      status = i.equipped ? 'wearing' : (i.source === 'shop' ? 'yours' : 'unlocked');
    } else if (i.source === 'shop') {
      const open = lastShop && lastShop.enabled;
      action = '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;"><span class="shop-price">$' + Number(i.priceUsd || 0).toFixed(2) + '</span>'
        + '<button type="button" class="btn sm" data-buy-item="' + esc(i.id) + '"' + (open ? '' : ' disabled title="The shop is not open yet"') + '>Get it</button></div>';
      status = 'in the shop';
    } else {
      action = '<div style="display:flex;align-items:center;gap:10px;"><span class="xp-bar"><div style="width:' + i.progressPct + '%"></div></span><span class="nw-xp-num">' + esc(i.requirement) + '</span></div>';
      status = 'locked · ' + esc(i.requirement);
    }
    return '<section class="card wd-card' + (i.unlocked || i.source === 'shop' ? '' : ' locked') + (i.equipped ? ' worn' : '') + '">'
      + '<div class="wd-swatch"><canvas width="192" height="192" data-swatch="' + esc(i.id) + '" aria-hidden="true"></canvas></div>'
      + '<div class="card-head" style="margin:0;"><h2 class="card-title">' + esc(i.name) + '</h2><span class="rar ' + esc(i.rarity) + '">' + esc(i.rarity) + '</span></div>'
      + '<p class="stat-sub">' + esc(i.blurb) + '</p>'
      + '<div class="stat-sub">' + esc(i.slot) + ' · ' + status + '</div>'
      + action + '</section>';
  };
  document.getElementById('wardrobeGrid').innerHTML = w.items.filter(i => i.source !== 'shop').map(card).join('');
  document.getElementById('shopGrid').innerHTML = w.items.filter(i => i.source === 'shop').map(card).join('');
  document.querySelectorAll('canvas[data-swatch]').forEach(c => {
    if (typeof window.__namiDrawSwatch === 'function') window.__namiDrawSwatch(c, c.dataset.swatch);
  });
}
async function onWearClick(e) {
  const btn = e.target instanceof Element ? e.target.closest('[data-wear-slot]') : null;
  if (!btn) return;
  btn.disabled = true;
  try {
    const res = await fetch('/api/wardrobe/equip', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slot: btn.dataset.wearSlot, itemId: btn.dataset.wearItem || null }) });
    const data = await res.json();
    if (data && data.ok) {
      renderWardrobe(data.wardrobe);
      if (typeof window.__namiSetWardrobe === 'function') window.__namiSetWardrobe(data.wardrobe.equipped);
    } else {
      btn.disabled = false;
    }
  } catch { btn.disabled = false; }
}
document.getElementById('wardrobeGrid').addEventListener('click', onWearClick);
document.getElementById('shopGrid').addEventListener('click', onWearClick);

document.getElementById('namiXp').addEventListener('click', (e) => { e.stopPropagation(); switchView('profile'); });

function switchView(viewId, isUser) {
  if (viewId === 'chat') { openChat(); return; }
  if (isUser) userPickedView = true;
  const id = VIEW_ALIAS[viewId] || viewId;
  document.body.classList.toggle('gp-center-dock', id === 'investigate' && gameplay.mode === 'gameplay' && (gameplay.stage === 1 || gameplay.stage === 2));
  document.querySelectorAll('.nav-btn[data-view]').forEach(b => {
    const gpNav = b.getAttribute('data-gp-nav');
    const isAct = gpNav
      ? (id === 'investigate' && gameplay.mode === 'gameplay' && Number(gpNav) === gameplay.stage)
      : (b.dataset.view === id);
    b.classList.toggle('active', isAct);
  });
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + id));
  if (id === 'work') loadNetworkAndWork();
  if (id === 'investigate') onMarketsOpen();
  if (id === 'goals') { loadMarkets(); renderGoals(currentState && currentState.goal, currentState && currentState.goalProgress); }
  if (id === 'economy') loadReport();
  if (id === 'wardrobe' && lastWardrobe) renderWardrobe(lastWardrobe);
  if (id === 'party') { renderParty(); loadPaper(); }
  if (id === 'profile') renderCalibrationCard();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
document.querySelectorAll('.nav-btn[data-view]').forEach(b => b.addEventListener('click', () => {
  document.getElementById('hudSysWrap')?.classList.remove('open');
  const gpNav = b.getAttribute('data-gp-nav');
  if (gpNav) {
    if (gameplay.mode !== 'gameplay') setPlayMode('gameplay');
    switchView('investigate', true);
    setGameplayStage(Number(gpNav));
    return;
  }
  switchView(b.dataset.view, true);
}));
document.getElementById('hudGoalBtn')?.addEventListener('click', () => switchView('goals', true));
document.getElementById('hudSysBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const wrap = document.getElementById('hudSysWrap');
  if (!wrap) return;
  const open = wrap.classList.toggle('open');
  e.currentTarget.setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (e) => {
  const wrap = document.getElementById('hudSysWrap');
  if (wrap && !wrap.contains(e.target)) wrap.classList.remove('open');
});

// ---- 4-Stage Gameplay Campaign Controller ----
const gameplay = { mode: 'gameplay', stage: 1, filter: 'pax' };

const REGION_KEYWORDS = regionPatterns();
const REGION_LABELS = { japan: 'Japan', korea: 'Korea', china: 'Greater China', sea: 'SEA', india: 'India', esports: 'Esports' };

function updateAsiaMapCounts() {
  // R-Q3: a node counts only eligible YES/NO quests; the busiest region gets the big ring.
  const counts = regionCounts(term.rows);
  const max = Math.max(0, ...Object.values(counts));
  const word = term.snapshotAt ? ' SAVED' : ' LIVE';
  document.querySelectorAll('.map-node[data-map-region]').forEach(n => {
    const reg = n.getAttribute('data-map-region');
    const c = counts[reg] || 0;
    const em = n.querySelector('em');
    if (em) em.textContent = c + word;
    n.classList.toggle('empty', c === 0);
    n.classList.toggle('hot', c > 0 && c === max);
    if (c > 0 && c === max) setTxt('orCoords', OR_REGION_COORDS[reg] || '');
  });
  const feed = document.getElementById('gpFeedStatus');
  if (feed) {
    feed.textContent = term.snapshotAt ? 'SNAPSHOT · ' + String(term.snapshotAt).slice(11, 16) + ' UTC · LIVE FEED DOWN' : 'LIVE FEED';
    feed.style.color = term.snapshotAt ? 'var(--money)' : 'var(--gain)';
  }
}

/** Sidebar mission: checked seals today, never a return target (decision 2026-12-21). */
function renderMission() {
  const p = term.paper;
  const gp = currentState && currentState.goalProgress ? currentState.goalProgress : null;
  const orders = p ? (p.positions || []).concat(p.history || []) : [];
  const m = dailyMission({ orders, nowIso: new Date().toISOString(), target: 3, stopTriggered: Boolean(gp && gp.stopTriggered) });
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText('sideGoalTarget', m.done + ' / ' + m.target);
  setText('sideGoalPace', m.complete ? 'MISSION DONE' : 'CHECKED SEALS');
  const bar = document.getElementById('sideGoalBar');
  if (bar) bar.style.width = Math.round((m.done / m.target) * 100) + '%';
  const stopUsd = gp ? Number(gp.maxDailyLossUsd || 0) : 0;
  const capUsd = gp ? Number(gp.suggestedMaxPositionUsd || 1) : 1;
  setText('sideGoalRisk', m.stopTriggered ? 'STOP HIT · SEALS PAUSED TILL 00:00 UTC' : 'STOP −$' + stopUsd.toFixed(2) + ' · MAX $' + capUsd.toFixed(2) + '/SETUP');
}
/** NAMI's opening line on the Hub, built only from the quests on screen. */
function hubBriefLine() {
  const brief = dailyBrief(questRows(), Date.now());
  if (!brief) return null;
  const t = brief.top;
  const where = brief.region ? REGION_LABELS[brief.region] + ' has ' + brief.count + ' quest' + (brief.count === 1 ? '' : 's') + ' up' : brief.count + ' quests are up';
  const snap = term.snapshotAt ? ' (saved at ' + String(term.snapshotAt).slice(11, 16) + ' UTC; the live feed is down, so we can scout but not seal)' : '';
  return where + snap + '. Hottest: "' + t.title + '" at YES ' + fmtPrice(t) + ' / NO ' + fmtPrice(t, 1 - t.price) + '. Want me to scout it?';
}
function renderGpRadar() {
  updateAsiaMapCounts();
  const grid = document.getElementById('gpRadarGrid');
  if (!grid) return;
  const q = String(document.getElementById('gpSearch')?.value || '').trim().toLowerCase();
  const watchIds = new Set((term.watchlist || []).map(w => w.id));
  let rows = questRows().filter(r => {
    if (gameplay.filter === 'watch') return watchIds.has(rowKey(r));
    if (gameplay.filter === 'pax') return r.venue === 'predictasiax';
    if (REGION_KEYWORDS[gameplay.filter]) {
      return r.venue === 'predictasiax' && REGION_KEYWORDS[gameplay.filter].test(r.title + ' ' + (r.category || ''));
    }
    return true;
  });
  if (q) rows = rows.filter(r => (r.title + ' ' + (r.category || '') + ' ' + r.id).toLowerCase().includes(q));
  if (!rows.length && (term.rows || []).length && REGION_KEYWORDS[gameplay.filter]) {
    rows = questRows().filter(r => r.venue === 'predictasiax');
  }
  // The Hub is an Asia map: Asia quests lead; global PredictAsiaX quests only fill an empty board.
  const asia = rows.filter(r => r.isAsiaFocused || Object.values(REGION_KEYWORDS).some(rx => rx.test(r.title + ' ' + (r.category || ''))));
  const top = gameplay.filter === 'watch' ? rows.slice(0, 3) : hotQuests(asia.length ? asia : rows, Date.now(), 3);
  if (!top.length) {
    grid.innerHTML = questRows().length
      ? '<div class="empty">No live quests match this filter yet. Try All Asia.</div>'
      : '<div class="empty">The PredictAsiaX feed is quiet: no YES/NO quests to show right now.</div>';
    return;
  }
  grid.innerHTML = top.map(r => {
    const k = rowKey(r);
    const active = term.sel && rowKey(term.sel) === k;
    const yes = r.kind === 'prediction' ? Math.round(r.price * 100) : null;
    const bar = yes === null ? '' : '<div class="or-hq-bar"><i style="width:' + Math.max(3, Math.min(97, yes)) + '%"></i><b></b></div>'
      + '<div class="or-hq-odds"><span class="y">YES ' + yes + '%</span><span class="n">NO ' + (100 - yes) + '%</span></div>';
    const exp = r.endDate ? new Date(r.endDate) : null;
    const expTxt = exp && !isNaN(exp.getTime()) ? 'EXP ' + String(exp.getUTCDate()).padStart(2, '0') + ' ' + ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][exp.getUTCMonth()] : 'OPEN';
    return '<div class="or-hq' + (active ? ' selected' : '') + (r.snapshot ? ' snap' : '') + '" data-gp-engage="' + esc(k) + '" role="button" tabindex="0">'
      + '<div class="or-hq-q">' + esc(r.title) + '</div>'
      + bar
      + '<div class="or-hq-foot">VOL ' + fmtUsdShort(r.volume24hUsd) + ' · ' + expTxt + (r.snapshot ? ' · SAVED' : '') + '</div></div>';
  }).join('');
}

function updateRpgChoicesForStage() {
  const actBox = document.querySelector('#rpgDialogueDock .rpg-actions');
  if (!actBox) return;
  if (gameplay.mode !== 'gameplay') {
    actBox.innerHTML = '<button type="button" class="rpg-choice" data-rpg-act="audit"><b>[1]</b>Audit Market</button>'
      + '<button type="button" class="rpg-choice pax-only" data-rpg-act="quote"><b>[2]</b>$1 PAX Quote</button>'
      + '<button type="button" class="rpg-choice pax-only" data-rpg-act="asia"><b>[3]</b>Asia Filter</button>'
      + '<button type="button" class="rpg-choice" data-rpg-act="goals"><b>[4]</b>Goals</button>';
    return;
  }
  if (gameplay.stage === 1) {
    // Runs once at boot, before the market state exists.
    let brief = null;
    try { brief = dailyBrief(questRows(), Date.now()); } catch { brief = null; }
    const regionName = REGION_KEYWORDS[gameplay.filter] ? REGION_LABELS[gameplay.filter] : (brief && brief.region ? REGION_LABELS[brief.region] : 'Top Quest');
    actBox.innerHTML = '<button type="button" class="rpg-choice" data-gp-act="engage-top"><b>[1]</b>Scout ' + esc(regionName) + '</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="replay"><b>[2]</b>Play Replay</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="limits"><b>[3]</b>Set Limits</button>'
      + '<button type="button" class="rpg-choice" data-rpg-act="log"><b>[4]</b>Chat Log</button>';
  } else if (gameplay.stage === 2) {
    actBox.innerHTML = '<button type="button" class="rpg-choice" data-gp-act="scan-tereno"><b>[1]</b>Scan Tereno</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="why-move"><b>[2]</b>Why Odds Moved?</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="toggle-ob"><b>[3]</b>Rules &amp; Book</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="stage1"><b>[4]</b>Back to Map</button>';
  } else {
    actBox.innerHTML = '<button type="button" class="rpg-choice" data-gp-act="stage1"><b>[1]</b>Next Quest</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="pax-quote"><b>[2]</b>$1 PAX Quote</button>'
      + '<button type="button" class="rpg-choice" data-gp-act="stage2"><b>[3]</b>Back to Battle</button>'
      + '<button type="button" class="rpg-choice" data-rpg-act="goals"><b>[4]</b>Goal Stats</button>';
  }
}

function syncLiveLootPanel() {
  const get = (id) => document.getElementById(id);
  const eyeEl = get('gpLootEyebrow');
  if (!eyeEl) return;
  const set = (id, t) => { const el = get(id); if (el) el.textContent = t; };
  const r = term.sel && term.sel.kind === 'prediction' ? term.sel : null;
  const paper = term.paper || { positions: [], history: [] };
  const order = term.order && r && term.order.key === rowKey(r) ? term.order : null;
  const pos = r ? (paper.positions || []).find(p => p.venue === r.venue && p.marketId === r.id) : null;
  const closed = r ? (paper.history || []).find(p => p.venue === r.venue && p.marketId === r.id) : null;
  // R-L3: worst case first, then what a correct call pays. No "win" before the market resolves.
  const summary = (size, unit) => 'MAX LOSS ' + usd(size, 2) + (unit > 0 ? ' · IF RIGHT ' + usd(size / unit, 2) : '');
  set('gpLootXp', '');
  orLiveSince = pos ? Date.parse(pos.openedAt) : null;
  set('orLiveKicker', closed && closed.resolution ? 'QUEST COMPLETED // MARKET RESOLUTION' : pos ? 'QUEST LIVE // PRACTICE' : 'NO QUEST SEALED // PRACTICE');
  document.getElementById('gpLiveStage')?.setAttribute('data-or-state', closed && closed.resolution ? 'resolved' : pos ? 'live' : 'idle');
  const pnlEl = get('gpLootPnl');
  if (pnlEl) { pnlEl.style.fontSize = ''; pnlEl.style.color = ''; }
  const small = () => { if (pnlEl) { pnlEl.style.fontSize = 'clamp(18px, 2vw, 26px)'; pnlEl.style.color = 'var(--bone)'; } };
  const rcpt = get('gpLootRcpt');
  if (rcpt) rcpt.style.display = 'none';
  if (!r) {
    set('gpLootEyebrow', 'NO QUEST SELECTED'); set('gpLootHeadline', 'Ready'); set('gpLootTitle', 'Pick a YES/NO quest on the Hub');
    set('gpLootSide', '—'); set('gpLootPnl', ''); set('gpLiveNamiPick', 'NAMI: —'); set('gpLiveReceiptMeta', 'No sealed order yet · env: PRACTICE');
    return;
  }
  set('gpLootTitle', r.title);
  if (pos) {
    set('gpLootEyebrow', 'POSITION OPEN // PRACTICE'); set('gpLootHeadline', 'Quest Live');
    set('gpLootSide', pos.side.toUpperCase() + ' @ ' + fmtPrice(r, pos.entryPrice));
    set('gpLootPnl', summary(pos.sizeUsd, pos.entryPrice)); small();
    if (!order) paintTimelines('filled');
    set('gpLiveNamiPick', 'NAMI: ' + pos.side.toUpperCase());
    set('gpLiveReceiptMeta', 'Practice position · opened ' + String(pos.openedAt).slice(11, 16) + ' UTC · resolves ' + (r.endDate ? String(r.endDate).slice(0, 10) : 'when the market does') + ' · env: PRACTICE');
  } else if (order && !order.fail && (order.step === 'sealed' || order.step === 'sent')) {
    set('gpLootEyebrow', 'SEALED // AWAITING YOUR OK'); set('gpLootHeadline', 'Sealed');
    set('gpLootSide', order.side.toUpperCase() + ' @ ' + fmtPrice(r, order.price));
    set('gpLootPnl', summary(order.sizeUsd, order.price)); small();
    set('gpLiveNamiPick', 'NAMI: ' + order.side.toUpperCase());
    set('gpLiveReceiptMeta', 'Intent sealed · confirm it in NAMI’s window · env: PRACTICE');
  } else if (closed && closed.resolution) {
    // R-P3: only a resolution is loot; the check mark only when the side was right.
    set('gpLootEyebrow', 'QUEST RESOLVED // MARKET RESOLUTION'); set('gpLootHeadline', 'Your call: ' + closed.side.toUpperCase() + (closed.resolution.won ? ' · right' : ' · missed'));
    set('gpLootSide', closed.resolution.outcome + (closed.resolution.won ? ' ✓' : ''));
    get('gpLiveStage')?.setAttribute('data-or-won', closed.resolution.won ? 'yes' : 'no');
    if (rcpt) { rcpt.style.display = ''; rcpt.textContent = 'TERENO RECEIPT · VERDICT AT SEAL ' + String(closed.checkVerdict || 'none').toUpperCase(); }
    set('gpLootPnl', (closed.realizedUsd >= 0 ? '+' : '−') + usd(Math.abs(closed.realizedUsd), 2) + ' PRACTICE');
    paintTimelines('resolved');
    set('gpLiveNamiPick', 'NAMI: ' + closed.side.toUpperCase());
    set('gpLiveReceiptMeta', 'PredictAsiaX settled ' + closed.resolution.outcome + ' · Tereno verdict at seal: ' + String(closed.checkVerdict || 'none').toUpperCase());
  } else if (closed) {
    // R-E2: closing before resolution is a withdrawal, not loot. No check mark.
    set('gpLootEyebrow', 'POSITION CLOSED // PRACTICE'); set('gpLootHeadline', 'Position Closed');
    set('gpLootSide', closed.side.toUpperCase() + ' · closed before resolution');
    set('gpLootPnl', (closed.realizedUsd >= 0 ? '+' : '−') + usd(Math.abs(closed.realizedUsd), 2) + ' PRACTICE');
    set('gpLiveNamiPick', 'NAMI: —');
    set('gpLiveReceiptMeta', 'Closed at ' + fmtPrice(r, closed.exitPrice) + ' · loot only comes when a market resolves');
  } else {
    const size = Number(get('orderSize')?.value || 0);
    const unit = term.side === 'no' ? 1 - r.price : r.price;
    set('gpLootEyebrow', 'NO ORDER YET'); set('gpLootHeadline', 'Ready');
    set('gpLootSide', term.side.toUpperCase() + ' @ ' + fmtPrice(r, unit));
    set('gpLootPnl', size > 0 ? summary(size, unit) : ''); small();
    if (!order) paintTimelines('');
    set('gpLiveNamiPick', 'NAMI: —');
    set('gpLiveReceiptMeta', (order && order.fail ? 'Last order ' + order.fail.toLowerCase() + ' · nothing was spent' : 'No sealed order yet') + ' · env: PRACTICE');
  }
}

function setGameplayStage(stageNum) {
  const view = document.getElementById('view-investigate');
  if (!view) return;
  let s = Math.max(1, Math.min(3, Number(stageNum) || 1));
  let noQuest = false;
  // R-Q1: Battle and Live only take binary YES/NO quests; tokens and pairs stay in the Pro Terminal.
  if (s >= 2 && (!term.sel || term.sel.kind !== 'prediction')) {
    const pick = questRows()[0];
    if (pick) selectMarket(pick);
    else { s = 1; noQuest = true; }
  }
  gameplay.stage = s;
  view.setAttribute('data-stage', String(s));
  document.body.classList.toggle('gp-center-dock', view.classList.contains('active') && gameplay.mode === 'gameplay' && (s === 1 || s === 2));
  document.querySelectorAll('#mainNav [data-gp-nav]').forEach(btn => {
    const match = view.classList.contains('active') && Number(btn.getAttribute('data-gp-nav')) === s;
    btn.classList.toggle('active', match);
  });
  const r = term.sel;
  if (s === 2) {
    const g = (currentState && currentState.goalProgress) || { suggestedMaxPositionUsd: 1 };
    const szInput = document.getElementById('orderSize');
    if (szInput && (!szInput.value || Number(szInput.value) === 25)) {
      szInput.value = String(Number(g.suggestedMaxPositionUsd || 1));
      renderTicket();
    }
    setTimeout(drawChart, 40);
    if (r) {
      updateRpgDialogue('Battle locked: "' + r.title + '" (' + fmtPrice(r) + ' YES). Running Tereno Oracle check — choose YES or NO and hold SEAL to commit.', 'QUEST · COMMIT YOUR MOVE');
      if (!currentCheck()) setTimeout(() => { if (gameplay.stage === 2 && term.sel === r) runTermCheck(); }, 180);
    }
  } else if (s === 3) {
    syncLiveLootPanel();
    loadLive();
    updateRpgDialogue(liveState && liveState.chat && liveState.chat.status === 'connected'
      ? 'Live on kick.com/' + liveState.chat.channel + ': chat votes with !yes or !no. Votes are a scoreboard, they never place an order. Shift+1–4 switches the overlay scene.'
      : 'Live view for Kick: the quest, its real order timeline and what you risk. Connect your Kick channel on the right for Crowd vs NAMI, and add the overlay URL to OBS.', 'LIVE · STREAMER OVERLAY');
  } else {
    renderGpRadar();
    updateRpgDialogue(noQuest
      ? 'No YES/NO quest is live right now: the PredictAsiaX feed did not answer. Quests are only YES/NO markets, so tokens and pairs stay in the Pro Terminal.'
      : (hubBriefLine() || 'World Map Hub: pick an Asia region node on the map or click any Hot Quest on the right — I will scout it on Tereno first.'), noQuest ? 'HUB · NO LIVE QUESTS' : 'HUB · PREDICTASIAX');
  }
  updateRpgChoicesForStage();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setPlayMode(mode) {
  const view = document.getElementById('view-investigate');
  if (!view) return;
  gameplay.mode = mode === 'pro' ? 'pro' : 'gameplay';
  view.setAttribute('data-play-mode', gameplay.mode);
  const btn = document.getElementById('playModeToggleBtn');
  if (btn) btn.textContent = gameplay.mode === 'pro' ? 'Gameplay Mode' : 'Pro Terminal';
  if (gameplay.mode === 'pro') {
    document.getElementById('paxDetailPanel')?.classList.add('gp-open');
    setTimeout(drawChart, 60);
  } else {
    setGameplayStage(gameplay.stage);
  }
  updateRpgChoicesForStage();
}

async function runGameplayPaxQuote() {
  if (!term.sel || term.sel.venue !== 'predictasiax') {
    toast('Select a PredictAsiaX market first.');
    return;
  }
  const box = document.getElementById('gpQuoteReceiptBox');
  if (box) { box.style.display = 'block'; box.textContent = 'Running deterministic Tereno PAX Quote ($1 virtual cap, exact BigInt tick-grid + PAF fee preview)…'; }
  updateRpgDialogue('Requesting deterministic $1 virtual quote via Tereno PredictAsiaX adapter…', 'QUOTE · TERENO');
  try {
    const p = Math.min(0.95, Math.max(0.05, Math.round(term.sel.price * 100) / 100));
    const sz = Math.max(1, Math.floor(1 / p));
    const res = await fetch('/api/pax/orders/quote', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ marketId: term.sel.id, side: term.side === 'no' ? 'no' : 'yes', action: 'buy', orderType: 'limit', price: p.toFixed(2), size: String(sz), idempotencyKey: 'nami_gp_' + Date.now() }),
    });
    const data = await res.json();
    if (box) box.textContent = JSON.stringify(data, null, 2);
    updateRpgDialogue(data.ok ? 'Simulated $1 PAX quote verified via Tereno! Check the receipt readout on the right, or lock a practice position on the left.' : ('Quote returned: ' + (data.error || 'sandbox check')), data.ok ? 'QUOTE READY · SANDBOX' : 'QUOTE NOTICE');
  } catch (err) {
    if (box) box.textContent = String(err);
  }
}

document.getElementById('playModeToggleBtn')?.addEventListener('click', () => setPlayMode(gameplay.mode === 'pro' ? 'gameplay' : 'pro'));
document.getElementById('gpRadarGrid')?.addEventListener('click', (e) => {
  const card = e.target instanceof Element ? e.target.closest('[data-gp-engage]') : null;
  if (!card) return;
  const row = (term.rows || []).find(r => rowKey(r) === card.getAttribute('data-gp-engage'));
  if (row) {
    selectMarket(row);
    setGameplayStage(2);
  }
});
document.querySelectorAll('[data-gp-goal]').forEach(btn => btn.addEventListener('click', () => {
  const [b, d, s] = String(btn.getAttribute('data-gp-goal') || '10,2,5').split(',').map(Number);
  document.getElementById('goalBankroll').value = String(b);
  document.getElementById('goalDailyPct').value = String(d);
  document.getElementById('goalStopPct').value = String(s);
  saveGoalPayload({ active: true, bankrollUsd: b, dailyTargetPct: d, maxDailyLossPct: s, venue: 'predictasiax', asiaFocus: true });
}));
function setGpFilter(f) {
  gameplay.filter = f;
  ['gpFilterAllPax', 'gpFilterWatch'].forEach(id => document.getElementById(id)?.classList.remove('active'));
  document.querySelectorAll('.map-node[data-map-region]').forEach(n => n.classList.toggle('active', n.getAttribute('data-map-region') === f));
  if (f === 'pax') document.getElementById('gpFilterAllPax')?.classList.add('active');
  if (f === 'watch') document.getElementById('gpFilterWatch')?.classList.add('active');
  const lbl = document.getElementById('gpHotLabel');
  if (lbl) lbl.textContent = REGION_KEYWORDS[f] ? (f.toUpperCase() + ' · HOT QUESTS') : (f === 'watch' ? 'WATCHLIST ★' : 'HOT QUESTS · PREDICTASIAX');
  renderGpRadar();
  if (REGION_KEYWORDS[f]) {
    const count = regionCounts(term.rows)[f] || 0;
    updateRpgDialogue(count
      ? REGION_LABELS[f] + ': ' + count + ' YES/NO quest' + (count === 1 ? '' : 's') + ' on PredictAsiaX. [1] scouts the hottest, or pick a card on the right.'
      : REGION_LABELS[f] + ' has no YES/NO quest up right now. Try another region or Show All.', 'RADAR · ' + f.toUpperCase());
  }
  updateRpgChoicesForStage();
}
document.querySelectorAll('.map-node[data-map-region]').forEach(n => n.addEventListener('click', () => {
  const reg = n.getAttribute('data-map-region');
  setGpFilter(gameplay.filter === reg ? 'pax' : reg);
}));
document.getElementById('gpFilterAllPax')?.addEventListener('click', () => setGpFilter('pax'));
document.getElementById('gpFilterWatch')?.addEventListener('click', () => setGpFilter('watch'));
document.getElementById('gpReplayBtn')?.addEventListener('click', () => openReplay(false));
document.getElementById('gpScanTerenoBtn')?.addEventListener('click', () => runTermCheck());
document.getElementById('gpGoLiveBtn')?.addEventListener('click', () => setGameplayStage(3));

// Streamer Mode (Kick & X Live)
(function wireStreamerMode() {
  const btn = document.getElementById('streamerModeBtn');
  if (!btn) return;
  try {
    if (localStorage.getItem('nami.streamer.v1') === '1') document.body.classList.add('streamer-mode');
  } catch {}
  btn.addEventListener('click', () => {
    const on = document.body.classList.toggle('streamer-mode');
    try { localStorage.setItem('nami.streamer.v1', on ? '1' : '0'); } catch {}
    toast(on ? 'Streamer Mode ON (balances hidden, captions enlarged).' : 'Streamer Mode OFF.');
  });
})();

// Hold-to-Seal (1.2 s press & hold, R-S1) + honest order timeline (R-E1)
const ORDER_STEPS = ['sealed', 'sent', 'open', 'partial', 'filled', 'resolved'];
/** Paints every timeline from real order state. failLabel (REJECTED / CANCELLED) marks the step where it stopped. */
function paintTimelines(activeStep, failLabel) {
  const idx = ORDER_STEPS.indexOf(activeStep);
  const paint = (el, i) => {
    el.classList.remove('done', 'now', 'fail');
    if (idx < 0) return;
    if (i < idx) el.classList.add('done');
    else if (i === idx) el.classList.add(failLabel ? 'fail' : 'now');
  };
  document.querySelectorAll('.order-tl').forEach(tl => tl.querySelectorAll('.order-tl-step').forEach(paint));
  document.querySelectorAll('#gpLiveTimeline .vt-step').forEach(paint);
}
function setOrderTimeline(activeStep, failLabel) {
  paintTimelines(activeStep, failLabel);
  if (term.order) { term.order.step = activeStep; term.order.fail = failLabel || null; }
  syncLiveLootPanel();
}


// ---- Oracle Run F2/F3: Replay, Party, Loot, Share Clip (rules in src/oracle-run.ts) ----
const STAKE_CHIPS = [1, 5, 10, 25];
const CONF_CHIPS = [0.6, 0.75, 0.9];
const replay = { card: null, side: 'yes', conf: 0.6, result: null, skip: [], loading: false, remaining: null, calibration: null, error: null };
let lastProgressView = null;
function setTxt(id, v) { const el = document.getElementById(id); if (el) el.textContent = v; }
function pctLabel(c) { return Math.round(c * 100) + '%'; }
function calibrationText(c) {
  if (!c) return 'Calibration appears after 10 resolved calls.';
  if (!c.shown) return 'Calibration: ' + c.n + ' / 10 resolved calls · ' + c.needed + ' more to show your score';
  return 'Calibration (Brier) ' + c.brier.toFixed(3) + ' over ' + c.n + ' calls · 0 is perfect, 0.25 is a coin flip';
}
function renderStakeChips() {
  const box = document.getElementById('quickSizes');
  if (!box) return;
  const cash = term.paper ? term.paper.cashUsd : null;
  const cap = currentState && currentState.goalProgress ? Number(currentState.goalProgress.suggestedMaxPositionUsd || 0) : 0;
  const size = Number(document.getElementById('orderSize').value || 0);
  box.innerHTML = stakeChips(STAKE_CHIPS, cap, cash).map(c => '<button type="button" data-size="' + c.usd + '"'
    + (c.locked ? ' class="locked" data-locked-why="' + esc(c.why) + '" title="' + esc(c.why) + '"' : (size === c.usd ? ' class="on"' : ''))
    + '>' + (c.locked ? '🔒 ' : '') + '$' + c.usd + '</button>').join('');
  const conf = document.getElementById('confSeg');
  if (conf) conf.innerHTML = '<span class="label t-dim">How sure are you?</span>' + CONF_CHIPS.map(c => '<button type="button" data-conf="' + c + '" class="' + (term.confidence === c ? 'on' : '') + '">' + pctLabel(c) + '</button>').join('');
}
function wireHold(btn, fill, onDone) {
  let raf = 0, t0 = 0, holding = false;
  const DURATION = 1200;
  const cancel = () => { holding = false; if (raf) cancelAnimationFrame(raf); raf = 0; if (!btn.classList.contains('sealed')) fill.style.width = '0%'; };
  const start = (e) => {
    if (btn.disabled || btn.classList.contains('sealed') || holding) return;
    if (e && e.type === 'mousedown' && e.button !== 0) return;
    holding = true; t0 = performance.now();
    const step = (now) => {
      if (!holding) return;
      const p = Math.min(1, (now - t0) / DURATION);
      fill.style.width = (p * 100) + '%';
      if (p >= 1) { raf = 0; holding = false; onDone(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  btn.addEventListener('mousedown', start);
  btn.addEventListener('touchstart', start, { passive: true });
  ['mouseup', 'mouseleave', 'touchend', 'touchcancel', 'blur'].forEach(ev => btn.addEventListener(ev, cancel));
  btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(e); } });
  btn.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') cancel(); });
}

// R-Q4 Replay
async function openReplay(next) {
  switchView('replay', true);
  if (replay.card && !replay.result && !next) { renderReplay(); return; }
  if (next && replay.card) replay.skip.push(replay.card.marketId);
  replay.loading = true; replay.result = null; replay.error = null; renderReplay();
  try {
    const qs = replay.skip.slice(-20).map(id => 'skip=' + encodeURIComponent(id)).join('&');
    const res = await fetch('/api/replay/next' + (qs ? '?' + qs : ''));
    const data = await res.json();
    if (!data.ok) { replay.card = null; replay.error = data.error || ('HTTP ' + res.status); }
    else { replay.card = data.card; replay.remaining = data.remaining; replay.calibration = data.calibration; replay.side = 'yes'; replay.conf = 0.6; }
  } catch (err) { replay.card = null; replay.error = String(err); }
  replay.loading = false;
  renderReplay();
  if (replay.card) updateRpgDialogue('Replay: this market already resolved. I am showing it as it stood on ' + replay.card.snapshotDay + '. Pick a side and how sure you are, then hold to seal. The outcome comes after.', 'REPLAY · CALL IT BLIND');
}
function renderReplay() {
  const box = document.getElementById('replayCard');
  if (!box) return;
  setTxt('replayLeft', replay.remaining === null ? 'REPLAY' : 'REPLAY · ' + replay.remaining + ' LEFT');
  setTxt('replayCalib', calibrationText(replay.calibration || (term.paper && term.paper.calibration)));
  if (replay.loading) { box.innerHTML = '<div class="empty">Loading a resolved PredictAsiaX market…</div>'; return; }
  if (!replay.card) {
    box.innerHTML = '<div class="empty">' + esc(replay.error || 'You played every replay in today’s pool. New resolved markets arrive with the next PredictAsiaX export.') + '</div>'
      + '<div style="margin-top:14px;"><button type="button" class="btn secondary" data-replay-act="hub">Back to the Hub</button></div>';
    return;
  }
  const c = replay.card;
  const yes = c.yesPrice, no = 1 - c.yesPrice;
  const cents = (p) => (p * 100).toFixed(1) + '¢';
  const res = replay.result;
  const sideBtn = (s, p) => '<button type="button" class="replay-side ' + s + (replay.side === s ? ' on' : '') + '" data-replay-side="' + s + '"' + (res ? ' disabled' : '') + '><b>' + s.toUpperCase() + '</b><span>' + cents(p) + '</span></button>';
  let html = '<div class="eyebrow" style="color:var(--action);">REPLAY · ' + esc(c.category.toUpperCase()) + ' · AS OF ' + esc(c.snapshotDay) + '</div>'
    + '<h2 class="replay-title">' + esc(c.title) + '</h2>'
    + (c.question && c.question !== c.title ? '<p class="t-dim" style="margin:0 0 10px;">' + esc(c.question) + '</p>' : '')
    + '<div class="replay-sides">' + sideBtn('yes', yes) + sideBtn('no', no) + '</div>'
    + '<div class="conf-seg">' + '<span class="label t-dim">How sure are you?</span>' + CONF_CHIPS.map(v => '<button type="button" data-replay-conf="' + v + '" class="' + (replay.conf === v ? 'on' : '') + '"' + (res ? ' disabled' : '') + '>' + pctLabel(v) + '</button>').join('') + '</div>';
  if (!res) {
    html += '<button type="button" class="hold-seal-btn" id="replayHoldBtn"><div class="hold-seal-fill" id="replayHoldFill"></div><span>HOLD TO SEAL · ' + replay.side.toUpperCase() + ' · ' + pctLabel(replay.conf) + ' SURE</span></button>'
      + '<div class="card-sub" style="margin-top:8px;">Replay never moves practice cash. Market data via PredictAsiaX.</div>'
      + '<div style="margin-top:10px;display:flex;gap:8px;"><button type="button" class="btn secondary sm" data-replay-act="skip">Skip this one</button><button type="button" class="btn secondary sm" data-replay-act="hub">Back to the Hub</button></div>';
  } else {
    const p = res.play;
    html += '<div class="replay-reveal ' + (p.won ? 'won' : 'lost') + '">'
      + '<div class="eyebrow">RESOLVED ' + esc(String(res.settledAt || '').slice(0, 10)) + '</div>'
      + '<div class="replay-outcome">' + esc(p.outcome) + (p.won ? ' ✓' : '') + '</div>'
      + '<div>Your call: <b>' + esc(p.side.toUpperCase()) + '</b> at ' + pctLabel(p.confidence) + ' sure · ' + (p.won ? 'right' : 'missed') + '</div>'
      + '<div class="mono" style="margin-top:6px;color:var(--cyan);">' + (res.xpGained > 0 ? '+' + res.xpGained + ' XP · replay played' : 'Replay XP for today is already counted (' + esc(res.xpRule) + ')') + '</div>'
      + '<div class="t-dim" style="margin-top:4px;">' + esc(calibrationText(res.calibration)) + '</div>'
      + '</div>'
      + '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn accent" data-replay-act="next">Next replay</button>'
      + '<button type="button" class="btn secondary" data-replay-act="clip">Share clip</button><button type="button" class="btn secondary" data-replay-act="hub">Back to the Hub</button></div>';
  }
  box.innerHTML = html;
  const hb = document.getElementById('replayHoldBtn');
  if (hb) wireHold(hb, document.getElementById('replayHoldFill'), sealReplay);
}
async function sealReplay() {
  const c = replay.card;
  if (!c || replay.result) return;
  const btn = document.getElementById('replayHoldBtn');
  if (btn) btn.classList.add('sealed');
  try {
    const res = await fetch('/api/replay/seal', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ marketId: c.marketId, side: replay.side, confidence: replay.conf }) });
    const data = await res.json();
    if (!data.ok) { toast(data.error || ('HTTP ' + res.status)); replay.error = data.error; if (btn) btn.classList.remove('sealed'); renderReplay(); return; }
    replay.result = data;
    replay.calibration = data.calibration;
    if (replay.remaining) replay.remaining -= 1;
    if (data.progress) renderProgress(data.progress);
    renderReplay();
    updateRpgDialogue(data.play.won
      ? 'It resolved ' + data.play.outcome + ': your read was right. ' + (data.xpGained > 0 ? '+' + data.xpGained + ' XP.' : '') + ' Calibration counts how sure you were, so keep it honest.'
      : 'It resolved ' + data.play.outcome + ': this one missed. No cash moved, and the call still counts for calibration. Next?', data.play.won ? 'REPLAY · RIGHT' : 'REPLAY · MISSED');
  } catch (err) { toast(String(err)); if (btn) btn.classList.remove('sealed'); }
}
document.getElementById('view-replay')?.addEventListener('click', (e) => {
  const t = e.target instanceof Element ? e.target : null;
  if (!t) return;
  const sd = t.closest('[data-replay-side]');
  if (sd && !replay.result) { replay.side = sd.getAttribute('data-replay-side'); renderReplay(); return; }
  const cf = t.closest('[data-replay-conf]');
  if (cf && !replay.result) { replay.conf = Number(cf.getAttribute('data-replay-conf')); renderReplay(); return; }
  const act = t.closest('[data-replay-act]');
  if (!act) return;
  const a = act.getAttribute('data-replay-act');
  if (a === 'next' || a === 'skip') openReplay(true);
  else if (a === 'hub') { switchView('investigate', true); setGameplayStage(1); }
  else if (a === 'clip' && replay.result) shareClipFor({ kind: 'replay', title: replay.card.title, side: replay.result.play.side, outcome: replay.result.play.outcome, won: replay.result.play.won, price: replay.side === 'no' ? 1 - replay.card.yesPrice : replay.card.yesPrice, xp: replay.result.xpGained, calibration: replay.result.calibration });
});

// R-E2, R-E3: Party
function marketRowFor(p) { return (term.rows || []).find(r => r.venue === p.venue && r.id === p.marketId) || null; }
function countdown(iso) {
  const t = Date.parse(iso || '');
  if (!Number.isFinite(t)) return 'resolves when the market does';
  const ms = t - Date.now();
  if (ms <= 0) return 'closed · waiting for the result';
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000);
  return 'closes in ' + (d > 0 ? d + 'd ' : '') + h + 'h';
}
function renderParty() {
  const grid = document.getElementById('partyGrid');
  if (!grid) return;
  const p = term.paper || { positions: [], history: [] };
  const open = (p.positions || []).filter(x => x.venue !== 'base');
  const fake = { kind: 'prediction' };
  grid.innerHTML = open.length ? open.map(x => {
    const row = marketRowFor(x);
    const life = partyLife(x.entryPrice, x.markPrice);
    const tone = life.delta === null ? 'flat' : life.delta >= 0 ? 'up' : 'down';
    return '<article class="party-card">'
      + '<div class="eyebrow">' + esc(x.venue.toUpperCase()) + ' · ' + esc(x.side.toUpperCase()) + ' @ ' + fmtPrice(fake, x.entryPrice) + '</div>'
      + '<h3>' + esc(x.title) + '</h3>'
      + '<div class="life ' + tone + '"><div style="width:' + life.pct + '%"></div></div>'
      + '<div class="kvline"><span>NOW</span><span>' + (x.markPrice === null ? 'no live price' : fmtPrice(fake, x.markPrice) + ' (' + (life.delta >= 0 ? '+' : '−') + (Math.abs(life.delta) * 100).toFixed(1) + '¢)') + '</span></div>'
      + '<div class="kvline"><span>MAX LOSS · IF RIGHT</span><span>' + usd(x.sizeUsd, 2) + ' · ' + usd(x.qty, 2) + '</span></div>'
      + '<div class="kvline"><span>CHECK AT SEAL</span><span>' + (x.checkVerdict ? esc(String(x.checkVerdict).toUpperCase()) : 'none') + (typeof x.confidence === 'number' ? ' · ' + pctLabel(x.confidence) + ' sure' : '') + '</span></div>'
      + '<div class="t-dim mono" style="font-size:11px;">' + esc(countdown(row && row.endDate)) + '</div>'
      + '<div class="party-acts"><button type="button" class="btn secondary sm" data-party-watch="' + esc(x.id) + '">Watch</button>'
      + '<button type="button" class="btn secondary sm" data-party-recheck="' + esc(x.id) + '">Reassess</button>'
      + '<button type="button" class="btn secondary sm" data-close-pos="' + esc(x.id) + '">Close</button></div>'
      + '</article>';
  }).join('') : '<div class="empty">No one in the party yet. A filled practice seal joins here and stays until the market resolves or you close it.</div>';
  const hist = p.history || [];
  const loot = hist.filter(h => h.resolution);
  const outs = hist.filter(h => !h.resolution && h.venue !== 'base');
  setTxt('partyCount', open.length + ' IN PARTY');
  const lootBox = document.getElementById('partyLoot');
  if (lootBox) lootBox.innerHTML = loot.length ? loot.slice(0, 12).map(h => '<button type="button" class="party-row" data-open-loot="' + esc(h.id) + '"><span>' + esc(h.title) + '</span><span class="mono">' + esc(h.resolution.outcome) + (h.resolution.won ? ' ✓' : '') + (h.lootSeenAt ? '' : ' · NEW') + '</span></button>').join('') : '<div class="empty">Loot comes only when a market resolves with your position open.</div>';
  const outBox = document.getElementById('partyOuts');
  if (outBox) outBox.innerHTML = outs.length ? outs.slice(0, 12).map(h => '<div class="party-row"><span>' + esc(h.title) + '</span><span class="mono ' + (h.realizedUsd >= 0 ? 'up' : 'down') + '">' + (h.realizedUsd >= 0 ? '+' : '−') + usd(Math.abs(h.realizedUsd), 2) + ' PRACTICE</span></div>').join('') : '<div class="empty">No withdrawals. Closing before resolution lands here, with no loot.</div>';
  const tilt = p.tilt && p.tilt.active ? p.tilt : null;
  setTxt('partyTilt', tilt ? 'Cool-down: two losing exits in a row. Seals reopen at ' + new Date(tilt.untilMs).toISOString().slice(11, 16) + ' UTC.' : '');
}
document.getElementById('view-party')?.addEventListener('click', async (e) => {
  const t = e.target instanceof Element ? e.target : null;
  if (!t) return;
  const lootBtn = t.closest('[data-open-loot]');
  if (lootBtn) { const h = ((term.paper && term.paper.history) || []).find(x => x.id === lootBtn.getAttribute('data-open-loot')); if (h) openLoot(h); return; }
  const w = t.closest('[data-party-watch]');
  const rc = t.closest('[data-party-recheck]');
  const id = (w || rc) ? (w || rc).getAttribute(w ? 'data-party-watch' : 'data-party-recheck') : null;
  if (!id) return;
  const pos = ((term.paper && term.paper.positions) || []).find(x => x.id === id);
  if (!pos) return;
  const row = marketRowFor(pos);
  if (w) {
    try {
      await fetch('/api/watchlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ venue: pos.venue, marketId: pos.marketId, title: pos.title, price: row ? row.price : pos.entryPrice }) });
      toast('Watching · NAMI tells you when the price moves');
    } catch { toast('Could not add to watch'); }
    return;
  }
  if (!row) { toast('This quest is not in the live list right now; try again shortly.'); return; }
  switchView('investigate', true);
  selectMarket(row);
  setGameplayStage(2);
  runTermCheck();
});

// R-P3: Loot, only on resolution
function openLoot(h) {
  switchView('loot', true);
  const box = document.getElementById('lootStage');
  if (!box || !h || !h.resolution) return;
  const won = Boolean(h.resolution.won);
  const r = lastProgressView ? lastProgressView.rules : null;
  const checked = h.checkVerdict === 'allow' || h.checkVerdict === 'review';
  const cap = currentState && currentState.goalProgress ? Number(currentState.goalProgress.suggestedMaxPositionUsd || 0) : 0;
  const lines = [];
  if (checked && r) lines.push('Checked on Tereno before the seal · +' + r.checkRun + ' XP');
  if (checked && r && (!(cap > 0) || h.sizeUsd <= cap + 1e-9)) lines.push('Seal inside your limits · +' + r.sealInLimits + ' XP');
  if (!lines.length) lines.push('No discipline XP on this one: it was sealed without a valid Tereno check');
  const fake = { kind: 'prediction' };
  box.innerHTML = '<div class="eyebrow" style="color:var(--action);">QUEST RESOLVED // PRACTICE</div>'
    + '<h1 class="loot-title">' + esc(h.title) + '</h1>'
    + '<div class="loot-outcome ' + (won ? 'won' : 'lost') + '">' + esc(h.resolution.outcome) + (won ? ' ✓' : '') + '</div>'
    + '<div class="loot-side">Your side: <b>' + esc(h.side.toUpperCase()) + '</b> @ ' + fmtPrice(fake, h.entryPrice) + (typeof h.confidence === 'number' ? ' · ' + pctLabel(h.confidence) + ' sure' : '') + '</div>'
    + '<div class="loot-pnl ' + (h.realizedUsd >= 0 ? 'up' : 'down') + '">' + (h.realizedUsd >= 0 ? '+' : '−') + usd(Math.abs(h.realizedUsd), 2) + ' PRACTICE</div>'
    + '<div class="loot-lines">' + lines.map(l => '<div>' + esc(l) + '</div>').join('') + '</div>'
    + '<div class="loot-rcpt mono">Tereno verdict at seal: ' + esc(String(h.checkVerdict || 'none').toUpperCase()) + ' · PredictAsiaX settled ' + esc(h.resolution.outcome) + (h.resolution.settledAt ? ' on ' + esc(String(h.resolution.settledAt).slice(0, 10)) : '') + '</div>'
    + '<div class="t-dim" style="margin-top:6px;">' + esc(calibrationText(term.paper && term.paper.calibration)) + '</div>'
    + '<div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap;"><button type="button" class="btn accent" data-loot-act="next">Next quest</button><button type="button" class="btn secondary" data-loot-act="clip" data-trade="' + esc(h.id) + '">Share clip</button><button type="button" class="btn secondary" data-loot-act="party">Party</button></div>'
    + '<div class="chip-compliance">PRACTICE · NOT FINANCIAL ADVICE · 18+ · Market data via PredictAsiaX · Intelligence by Tereno</div>';
  updateRpgDialogue(won ? 'Resolved ' + h.resolution.outcome + '. Your side was right, and it was a checked call. That is the loot.' : 'Resolved ' + h.resolution.outcome + '. Your side missed, inside your limits, so the bankroll did its job. Next quest?', won ? 'LOOT · RIGHT' : 'LOOT · MISSED');
  if (!h.lootSeenAt) fetch('/api/paper/loot-seen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tradeId: h.id }) }).then(() => { h.lootSeenAt = new Date().toISOString(); renderParty(); }).catch(() => {});
}
document.getElementById('view-loot')?.addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-loot-act]') : null;
  if (!b) return;
  const a = b.getAttribute('data-loot-act');
  if (a === 'next') { switchView('investigate', true); setGameplayStage(1); }
  else if (a === 'party') switchView('party', true);
  else if (a === 'clip') {
    const h = ((term.paper && term.paper.history) || []).find(x => x.id === b.getAttribute('data-trade'));
    if (h) shareClipFor({ kind: 'loot', title: h.title, side: h.side, outcome: h.resolution.outcome, won: h.resolution.won, price: h.entryPrice, xp: null, calibration: term.paper && term.paper.calibration });
  }
});

// R-C4: Share Clip, 1080×1920 and 1920×1080, with no balance and no address.
function clipCanvas(d, w, h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const s = Math.min(w, h) / 1080;
  const tall = h > w;
  g.fillStyle = '#08080D'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#FF4D00'; g.fillRect(0, 0, w, 14 * s);
  g.strokeStyle = 'rgba(0,240,255,0.25)'; g.lineWidth = 2 * s; g.strokeRect(40 * s, 40 * s, w - 80 * s, h - 80 * s);
  const pad = 90 * s;
  // NAMI's portrait (same-origin asset, so the canvas stays exportable): right column when wide, below the text when tall.
  const img = document.getElementById('namiFallbackImg');
  const hasImg = Boolean(img && img.complete && img.naturalWidth > 0);
  const ratio = hasImg ? img.naturalWidth / img.naturalHeight : 1;
  const wideH = h - pad * 2 - 150 * s;
  const wideW = wideH * ratio;
  const textMax = (tall || !hasImg ? w - pad * 2 : w - pad * 3 - wideW);
  let y = pad + 40 * s;
  g.textBaseline = 'top';
  g.fillStyle = '#FF4D00'; g.font = '800 ' + Math.round(44 * s) + 'px monospace';
  g.fillText('NAMI // ORACLE RUN', pad, y); y += 80 * s;
  g.fillStyle = '#00F0FF'; g.font = '700 ' + Math.round(30 * s) + 'px monospace';
  g.fillText(d.kind === 'replay' ? 'REPLAY · RESOLVED MARKET' : 'QUEST RESOLVED · PRACTICE', pad, y); y += 70 * s;
  g.fillStyle = '#E7E4DC'; g.font = '800 ' + Math.round(60 * s) + 'px sans-serif';
  const lines = [];
  let line = '';
  String(d.title).split(' ').forEach(wd => { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > textMax && line) { lines.push(line); line = wd; } else line = t; });
  if (line) lines.push(line);
  lines.slice(0, 5).forEach(l => { g.fillText(l, pad, y); y += 74 * s; });
  y += 30 * s;
  g.fillStyle = d.won ? '#7BD88F' : '#E7E4DC'; g.font = '900 ' + Math.round(190 * s) + 'px sans-serif';
  g.fillText(String(d.outcome) + (d.won ? ' ✓' : ''), pad, y); y += 215 * s;
  g.fillStyle = '#E7E4DC'; g.font = '600 ' + Math.round(38 * s) + 'px monospace';
  g.fillText('MY CALL: ' + String(d.side).toUpperCase() + ' @ ' + (d.price * 100).toFixed(1) + '¢', pad, y); y += 58 * s;
  if (d.xp) { g.fillStyle = '#00F0FF'; g.fillText('+' + d.xp + ' XP', pad, y); y += 58 * s; }
  if (d.calibration && d.calibration.shown) { g.fillStyle = '#8C877D'; g.fillText('CALIBRATION ' + d.calibration.brier.toFixed(3) + ' · ' + d.calibration.n + ' CALLS', pad, y); y += 58 * s; }
  if (hasImg) {
    let pw, ph, px, py;
    if (tall) { py = y + 40 * s; ph = Math.min(h - pad - 150 * s - py, (w - pad * 2) / ratio); pw = ph * ratio; px = (w - pw) / 2; }
    else { ph = wideH; pw = wideW; px = w - pad - pw; py = pad; }
    if (ph > 200 * s) {
      g.drawImage(img, px, py, pw, ph);
      g.strokeStyle = '#FF4D00'; g.lineWidth = 3 * s; g.strokeRect(px, py, pw, ph);
    }
  }
  g.fillStyle = '#F2B84B'; g.font = '700 ' + Math.round(26 * s) + 'px monospace';
  g.fillText('PRACTICE · NOT FINANCIAL ADVICE · 18+', pad, h - pad - 70 * s);
  g.fillStyle = '#8C877D'; g.font = '500 ' + Math.round(24 * s) + 'px monospace';
  g.fillText('Market data via PredictAsiaX · Intelligence by Tereno', pad, h - pad - 30 * s);
  return cv;
}
function shareClipFor(d) {
  [[1080, 1920, 'vertical'], [1920, 1080, 'wide']].forEach(([w, h, tag]) => {
    const a = document.createElement('a');
    a.href = clipCanvas(d, w, h).toDataURL('image/png');
    a.download = 'nami-oracle-run-' + tag + '.png';
    document.body.appendChild(a); a.click(); a.remove();
  });
  toast('Share clips saved (vertical and wide). No balance or address on them.');
}
function maybeShowLoot() {
  const p = term.paper;
  if (!p) return;
  term.lootShown = term.lootShown || {};
  const fresh = (p.history || []).find(h => h.resolution && !h.lootSeenAt && !term.lootShown[h.id]);
  if (!fresh) return;
  term.lootShown[fresh.id] = true;
  openLoot(fresh);
}
function renderCalibrationCard() {
  setTxt('profCalib', calibrationText(term.paper && term.paper.calibration));
}

(function wireHoldToSeal() {
  const btn = document.getElementById('holdSealBtn');
  const fill = document.getElementById('holdSealFill');
  if (!btn || !fill) return;
  let raf = 0;
  let t0 = 0;
  let holding = false;
  const DURATION = 1200;
  function cancel() {
    holding = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (!btn.classList.contains('sealed')) fill.style.width = '0%';
  }
  async function triggerSeal() {
    holding = false;
    const r = term.sel;
    const gate = sealGate();
    if (!r || !gate.ok) { cancel(); renderTicket(); return; }
    btn.classList.add('sealed');
    fill.style.width = '100%';
    const unit = term.side === 'no' ? 1 - r.price : r.price;
    term.order = { key: rowKey(r), side: term.side, sizeUsd: gate.size, price: unit, sealedAt: Date.now(), approvalId: null, step: 'sealed', fail: null };
    setOrderTimeline('sealed');
    updateRpgDialogue('Sealed. Confirm it in my window: until you do, nothing is sent. A fill is never a win until the market resolves.', 'SEALED · AWAITING YOUR OK');
    const data = await placeOrder();
    if (data && data.pending && data.approval) {
      term.order.approvalId = data.approval.id;
      setOrderTimeline('sent');
    } else if (data && data.ok) {
      setOrderTimeline('sent');
    } else {
      setOrderTimeline('sealed', 'REJECTED');
      updateRpgDialogue('The order was refused: ' + (data && data.error ? data.error : 'no answer') + '. Nothing was spent.', 'ORDER · REJECTED');
    }
    setTimeout(() => { btn.classList.remove('sealed'); fill.style.width = '0%'; renderTicket(); }, 1200);
  }
  function start(e) {
    if (btn.disabled || btn.classList.contains('sealed') || holding) return;
    if (e && e.type === 'mousedown' && e.button !== 0) return;
    holding = true;
    t0 = performance.now();
    const step = (now) => {
      if (!holding) return;
      const p = Math.min(1, (now - t0) / DURATION);
      fill.style.width = (p * 100) + '%';
      if (p >= 1) { raf = 0; triggerSeal(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  btn.addEventListener('mousedown', start);
  btn.addEventListener('touchstart', start, { passive: true });
  ['mouseup', 'mouseleave', 'touchend', 'touchcancel', 'blur'].forEach(ev => btn.addEventListener(ev, cancel));
  // Keyboard seals only while Space or Enter is held, same 1.2 s as the pointer.
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(e); }
  });
  btn.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') cancel(); });
})();

document.getElementById('ticketChecks')?.addEventListener('click', (e) => {
  const ack = e.target instanceof Element ? e.target.closest('[data-review-ack]') : null;
  if (!ack) return;
  const o = oracleState();
  if (o.state !== 'review') return;
  term.reviewAck[o.key] = true;
  renderTicket();
  updateRpgDialogue('Noted: you read the caution (' + (o.reasons.length ? o.reasons.slice(0, 2).map(reasonText).join(', ') : 'review flags') + '). Size small if you go ahead.', 'ORACLE · CAUTION READ');
});

document.getElementById('gpShareClipBtn')?.addEventListener('click', async () => {
  const r = term.sel;
  const title = r ? r.title : 'PredictAsiaX Market';
  const side = term.side ? term.side.toUpperCase() : 'YES';
  const txt = 'NAMI // ORACLE RUN (' + side + ' @ ' + (r ? fmtPrice(r) : '—') + ')\\n"' + title + '"\\nMarket data via PredictAsiaX · Intelligence by Tereno (Practice/Sandbox · NFA)';
  try { await navigator.clipboard.writeText(txt); toast('Stream card copied for X / Kick!'); }
  catch { toast('Copy failed — summary printed in dialogue.'); }
  updateRpgDialogue('Share card ready for X / Kick (no wallet or balances included): ' + txt.replace(/\\n/g, ' · '), 'SHARE · X / KICK');
});
document.getElementById('gpSearch')?.addEventListener('input', () => renderGpRadar());
document.getElementById('gpBackRadarBtn')?.addEventListener('click', () => setGameplayStage(1));
document.getElementById('gpToggleObBtn')?.addEventListener('click', () => {
  const panel = document.getElementById('paxDetailPanel');
  if (!panel) return;
  const open = panel.classList.toggle('gp-open');
  panel.style.display = open ? 'block' : 'none';
  document.getElementById('gpToggleObBtn').textContent = open ? '− Hide Order Book & Rules' : '+ Order Book & Rules';
});
document.getElementById('gpRunPaxQuoteBtn')?.addEventListener('click', runGameplayPaxQuote);
document.getElementById('gpNextMissionBtn')?.addEventListener('click', () => setGameplayStage(1));
document.getElementById('gpLiveQuoteBtn')?.addEventListener('click', runGameplayPaxQuote);
document.getElementById('gpLiveNextBtn')?.addEventListener('click', () => setGameplayStage(1));
document.getElementById('gpLiveShareBtn')?.addEventListener('click', () => document.getElementById('gpShareClipBtn')?.click());

// Dynamic click delegation for stage-aware RPG Dialogue choices
document.querySelector('#rpgDialogueDock .rpg-actions')?.addEventListener('click', (e) => {
  const btn = e.target instanceof Element ? e.target.closest('[data-gp-act],[data-rpg-act]') : null;
  if (!btn) return;
  const ga = btn.getAttribute('data-gp-act');
  if (ga) {
    if (!document.getElementById('view-investigate')?.classList.contains('active')) switchView('investigate', true);
    if (ga === 'limits') switchView('goals', true);
    else if (ga === 'replay') openReplay(false);
    else if (ga === 'show-all') setGpFilter('pax');
    else if (ga === 'engage-top') {
      const pool = REGION_KEYWORDS[gameplay.filter] ? questRows().filter(r => r.venue === 'predictasiax' && REGION_KEYWORDS[gameplay.filter].test(r.title + ' ' + (r.category || ''))) : questRows();
      const brief = dailyBrief(pool, Date.now());
      const pick = (brief && brief.top) || hotQuests(pool, Date.now(), 1)[0];
      if (pick) selectMarket(pick);
      setGameplayStage(2);
    } else if (ga === 'stage1') setGameplayStage(1);
    else if (ga === 'stage2') setGameplayStage(2);
    else if (ga === 'stage3') setGameplayStage(3);
    else if (ga === 'scan-tereno') runTermCheck();
    else if (ga === 'toggle-ob') document.getElementById('gpToggleObBtn')?.click();
    else if (ga === 'why-move') sendChat('Why is the selected PredictAsiaX market priced here and what are the resolution risks?');
    else if (ga === 'pax-quote') runGameplayPaxQuote();
    else if (ga === 'practice-order') { setOrderTimeline('sealed'); placeOrder(); }
    return;
  }
  const act = btn.getAttribute('data-rpg-act');
  if (act === 'audit') {
    if (!document.getElementById('view-investigate')?.classList.contains('active')) switchView('investigate', true);
    sendChat('Why is this selected market priced here and what are the resolution risks?');
  } else if (act === 'quote') {
    if (!document.getElementById('view-investigate')?.classList.contains('active')) switchView('investigate', true);
    runGameplayPaxQuote();
  } else if (act === 'asia') {
    if (!document.getElementById('view-investigate')?.classList.contains('active')) switchView('investigate', true);
    document.getElementById('paxAsiaToggle')?.click();
  } else if (act === 'goals') {
    switchView('goals', true);
  } else if (act === 'log') {
    openChat();
  }
});
updateRpgChoicesForStage();

let rpgTyper = 0;
function updateRpgDialogue(text, tag) {
  const txtEl = document.getElementById('rpgDialogueText');
  const tagEl = document.getElementById('rpgMoodTag');
  if (tagEl && tag) tagEl.textContent = String(tag);
  if (!txtEl || !text) return;
  const full = String(text);
  if (rpgTyper) { clearInterval(rpgTyper); rpgTyper = 0; }
  let i = 0;
  txtEl.textContent = '';
  rpgTyper = setInterval(() => {
    i += 3;
    txtEl.textContent = full.slice(0, i);
    if (i >= full.length) {
      clearInterval(rpgTyper);
      rpgTyper = 0;
      txtEl.textContent = full;
    }
  }, 16);
}
function syncRpgContext() {
  const ctxEl = document.getElementById('rpgContextTag');
  if (!ctxEl) return;
  if (term && term.sel) {
    ctxEl.textContent = String(term.sel.venue || '').toUpperCase() + ' · ' + String(term.sel.title || '').slice(0, 62) + ' (' + fmtPrice(term.sel) + ')';
  } else {
    ctxEl.textContent = 'PredictAsiaX Primary · Ready';
  }
}
function renderGoals(goal, progress) {
  const g = goal || { active: false, bankrollUsd: 10, dailyTargetPct: 2, maxDailyLossPct: 5, venue: 'predictasiax' };
  const p = progress || {
    dailyTargetUsd: Number(((g.bankrollUsd * g.dailyTargetPct) / 100).toFixed(2)),
    maxDailyLossUsd: Number(((g.bankrollUsd * g.maxDailyLossPct) / 100).toFixed(2)),
    suggestedMaxPositionUsd: g.bankrollUsd <= 10 ? 1 : Math.min(25, Number((g.bankrollUsd * 0.2).toFixed(2))),
    currentPnlUsd: 0,
    progressPct: 0,
    stopTriggered: false,
  };
  const pill = document.getElementById('hudGoalBtn');
  if (pill) pill.textContent = (g.active ? 'LIMITS: ' : 'SET LIMITS: ') + '$' + g.bankrollUsd + ' · STOP ' + g.maxDailyLossPct + '%';
  setTxt('orSysLimits', (g.active ? 'LIMITS $' : 'SET LIMITS $') + g.bankrollUsd + ' · STOP ' + g.maxDailyLossPct + '%');
  const statusPill = document.getElementById('goalStatusPill');
  if (statusPill) {
    statusPill.textContent = p.stopTriggered ? 'STOP HIT · SEALS PAUSED' : (g.active ? 'ON · PRACTICE' : 'NOT SET');
    statusPill.className = 'pill ' + (p.stopTriggered ? 'bad' : (g.active ? 'ok' : 'info'));
  }
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const today = Number(p.currentPnlUsd || 0);
  const stopUsed = p.maxDailyLossUsd > 0 ? Math.max(0, Math.min(100, Math.round((Math.max(0, -today) / p.maxDailyLossUsd) * 100))) : 0;
  setText('goalTargetUsd', (today >= 0 ? '+$' : '−$') + Math.abs(today).toFixed(2));
  setText('goalStopUsd', '-$' + Number(p.maxDailyLossUsd || 0).toFixed(2));
  setText('goalMaxPosUsd', '$' + Number(p.suggestedMaxPositionUsd || 1).toFixed(2));
  setText('goalPctPill', 'STOP ' + stopUsed + '% USED');
  setText('goalPnlVal', (p.currentPnlUsd >= 0 ? '+$' : '-$') + Math.abs(Number(p.currentPnlUsd || 0)).toFixed(2));
  const fill = document.getElementById('goalBarFill');
  if (fill) fill.style.width = stopUsed + '%';
  setText('goalMaxHint', '$' + Number(p.suggestedMaxPositionUsd || 1).toFixed(2) + ' (20% of bankroll' + (g.bankrollUsd <= 10 ? ', $1 cap up to $10)' : ', $25 cap)'));
  setText('gpExecGoalBadge', '$' + g.bankrollUsd + ' · STOP ' + g.maxDailyLossPct + '%');
  setText('gpExecGoalAdvice', 'Max ' + usd(Number(p.suggestedMaxPositionUsd || 1), 2) + ' per setup · daily stop −' + usd(Number(p.maxDailyLossUsd || 0), 2) + ' · returns are never guaranteed.');
  renderMission();
  const candEl = document.getElementById('goalCandidates');
  if (candEl && term && Array.isArray(term.rows) && term.rows.length) {
    const paxRows = term.rows.filter(r => r.venue === 'predictasiax');
    const asiaRows = paxRows.filter(r => r.isAsiaFocused);
    const pool = asiaRows.length ? asiaRows : paxRows;
    const top = pool.sort((a, b) => (b.volume24hUsd || 0) - (a.volume24hUsd || 0)).slice(0, 4);
    candEl.innerHTML = top.length
      ? top.map(r => '<div class="goal-cand"><div style="min-width:0;"><div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px;">' + esc(r.title) + '</div><div class="mono t-dim" style="font-size:11px;">YES ' + fmtPrice(r) + ' · VOL ' + fmtUsdShort(r.volume24hUsd) + ' · PREDICTASIAX</div></div><button type="button" class="btn secondary sm" data-goal-pick="' + esc(rowKey(r)) + '">Load</button></div>').join('')
      : '<div class="empty">Open Markets tab to sync live PredictAsiaX Asia markets.</div>';
  }
}
async function saveGoalPayload(payload) {
  const res = await fetch('/api/goals', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await res.json();
  if (res.ok && data.ok) {
    renderGoals(data.goal, data.progress);
    const msg = 'Limits saved: $' + data.goal.bankrollUsd + ' practice bankroll, daily stop −$' + Number(data.progress.maxDailyLossUsd).toFixed(2) + ', max $' + Number(data.progress.suggestedMaxPositionUsd).toFixed(2) + ' per setup. I keep every seal inside them, and we check each quest on Tereno first.';
    updateRpgDialogue(msg, 'LIMITS · PRACTICE');
    toast('Limits saved');
    refreshState();
  }
}
document.querySelectorAll('[data-goal-preset]').forEach(btn => btn.addEventListener('click', () => {
  const [b, d, s] = String(btn.getAttribute('data-goal-preset') || '10,2,5').split(',').map(Number);
  document.getElementById('goalBankroll').value = String(b);
  document.getElementById('goalDailyPct').value = String(d);
  document.getElementById('goalStopPct').value = String(s);
  saveGoalPayload({ active: true, bankrollUsd: b, dailyTargetPct: d, maxDailyLossPct: s, venue: 'predictasiax', asiaFocus: true });
}));
document.getElementById('goalForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  saveGoalPayload({
    active: true,
    bankrollUsd: Number(document.getElementById('goalBankroll').value || 10),
    dailyTargetPct: Number(document.getElementById('goalDailyPct').value || 2),
    maxDailyLossPct: Number(document.getElementById('goalStopPct').value || 5),
    venue: document.getElementById('goalVenue').value || 'predictasiax',
    asiaFocus: true,
  });
});
document.getElementById('goalOpenPaxBtn')?.addEventListener('click', () => switchView('investigate', true));
document.getElementById('goalCandidates')?.addEventListener('click', (e) => {
  const btn = e.target instanceof Element ? e.target.closest('[data-goal-pick]') : null;
  if (!btn) return;
  const row = (term.rows || []).find(r => rowKey(r) === btn.getAttribute('data-goal-pick'));
  switchView('investigate', true);
  if (row) setTimeout(() => { selectMarket(row); setGameplayStage(2); }, 80);
});
document.getElementById('rpgExpandBtn')?.addEventListener('click', () => {
  const dock = document.getElementById('rpgDialogueDock');
  const btn = document.getElementById('rpgExpandBtn');
  if (!dock) return;
  const exp = dock.classList.toggle('expanded');
  if (btn) btn.textContent = exp ? 'Compact' : 'Expand';
});
document.getElementById('rpgForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = document.getElementById('rpgInput');
  const txt = (inp && inp.value || '').trim();
  if (!txt) return;
  inp.value = '';
  const goalMatch = txt.match(/(?:\\$|usd|d[oó]lar(?:es)?)\\s*([0-9]+(?:\\.[0-9]+)?)|([0-9]+(?:\\.[0-9]+)?)\\s*(?:usd|d[oó]lar(?:es)?)/i);
  const pctMatch = txt.match(/([0-9]+(?:\\.[0-9]+)?)\\s*%/);
  if (goalMatch && pctMatch && /stop|loss|perda|limit/i.test(txt)) {
    const bankroll = Number(goalMatch[1] || goalMatch[2] || 10);
    const stopPct = Math.max(0.5, Math.min(50, Number(pctMatch[1] || 5)));
    document.getElementById('goalBankroll').value = String(bankroll);
    document.getElementById('goalStopPct').value = String(stopPct);
    saveGoalPayload({ active: true, bankrollUsd: bankroll, maxDailyLossPct: stopPct, venue: 'predictasiax', asiaFocus: true });
    return;
  }
  updateRpgDialogue('Thinking about: "' + txt.slice(0, 90) + '"…', 'PROCESSING · TERENO');
  sendChat(txt);
});

function openChat() {
  document.getElementById('chatDrawer').classList.add('open');
  document.getElementById('chatDrawer').setAttribute('aria-hidden', 'false');
  document.getElementById('chatScrim').classList.add('open');
  setTimeout(() => document.getElementById('chatInput').focus(), 120);
}
function closeChat() {
  document.getElementById('chatDrawer').classList.remove('open');
  document.getElementById('chatDrawer').setAttribute('aria-hidden', 'true');
  document.getElementById('chatScrim').classList.remove('open');
}
document.getElementById('askNamiBtn').addEventListener('click', openChat);
document.getElementById('namiMicBtn').addEventListener('click', openChat);
document.getElementById('chatCloseBtn').addEventListener('click', closeChat);
document.getElementById('chatScrim').addEventListener('click', closeChat);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeChat(); });

/* Oracle Run shell (direction screens): top LV/streak, NAMI system block, clock, battle head. Real data only. */
var orLatencyMs = null;
var orLiveSince = null;
const OR_REGION_COORDS = { korea: '37.5665° N, 126.9780° E', japan: '35.6762° N, 139.6503° E', china: '31.2304° N, 121.4737° E', sea: '1.3521° N, 103.8198° E', india: '19.0760° N, 72.8777° E', esports: '22.3193° N, 114.1694° E' };
const OR_REGION_NAMES = { korea: 'KOREA', japan: 'JAPAN', china: 'GREATER CHINA', sea: 'SEA', india: 'INDIA', esports: 'ESPORTS' };
function orRegionOf(r) {
  if (!r) return null;
  const text = r.title + ' ' + (r.category || '');
  for (const k of Object.keys(REGION_KEYWORDS)) if (REGION_KEYWORDS[k].test(text)) return k;
  return null;
}
function renderOrProgress(p, clsName) {
  setTxt('orLvNum', String(p.level));
  const bar = document.getElementById('orLvBar');
  if (bar) {
    const on = Math.round((p.pct || 0) / 10);
    bar.innerHTML = Array.from({ length: 10 }, (_, i) => '<i' + (i < on ? ' class="on"' : '') + '></i>').join('');
  }
  setTxt('orStreakNum', p.streakDays + ' DAY' + (p.streakDays === 1 ? '' : 'S'));
  setTxt('orSysClass', String(clsName || 'Rookie').toUpperCase() + ' · XP');
  setTxt('orSysXp', p.levelXp + ' / ' + p.nextLevelXp);
  const xb = document.getElementById('orSysXpBar');
  if (xb) xb.style.width = (p.pct || 0) + '%';
  renderOrCalib();
}
function renderOrCalib() {
  const c = term && term.paper ? term.paper.calibration : null;
  const cb = document.getElementById('orSysCalibBar');
  if (!c) { setTxt('orSysCalib', '—'); if (cb) cb.style.width = '0%'; return; }
  if (!c.shown) { setTxt('orSysCalib', c.n + ' / 10 CALLS'); if (cb) cb.style.width = Math.min(100, c.n * 10) + '%'; return; }
  setTxt('orSysCalib', 'BRIER ' + c.brier.toFixed(3));
  if (cb) cb.style.width = Math.max(4, Math.round((1 - Math.min(0.25, c.brier) / 0.25) * 100)) + '%';
}
function renderOrBattleHead(r) {
  const reg = orRegionOf(r);
  const venue = r.venue === 'predictasiax' ? 'PREDICTASIAX' : String(r.venue).toUpperCase();
  setTxt('orKicker', '[ ' + (reg ? OR_REGION_NAMES[reg] + ' · ' : '') + venue + ' ]');
  const exp = r.endDate ? String(r.endDate).slice(0, 10) : null;
  setTxt('orChartMeta', 'VOL ' + fmtUsdShort(r.volume24hUsd) + (exp ? ' · EXP ' + exp : '') + ' · SOURCE: ' + venue);
}
setInterval(() => {
  const d = new Date();
  setTxt('orClock', String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' UTC');
  if (orLiveSince && Number.isFinite(orLiveSince)) {
    const sec = Math.max(0, Math.floor((Date.now() - orLiveSince) / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
    setTxt('orLiveClock', (h > 99 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0')));
  } else setTxt('orLiveClock', '');
  const reg = typeof gameplay !== 'undefined' && OR_REGION_NAMES[gameplay.filter] ? OR_REGION_NAMES[gameplay.filter] : 'ASIA';
  setTxt('orRegion', reg);
}, 1000);
document.getElementById('orSysLimits')?.addEventListener('click', () => switchView('goals', true));
document.getElementById('orLvBtn')?.addEventListener('click', () => switchView('profile', true));

/* F5 · Live (Kick): overlay scene, Crowd vs NAMI tally, overlay URL. Votes never reach orders (R-C3). */
var liveState = null; // var: setGameplayStage may read it before this line runs
let liveFocusKey = '';
function renderLive(v) {
  if (!v || !v.ok) return;
  liveState = v;
  const chatOn = v.chat && v.chat.status === 'connected';
  const pill = document.getElementById('gpKickPill');
  if (pill) {
    pill.className = 'live-pill' + (chatOn ? ' on' : '');
    pill.lastChild.textContent = chatOn ? 'KICK · ' + String(v.chat.channel).toUpperCase() : v.chat && v.chat.status === 'connecting' ? 'KICK · CONNECTING' : v.chat && v.chat.status === 'error' ? 'KICK · ERROR' : 'KICK · OFF';
  }
  const ch = document.getElementById('kickChannel');
  if (ch && document.activeElement !== ch) ch.value = v.kickChannel ? 'kick.com/' + v.kickChannel : '';
  const btn = document.getElementById('kickConnectBtn');
  if (btn) btn.textContent = v.kickChannel ? 'Disconnect' : 'Connect';
  const tug = document.getElementById('gpCrowdTug');
  const c = v.crowd || {};
  if (tug) tug.style.opacity = chatOn && c.total ? '1' : '0.45';
  const yes = document.getElementById('gpCrowdYes');
  if (yes) yes.style.width = (chatOn && c.yesPct != null ? Math.max(2, Math.min(98, c.yesPct)) : 50) + '%';
  setTxt('gpCrowdYesLbl', chatOn && c.yesPct != null ? 'CHAT YES ' + c.yesPct + '%' : 'CHAT YES —');
  setTxt('gpCrowdNoLbl', chatOn && c.yesPct != null ? (100 - c.yesPct) + '% NO · ' + c.total : '— NO');
  const box = document.getElementById('gpCrowdChat');
  if (box) {
    box.textContent = '';
    const line = (html, cls) => { const p = document.createElement('p'); if (cls) p.className = cls; p.append(...html); box.appendChild(p); };
    if (!chatOn) {
      const msg = v.chat && v.chat.status === 'error' ? 'Kick chat: ' + (v.chat.error || 'not reachable') + ' NAMI retries on its own.' : v.chat && v.chat.status === 'connecting' ? 'Connecting to kick.com/' + v.chat.channel + '…' : 'Kick chat is not connected yet. Connect your channel below: chat votes with !yes or !no and the tally shows up here next to NAMI’s pick.';
      const sp = document.createElement('span'); sp.style.color = 'var(--muted)'; sp.textContent = msg; line([sp]);
    } else if (!(v.recentVotes || []).length) {
      const sp = document.createElement('span'); sp.style.color = 'var(--muted)'; sp.textContent = v.crowd && v.crowd.round ? 'Chat is connected. Waiting for the first !yes or !no on this quest.' : 'Chat is connected. Votes open when a quest is on the board.'; line([sp]);
    } else {
      v.recentVotes.forEach(r => { const b = document.createElement('b'); b.textContent = r.user; const t = document.createTextNode(r.side === 'YES' ? '!yes' : '!no'); line([b, t], r.side === 'NO' ? 'no' : ''); });
    }
  }
  document.querySelectorAll('#liveScenes [data-scene]').forEach(b => b.classList.toggle('on', b.getAttribute('data-scene') === v.scene));
  setTxt('overlayUrl', v.overlayUrl || 'Overlay URL unavailable here');
}
function loadLive() {
  return fetch('/api/live', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(renderLive).catch(() => {});
}
function postLive(patch) {
  return fetch('/api/live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(patch) })
    .then(r => r.json()).then(v => { if (v && v.ok) renderLive(v); else if (v && v.error) updateRpgDialogue(v.error, 'LIVE · KICK'); }).catch(() => {});
}
function pushLiveFocus() {
  if (gameplay.stage !== 2 && gameplay.stage !== 3) return;
  const r = typeof term !== 'undefined' && term.sel && term.sel.kind === 'prediction' ? term.sel : null;
  if (!r) return;
  const key = r.venue + '|' + r.id + '|' + Math.round(Number(r.price) * 1000);
  if (key === liveFocusKey) return;
  liveFocusKey = key;
  postLive({ focus: { venue: r.venue, marketId: r.id, title: r.title, yesPrice: Number(r.price) } });
}
setInterval(() => {
  if (document.hidden) return;
  try { pushLiveFocus(); } catch (_) {}
  if (gameplay.stage === 3) loadLive();
}, 2000);
document.getElementById('kickForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('kickChannel');
  if (liveState && liveState.kickChannel) { postLive({ kickChannel: null }); return; }
  postLive({ kickChannel: input.value.trim() });
});
document.querySelectorAll('#liveScenes [data-scene]').forEach(b => b.addEventListener('click', () => postLive({ scene: b.getAttribute('data-scene') })));
document.getElementById('overlayCopyBtn').addEventListener('click', () => {
  if (liveState && liveState.overlayUrl && navigator.clipboard) navigator.clipboard.writeText(liveState.overlayUrl).then(() => updateRpgDialogue('Overlay URL copied. In OBS: Sources › + › Browser, paste it, 1920×1080.', 'LIVE · OVERLAY')).catch(() => {});
});
document.getElementById('overlayRotateBtn').addEventListener('click', () => {
  fetch('/api/live/rotate', { method: 'POST' }).then(r => r.json()).then(v => { renderLive(v); updateRpgDialogue('New overlay URL. The old one stopped working: update the Browser source in OBS.', 'LIVE · OVERLAY'); }).catch(() => {});
});
document.addEventListener('keydown', (e) => {
  if (gameplay.stage !== 3 || e.altKey || e.ctrlKey || e.metaKey) return;
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  if (!e.shiftKey) return;
  const scene = { Digit1: 'starting', Digit2: 'battle', Digit3: 'loot', Digit4: 'brb' }[e.code];
  if (scene) { e.preventDefault(); postLive({ scene }); }
});

function setActivity(act) {
  if (typeof window.__namiSetActivity === 'function') window.__namiSetActivity(act);
}
function namiEvent(ev) {
  if (ev && ev.text) {
    const tag = ev.state === 'risk_detected' ? 'RISK FLAG · TERENO' : ev.state === 'victory' ? 'COMPLETED' : 'NAMI · SPEAKING';
    updateRpgDialogue(ev.text, tag);
  }
  if (typeof window.__namiCompanionEvent === 'function') window.__namiCompanionEvent(ev);
}

// ---------- Markets / Investigate ----------
function setInvestigateMarket(m) {
  currentInvMarket = m;
  document.querySelectorAll('#invTabs .subtab').forEach(t => t.classList.toggle('active', t.dataset.market === m));
  document.getElementById('invBaseFields').style.display = m === 'base' ? 'block' : 'none';
  document.getElementById('invMarketFields').style.display = m === 'base' ? 'none' : 'block';
  document.getElementById('invTickerWrap').style.display = m === 'kalshi' ? 'flex' : 'none';
  document.getElementById('invCompareWrap').style.display = m === 'kalshi' ? 'flex' : 'none';
  updateCostPreview();
}
document.querySelectorAll('#invTabs .subtab').forEach(t => t.addEventListener('click', () => { invMarketPicked = true; setInvestigateMarket(t.dataset.market); }));

function updateCostPreview() {
  const rail = document.getElementById('invRail').value;
  const mode = document.getElementById('invBaseMode').value;
  const hasPaid = Boolean(currentState && (currentState.intelWalletAddress || currentState.prepaidKeyConfigured));
  let copy = '';
  if (rail === 'free_trial' || (rail === 'auto' && !hasPaid)) {
    copy = 'Free daily check · <strong style="color:var(--bone);">$0</strong>, no wallet needed';
  } else if (rail === 'credit') {
    copy = 'Paid with your earned credits · <strong style="color:var(--bone);">$0 USDC</strong>';
  } else {
    const est = currentInvMarket === 'base'
      ? (mode === 'launch' ? '$0.02 shared / $0.07 fresh' : mode === 'holders' ? '$0.01 shared / $0.04 fresh' : mode === 'full' ? '$0.04–$0.14' : '$0.01 shared / $0.03 fresh')
      : '$0.01 shared / $0.05 fresh';
    copy = 'Base USDC · about <strong style="color:var(--bone);">' + est + '</strong>';
  }
  document.getElementById('invCostPreview').innerHTML = '<span>' + copy + '</span><span class="pill ok">Within your limits</span>';
}
document.getElementById('invRail').addEventListener('change', updateCostPreview);
document.getElementById('invBaseMode').addEventListener('change', updateCostPreview);

document.getElementById('presetPaxAsia')?.addEventListener('click', () => {
  invMarketPicked = true;
  setInvestigateMarket('predictasiax');
  document.getElementById('invQuestion').value = (term.sel && term.sel.venue === 'predictasiax' && term.sel.title)
    ? term.sel.title
    : "Will South Korea's SA Unemployment Rate not change between October and November 2026?";
  document.getElementById('invUrl').value = (term.sel && term.sel.venue === 'predictasiax' && term.sel.url)
    ? term.sel.url
    : 'https://predictasiax.com/markets/pm-will-south-koreas-sa-unemployment-rate-not-change-be-9b286d';
  updateCostPreview();
});
document.getElementById('presetBaseUsdc').addEventListener('click', () => {
  setInvestigateMarket('base');
  document.getElementById('invAddress').value = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  document.getElementById('invBaseMode').value = 'contract';
  updateCostPreview();
});
document.getElementById('presetKalshiFed').addEventListener('click', () => {
  setInvestigateMarket('kalshi');
  document.getElementById('invQuestion').value = 'Will the Federal Reserve cut rates at the December 2026 FOMC meeting?';
  document.getElementById('invTicker').value = 'KXFEDDECISION-26DEC';
  document.getElementById('invCompare').checked = true;
  updateCostPreview();
});
document.getElementById('presetPolyUma').addEventListener('click', () => {
  setInvestigateMarket('polymarket');
  document.getElementById('invQuestion').value = 'Will ETH trade above $5,000 before December 31, 2026?';
  updateCostPreview();
});

function jumpInvestigateBase(addr) {
  switchView('investigate');
  setInvestigateMarket('base');
  if (addr) document.getElementById('invAddress').value = addr;
}

const VERDICT_WORDS = { allow: 'No red flags', review: 'Caution flags', block: 'Risk flags', unavailable: 'No result' };
function verdictPill(v) {
  const cls = v === 'allow' ? 'ok' : v === 'review' ? 'warn' : 'bad';
  return '<span class="pill ' + cls + '">' + esc(VERDICT_WORDS[v] || String(v || 'unknown')) + '</span>';
}

function checkRan(report) {
  return Boolean(report && (report.checks || []).some(c => c.outcome && c.outcome.ok && c.outcome.envelope));
}
function notRunReason(report) {
  const c = (report.checks || []).find(x => x.outcome && !x.outcome.ok);
  return c ? String(c.outcome.policyReasonCode || c.outcome.error || 'No answer from tereno.') : 'No answer from tereno.';
}
function renderNotRun(report) {
  return '<div class="verdict-box review"><div class="verdict-head"><span class="pill warn">Check did not run</span><span>' + esc(report.subject) + '</span></div>'
    + '<div style="color:var(--muted);">' + esc(notRunReason(report)) + '</div>'
    + '<div style="margin-top:10px;color:var(--muted);">Nothing was spent and nothing is known about this market yet. You can approve a paid check, or solve a quest under Work to earn check credits.</div>'
    + '<div class="action-row" style="margin-top:12px;"><button type="button" class="btn sm" data-paid-check="1">Ask for a paid check</button><button type="button" class="btn secondary sm" data-jump="work">Earn credits</button></div></div>';
}

function safeHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return '#';
  try {
    const u = new URL(raw, window.location.origin);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '#';
  } catch {
    return '#';
  }
}

function renderVerdictCard(report) {
  if (!checkRan(report)) return renderNotRun(report);
  const v = report.overallVerdict || 'unavailable';
  const cls = v === 'allow' ? 'allow' : v === 'review' ? 'review' : 'block';
  const firstEnv = (report.checks || []).find(c => c.outcome && c.outcome.envelope)?.outcome?.envelope;
  const cacheStatus = firstEnv && firstEnv.cacheStatus ? firstEnv.cacheStatus : 'unknown';
  const banner = cacheStatus === 'hit' || cacheStatus === 'partial'
    ? '<div class="graph-banner hit"><strong>Shared result.</strong> Another agent already verified this on Tereno, so NAMI reused it instead of paying for a fresh check.</div>'
    : '<div class="graph-banner seed"><strong>Fresh check.</strong> NAMI computed this now. When other agents reuse it, you earn 20% in credits.</div>';
  const receipts = (report.receiptUrls || []).map(u => '<a href="' + esc(safeHttpUrl(u)) + '" target="_blank" rel="noreferrer">' + esc(u) + '</a>').join('<br/>') || '—';
  const checks = (report.checks || []).map(c => {
    const env = c.outcome && c.outcome.envelope;
    const status = c.outcome.ok
      ? ((env && env.verdict ? (VERDICT_WORDS[env.verdict] || env.verdict) : 'OK') + ' · ' + (env && env.cacheStatus || 'unknown') + ' · ' + usd(c.outcome.paidUsd, 4) + ' via ' + c.outcome.rail)
      : ('Failed: ' + (c.outcome.policyReasonCode || c.outcome.error));
    return '<div style="margin-top:6px;"><strong>' + esc(c.capabilityId) + '</strong> — ' + esc(status) + (env && env.summary ? '<div style="color:var(--muted);">' + esc(env.summary) + '</div>' : '') + '</div>';
  }).join('');
  return banner + '<div class="verdict-box ' + cls + '">'
    + '<div class="verdict-head">' + verdictPill(v) + '<span>' + esc(report.subject) + '</span></div>'
    + '<div class="card-sub">Venue ' + esc(report.venue) + ' · paid ' + usd(report.totalPaidUsd, 4) + ' USDC</div>'
    + (report.reasonCodes && report.reasonCodes.length ? '<div style="margin-top:8px;"><strong>Why:</strong> ' + esc(report.reasonCodes.join(', ')) + '</div>' : '')
    + '<div style="margin-top:8px;">' + checks + '</div>'
    + '<div style="margin-top:10px;"><strong>Receipts</strong><br/>' + receipts + '</div>'
    + (report.eligibility ? '<div style="margin-top:8px;color:var(--muted);">' + esc(report.eligibility.reason) + '</div>' : '')
    + (report.limitations && report.limitations.length ? '<div style="margin-top:8px;color:var(--muted);">Limits: ' + esc(report.limitations.slice(0, 3).join(' ; ')) + '</div>' : '')
    + '<div class="verdict-foot">Automated check, not investment advice. It can miss risks or be out of date. The decision is yours.</div>'
    + '</div>';
}

document.getElementById('invForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('invSubmit');
  const out = document.getElementById('invResult');
  const badge = document.getElementById('invStatusBadge');
  const subject = currentInvMarket === 'base'
    ? short(document.getElementById('invAddress').value.trim())
    : currentInvMarket === 'predictasiax'
      ? (document.getElementById('invQuestion').value.trim().slice(0, 56) || 'PredictAsiaX market')
      : (document.getElementById('invTicker').value.trim() || 'market');
  btn.disabled = true;
  badge.textContent = 'Checking…';
  badge.className = 'pill info';
  out.innerHTML = '<div class="verdict-box">NAMI is checking ' + esc(subject) + '…</div>';
  setActivity({ mood: 'checking', task: 'Checking ' + subject, pct: 45, line: 'Checking ' + subject + ' on Tereno…' });
  try {
    const payload = lastDeepPayload = {
      market: currentInvMarket,
      rail: document.getElementById('invRail').value,
      address: document.getElementById('invAddress').value.trim(),
      baseMode: document.getElementById('invBaseMode').value,
      question: document.getElementById('invQuestion').value.trim(),
      ticker: document.getElementById('invTicker').value.trim(),
      marketUrl: document.getElementById('invUrl').value.trim(),
      compareVenues: document.getElementById('invCompare').checked,
    };
    const res = await fetch('/api/investigate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    setActivity(null);
    if (needsNotice(data)) {
      badge.textContent = 'Notice needed';
      badge.className = 'pill warn';
      out.innerHTML = '<div class="verdict-box">Accept the owner notice first, then run the check again.</div>';
    } else if (approvalHint(data)) {
      badge.textContent = 'Waiting for you';
      badge.className = 'pill you';
      out.innerHTML = '<div class="verdict-box">This check spends USDC, so NAMI is asking for your OK in her window (or under Today → Needs you).</div>';
    } else if (!res.ok || !data.ok) {
      badge.textContent = 'Error';
      badge.className = 'pill bad';
      out.innerHTML = '<div class="verdict-box block">' + esc(data.error || ('HTTP ' + res.status)) + '</div>';
      namiEvent({ state: 'confused', text: 'That check did not go through: ' + (data.error || ('HTTP ' + res.status)) });
    } else {
      const v = data.report.overallVerdict || 'unavailable';
      if (!checkRan(data.report)) {
        lastDeepPayload = payload;
        badge.textContent = 'Did not run';
        badge.className = 'pill warn';
        out.innerHTML = renderNotRun(data.report);
        return;
      }
      badge.textContent = VERDICT_WORDS[v] || v;
      badge.className = 'pill ' + (v === 'allow' ? 'ok' : v === 'review' ? 'warn' : 'bad');
      out.innerHTML = renderVerdictCard(data.report);
      rememberCheck(payload, v, data.report);
      if (data.autoApproved) toast('Check auto-approved within your session limit.');
      if (v === 'block') namiEvent({ state: 'risk_detected', text: subject + ' has risk flags. Read the details before you decide.' });
      else if (v === 'review') namiEvent({ state: 'confused', text: subject + ' has caution flags. Worth a closer look.' });
      else namiEvent({ state: 'greeting', expression: 'smile', text: 'No red flags in this check for ' + subject + '. Checks can still be wrong.' });
      refreshState();
    }
  } catch (err) {
    setActivity(null);
    badge.textContent = 'Error';
    badge.className = 'pill bad';
    out.innerHTML = '<div class="verdict-box block">' + esc(err) + '</div>';
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('invGraphBtn').addEventListener('click', async () => {
  const target = currentInvMarket === 'base'
    ? document.getElementById('invAddress').value.trim()
    : (document.getElementById('invTicker').value.trim() || document.getElementById('invQuestion').value.trim());
  const out = document.getElementById('invResult');
  const badge = document.getElementById('invStatusBadge');
  badge.textContent = 'Shared record';
  badge.className = 'pill info';
  out.innerHTML = '<div class="verdict-box">Looking up what other agents found about ' + esc(short(target)) + '…</div>';
  try {
    const res = await fetch('/api/context-graph?target=' + encodeURIComponent(target));
    const data = await res.json();
    if (data.ok && data.status === 200) {
      out.innerHTML = '<div class="graph-banner hit"><strong>Shared record found</strong> for ' + esc(short(target)) + '.</div>'
        + '<div class="verdict-box allow"><pre style="white-space:pre-wrap;font-family:var(--mono);font-size:12px;">' + esc(JSON.stringify(data.data, null, 2).slice(0, 2400)) + '</pre></div>';
    } else {
      out.innerHTML = '<div class="graph-banner seed"><strong>No shared record yet (' + esc(String(data.status || res.status)) + ').</strong> ' + esc((data.data && (data.data.message || data.data.error)) || 'Nobody has verified this yet, or reading needs credits. Solve one quest under Work to unlock free reads.') + '</div>';
    }
  } catch (err) {
    out.innerHTML = '<div class="verdict-box block">' + esc(err) + '</div>';
  }
});

// ---------- Chat ----------
function appendChat(role, meta, text) {
  const log = document.getElementById('chatLog');
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + role;
  wrap.innerHTML = '<div class="msg-meta">' + esc(meta) + '</div><div>' + esc(text) + '</div>';
  log.appendChild(wrap);
  log.scrollTop = log.scrollHeight;
}
async function sendChat(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return;
  const input = document.getElementById('chatInput');
  const btn = document.getElementById('chatSend');
  const winBtn = document.getElementById('namiAskSend');
  appendChat('user', 'You', trimmed);
  input.value = '';
  btn.disabled = true;
  if (winBtn) winBtn.disabled = true;
  setActivity({ mood: 'checking', task: 'Thinking about: ' + trimmed.slice(0, 40), pct: 40 });
  try {
    const uiContext = term && term.sel ? {
      activeView: (document.querySelector('.view.active') || {}).id || 'view-home',
      selectedMarket: {
        venue: term.sel.venue,
        id: term.sel.id,
        title: term.sel.title,
        category: term.sel.category || 'General',
        yesPrice: term.sel.price,
        noPrice: term.sel.kind === 'prediction' ? Number((1 - term.sel.price).toFixed(4)) : null,
        volumeUsd: term.sel.volume24hUsd,
        spread: term.paxDetail && term.paxDetail.orderbook ? term.paxDetail.orderbook.spread : null,
        chartRange: term.range,
        resolutionSummary: term.paxDetail && term.paxDetail.resolution ? (term.paxDetail.resolution.rulesText || term.paxDetail.resolution.status) : null,
        lastCheckVerdict: currentCheck(),
        paxConnected: Boolean(term.paxConnected),
      },
    } : undefined;
    const res = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: trimmed, uiContext }) });
    const data = await res.json();
    if (needsNotice(data)) {
      appendChat('nami', 'NAMI · notice', data.error || 'Read and accept the owner notice first.');
      return;
    }
    if (!res.ok || !data.ok) {
      appendChat('nami', 'NAMI · error', data.error || ('HTTP ' + res.status));
    } else {
      const r = data.result;
      const cost = typeof r.estimatedLlmCostUsd === 'number' && r.estimatedLlmCostUsd > 0 ? ' · ~$' + r.estimatedLlmCostUsd.toFixed(4) : '';
      appendChat('nami', 'NAMI · ' + String(r.actionName || r.mode).replace(/_/g, ' ').toLowerCase() + cost, r.reply);
      if (r.cosmetic) namiEvent({ type: 'cosmetic', text: r.reply, ...r.cosmetic });
      else namiEvent({ type: 'chat_reply', state: 'speaking', text: r.reply });
      refreshState();
    }
  } catch (err) {
    appendChat('nami', 'NAMI · error', String(err));
  } finally {
    btn.disabled = false;
    if (winBtn) winBtn.disabled = false;
    setActivity(null);
    if (document.getElementById('chatDrawer').classList.contains('open')) input.focus();
  }
}
document.getElementById('namiAskForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const el = document.getElementById('namiAskInput');
  const text = el.value;
  el.value = '';
  sendChat(text);
});
document.querySelectorAll('.nw-quick button[data-prompt]').forEach(c => c.addEventListener('click', () => sendChat(c.dataset.prompt)));
document.getElementById('namiHistoryBtn').addEventListener('click', openChat);
document.getElementById('chatForm').addEventListener('submit', (e) => { e.preventDefault(); sendChat(document.getElementById('chatInput').value); });
document.querySelectorAll('#chatDrawer .chip[data-prompt]').forEach(c => c.addEventListener('click', () => sendChat(c.dataset.prompt)));

// ---------- Watcher / Auto-work / Session Autonomy ----------
async function postWatch(body) {
  const res = await fetch('/api/watch/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (needsNotice(data)) return;
  if (!res.ok || !data.ok) { toast(data.error || ('HTTP ' + res.status)); return; }
  refreshState();
}
async function postAutonomy(body, msgEl) {
  const res = await fetch('/api/autonomy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (needsNotice(data)) {
    if (msgEl) msgEl.textContent = 'Accept the owner notice first.';
    return false;
  }
  if (!res.ok || !data.ok) {
    const err = data.error || ('HTTP ' + res.status);
    if (msgEl) msgEl.textContent = 'Error: ' + err;
    toast(err);
    return false;
  }
  const a = data.autonomy || {};
  const label = (a.autoSolveQuests || a.autoApproveChecksUpToUsd > 0)
    ? 'Session autonomy updated.'
    : 'Session autonomy turned off.';
  if (msgEl) msgEl.textContent = label + ' Resets when NAMI restarts.';
  toast(label);
  await refreshState();
  return true;
}
document.getElementById('watchSaveBtn').addEventListener('click', () => {
  const intervalMs = Math.max(5, Number(document.getElementById('watchInterval').value || 60)) * 1000;
  postWatch({ intervalMs, autoSolveQuests: document.getElementById('watchAutoSolve').value === 'true' });
});
document.getElementById('workAutoSolveBtn').addEventListener('click', async () => {
  const cur = Boolean(currentState && currentState.autonomy && currentState.autonomy.autoSolveQuests);
  await postAutonomy({ autoSolveQuests: !cur });
});
document.getElementById('autonomyForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('autonomyMsg');
  msg.textContent = 'Saving…';
  await postAutonomy({
    autoSolveQuests: document.getElementById('autoSolveQuestsSel').value === 'true',
    autoApproveChecksUpToUsd: Number(document.getElementById('autoApproveChecksSel').value || 0),
  }, msg);
});
document.getElementById('watchPauseBtn').addEventListener('click', () => {
  postWatch({ paused: !(currentState && currentState.watcher && currentState.watcher.paused) });
});
document.getElementById('autoWorkSwitch').addEventListener('click', () => {
  postWatch({ paused: !(currentState && currentState.watcher && currentState.watcher.paused) });
});
async function tickNow(btn) {
  if (btn) btn.disabled = true;
  setActivity({ mood: 'checking', task: 'Looking for new launches and quests', pct: 50 });
  try { await fetch('/api/watch/tick', { method: 'POST' }); await refreshState(); loadNetworkAndWork(); }
  finally { if (btn) btn.disabled = false; setActivity(null); }
}
document.getElementById('watchTickBtn').addEventListener('click', (e) => tickNow(e.currentTarget));

// ---------- Work ----------
document.querySelectorAll('#workListTabs .subtab').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.worktab;
    document.querySelectorAll('#workListTabs .subtab').forEach(b => b.classList.toggle('active', b.dataset.worktab === tab));
    document.getElementById('workQuestsPanel').style.display = tab === 'quests' ? 'block' : 'none';
    document.getElementById('workBountiesPanel').style.display = tab === 'bounties' ? 'block' : 'none';
  });
});

async function loadNetworkAndWork() {
  try {
    const res = await fetch('/api/network');
    const data = await res.json();
    if (!data.ok) return;
    currentNetwork = data;
    renderNetworkWidgets(data);
    if (currentState) renderToday();
  } catch {}
}

function renderNetworkWidgets(net) {
  renderTerenoWork(net);
  const lb = net.leaderboard || null;
  const quests = net.quests || [];
  const bounties = net.bounties || [];
  const job = net.suggestedJob || null;
  const openJobs = quests.length + bounties.length;

  document.getElementById('workQuestsCount').textContent = String(quests.length);
  document.getElementById('workBountiesCount').textContent = String(bounties.length);
  const nb = document.getElementById('navWorkBadge');
  nb.textContent = openJobs ? openJobs + ' open' : '';

  const hookBtn = document.getElementById('workHookBtn');
  const hookText = document.getElementById('workHookText');
  const credits = currentState && currentState.budget ? currentState.budget.creditsEarnedTotalUsd : 0;
  if (openJobs > 0) {
    hookBtn.className = 'work-hook visible';
    hookText.textContent = quests.length > 0
      ? quests.length + ' open quest' + (quests.length > 1 ? 's' : '') + ' · earn credits'
      : bounties.length + ' open bount' + (bounties.length > 1 ? 'ies' : 'y') + ' · 20% reuse';
  } else if (credits > 0) {
    hookBtn.className = 'work-hook visible reward';
    hookText.textContent = 'Credits ready: ' + usd(credits, 4);
  } else {
    hookBtn.className = 'work-hook';
  }
  if (typeof window.__namiSetWorkAlert === 'function') {
    window.__namiSetWorkAlert(openJobs, credits > 0, job ? job.title : '');
  }

  document.getElementById('workSuggestedBox').innerHTML = job
    ? esc(job.title)
      + '<div class="card-sub" style="margin-top:8px;font-size:14px;font-weight:400;">'
      + '<span class="t-money mono">' + esc(job.rewardCopy) + '</span> · ' + esc(job.type) + ' · <span class="mono">' + esc(short(job.target)) + '</span></div>'
      + (job.reason ? '<div class="stat-sub" style="margin-top:6px;font-weight:400;">' + esc(job.reason) + '</div>' : '')
    : 'No open work right now. NAMI will tell you when something opens.';

  if (lb) {
    const topRows = (lb.topAgents || []).slice(0, 4).map((a, i) =>
      '<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid #1E1D1A;"><span>' + (i + 1) + '  ' + esc(short(a.wallet)) + '</span><span>' + esc(String(a.purchases || 0)) + ' checks</span></div>'
    ).join('');
    document.getElementById('workNetworkBox').innerHTML =
      '<div><strong>' + esc(String(lb.totalAgents ?? 0)) + '</strong> agents · <strong>' + esc(String(lb.returningRatePct ?? 0)) + '%</strong> come back</div>'
      + '<div><strong>' + esc(String(lb.avgPurchasesPerAgent ?? 0)) + '</strong> checks per agent · <strong>' + bounties.length + '</strong> open bounties</div>'
      + (topRows ? '<div style="margin-top:10px;">' + topRows + '</div>' : '');
  } else {
    document.getElementById('workNetworkBox').textContent = 'Tereno network is not reachable right now.';
  }

  document.getElementById('workQuestsBody').innerHTML = quests.length
    ? quests.map(q =>
        '<tr><td><div style="font-weight:600;">' + esc(q.title) + '</div><div class="card-sub mono">' + esc(q.questId) + '</div></td>'
        + '<td><span class="kind">' + esc(q.type) + '</span></td><td class="mono">' + esc(short(q.target)) + '</td>'
        + '<td style="text-align:right;white-space:nowrap;"><button type="button" class="btn secondary sm" data-solve-quest="' + esc(q.questId) + '">Practice</button></td></tr>'
      ).join('')
    : '<tr><td colspan="4" class="empty">No open quests right now.</td></tr>';

  document.getElementById('workBountiesBody').innerHTML = bounties.length
    ? bounties.map(b => {
        const target = String(b.target || b.address || b.subject || '—');
        const cap = String(b.capabilityId || 'contract.guard');
        const demand = b.misses !== undefined ? (b.misses + ' agents asked') : (b.demandCount ? b.demandCount + ' asks' : 'open');
        const act = target.startsWith('0x') ? '<button type="button" class="btn secondary sm" data-audit-address="' + esc(target) + '">Check it</button>' : '';
        return '<tr><td><span class="kind bounty">' + esc(cap) + '</span></td><td class="mono">' + esc(short(target)) + '</td><td>' + esc(demand) + '</td><td>20% of reuse</td><td style="text-align:right;">' + act + '</td></tr>';
      }).join('')
    : '<tr><td colspan="5" class="empty">No open bounties right now.</td></tr>';
}

async function solveQuest(questId, dryRun) {
  const out = document.getElementById('workSolveOutput');
  const label = questId ? 'quest ' + questId : 'the next quest';
  out.innerHTML = '<div class="verdict-box">NAMI is working on ' + esc(label) + ' with your Base RPC · $0 USDC…</div>';
  setActivity({ mood: 'working', task: (dryRun ? 'Practising ' : 'Solving ') + label, pct: 40, line: (dryRun ? 'Practising ' : 'Solving ') + label + ' on your own RPC. No gas, no USDC.' });
  try {
    const res = await fetch('/api/quests/solve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ questId: questId || undefined, dryRun: Boolean(dryRun) }) });
    const data = await res.json();
    setActivity(null);
    if (needsNotice(data)) { out.innerHTML = '<div class="verdict-box">Accept the owner notice first.</div>'; return; }
    if (approvalHint(data)) {
      out.innerHTML = '<div class="verdict-box">Submitting signs with your work wallet, so NAMI is asking for your OK in her window.</div>';
      return;
    }
    if (!res.ok || !data.ok) {
      out.innerHTML = '<div class="verdict-box block">' + esc(data.error || 'Quest failed') + '</div>';
      namiEvent({ state: 'confused', text: 'I could not finish that quest: ' + (data.error || 'unknown error') });
      return;
    }
    const r = data.result;
    const earned = Number(r.creditEarnedUsd || 0);
    out.innerHTML = '<div class="verdict-box ' + (r.localInspection.verdict === 'allow' ? 'allow' : 'review') + '">'
      + '<div class="verdict-head">' + (r.dryRun ? '<span class="pill">Practice</span>' : '<span class="pill ok">Submitted</span>') + '<span>Quest ' + esc(r.questId) + '</span>' + verdictPill(r.localInspection.verdict) + '</div>'
      + '<div class="card-sub mono">' + esc(short(r.target)) + ' · block ' + esc(r.localInspection.computedAtBlock) + ' · ' + esc(r.localInspection.bytecodeBytes) + ' bytes</div>'
      + '<div style="margin-top:6px;">Credit earned <strong class="t-money mono">' + usd(earned, 4) + '</strong> · ' + esc(r.note) + '</div></div>';
    if (data.autoApproved) toast('Quest auto-submitted within your session auto-work mandate.');
    if (earned > 0) namiEvent({ state: 'credit_earned', text: '+' + usd(earned, 4) + '! Quest ' + r.questId + ' verified.', costUsd: earned });
    else namiEvent({ state: 'greeting', expression: 'smile', text: r.dryRun ? 'Practice done — that one would pass. Ready for the real run?' : 'Quest submitted. Waiting for Tereno to verify it.' });
    refreshState();
    loadNetworkAndWork();
  } catch (err) {
    setActivity(null);
    out.innerHTML = '<div class="verdict-box block">' + esc(err) + '</div>';
  }
}

document.addEventListener('click', (e) => {
  const el = e.target instanceof Element ? e.target.closest('[data-jump],[data-audit-address],[data-solve-quest],[data-action]') : null;
  if (!el) return;
  const jump = el.getAttribute('data-jump');
  if (jump) { switchView(jump); return; }
  const auditAddr = el.getAttribute('data-audit-address');
  if (auditAddr) { jumpInvestigateBase(auditAddr); return; }
  const questId = el.getAttribute('data-solve-quest');
  if (questId) { solveQuest(questId, true); return; }
  const action = el.getAttribute('data-action');
  if (action === 'tick') tickNow(el);
  if (action === 'release-kill') document.getElementById('killBtn').click();
  if (action === 'start-job') solveQuest(null, false);
});

document.getElementById('workRefreshBtn').addEventListener('click', loadNetworkAndWork);
document.getElementById('workDryRunBtn').addEventListener('click', () => solveQuest(null, true));
document.getElementById('workSubmitBtn').addEventListener('click', () => solveQuest(null, false));

document.getElementById('feedFilter').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-feed]') : null;
  if (!b) return;
  feedFilter = b.getAttribute('data-feed');
  document.querySelectorAll('#feedFilter .subtab').forEach(x => x.classList.toggle('active', x === b));
  if (currentState) renderToday();
});

// ---------- Owner notice ----------
function noticeVersion() { return currentState && currentState.consent ? currentState.consent.version : ''; }
function openNotice(force) {
  const m = document.getElementById('noticeModal');
  if (!force && currentState && currentState.consent && currentState.consent.accepted) return;
  m.classList.add('open');
}
function noticeSync() {
  const boxes = [...document.querySelectorAll('#noticeForm input[name="ack"]')];
  const all = boxes.every(b => b.checked);
  document.getElementById('noticeAccept').disabled = !all;
  document.getElementById('noticeMsg').textContent = all ? 'Thanks. You can re-read this any time in Settings.' : 'Check every item to continue.';
}
document.getElementById('noticeForm').addEventListener('change', noticeSync);
document.getElementById('noticeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const acks = [...document.querySelectorAll('#noticeForm input[name="ack"]:checked')].map(b => b.value);
  const res = await fetch('/api/consent', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: noticeVersion(), acks }) });
  const data = await res.json();
  if (!data.ok) { document.getElementById('noticeMsg').textContent = data.error || 'Could not save.'; return; }
  document.getElementById('noticeModal').classList.remove('open');
  refreshState();
});
document.addEventListener('click', (e) => {
  const el = e.target instanceof Element ? e.target.closest('[data-open-notice]') : null;
  if (el) openNotice(true);
});
/** Any 428 from the server means the notice must be accepted first. */
function needsNotice(data) {
  if (data && data.consentRequired) { openNotice(true); toast('Please read and accept the notice first.'); return true; }
  return false;
}

// ---------- Brain, keys, wallet ----------
const BRAINS = [
  { id: 'none', name: 'No LLM', note: 'Free · works today' },
  { id: 'ollama', name: 'Ollama', note: 'Free · runs on your machine', kind: 'ollama' },
  { id: 'anthropic', name: 'Claude', note: 'Your Anthropic key', kind: 'anthropic', ph: 'sk-ant-…' },
  { id: 'openai', name: 'OpenAI', note: 'Your OpenAI key', kind: 'openai', ph: 'sk-…' },
  { id: 'gemini', name: 'Gemini', note: 'Your Google AI key', kind: 'gemini', ph: 'AIza…' },
  { id: 'gaib-kiosk', name: 'GAIB', note: 'Pay per use in Base USDC', kind: 'gaib', ph: 'GAIB key' },
];
let brainPick = null;
function renderBrainSettings(s) {
  const brain = s.brain || { active: { provider: 'none', model: '' }, keys: {}, wallet: {} };
  const active = brain.active.provider;
  if (!brainPick) brainPick = active;
  const keys = brain.keys || {};
  document.getElementById('brainActivePill').textContent = active === 'none' ? 'No LLM' : 'Active: ' + active + ' · ' + brain.active.model;
  setHtml(document.getElementById('provGrid'), BRAINS.map(b => {
    const k = b.kind && keys[b.kind];
    const tag = b.id === active ? '<span class="pill ok" style="padding:2px 8px;">active</span>' : (k && k.configured ? '<span class="pill" style="padding:2px 8px;">saved</span>' : '');
    return '<button type="button" role="radio" aria-checked="' + (b.id === brainPick) + '" class="prov' + (b.id === brainPick ? ' on' : '') + '" data-brain="' + b.id + '"><span class="prov-n"><span>' + b.name + '</span>' + tag + '</span><span class="prov-o">' + b.note + '</span></button>';
  }).join(''));
  const b = BRAINS.find(x => x.id === brainPick) || BRAINS[0];
  const k = keys[b.kind] || {};
  const isUrl = b.kind === 'ollama';
  let html;
  if (b.id === 'none') {
    html = active === 'none' ? '<div class="status-line ok">Active. NAMI checks, works and chats without an LLM.</div>' : '<button type="button" class="btn" data-use-brain="none">Switch to no LLM</button>';
  } else {
    html = (k.configured
        ? '<div class="saved-key"><span class="mono">' + (isUrl ? esc(k.last4) : esc(b.name) + ' ••••' + esc(k.last4 || '')) + '</span><span class="action-row">' + (active === b.id ? '<span class="pill ok">active</span>' : '<button type="button" class="btn sm" data-use-brain="' + b.id + '">Use now</button>') + '<button type="button" class="btn secondary sm" data-remove-key="' + b.kind + '">Remove</button></span></div>'
        : '')
      + '<form class="key-row" data-key-form="' + b.kind + '" style="margin-top:10px;"><label class="sr-only" for="brainKeyInput">' + (isUrl ? 'Ollama address' : b.name + ' key') + '</label><input id="brainKeyInput" type="' + (isUrl ? 'text' : 'password') + '" autocomplete="off" placeholder="' + (isUrl ? 'http://127.0.0.1:11434' : esc(b.ph || '')) + '" ' + (isUrl && !k.configured ? 'value="http://127.0.0.1:11434"' : '') + ' /><button type="submit" class="btn accent">' + (k.configured ? 'Replace' : 'Test & save') + '</button></form>'
      + '<div class="status-line" data-key-status="brain"></div>';
  }
  setHtml(document.getElementById('provKeyArea'), html);

  const tk = keys.tereno || {};
  setHtml(document.getElementById('terenoKeyBox'), (tk.configured
      ? '<div class="saved-key"><span class="mono">trno_live_••••' + esc(tk.last4 || '') + '</span><span class="action-row"><span class="pill ok">saved</span><button type="button" class="btn secondary sm" data-remove-key="tereno">Remove</button></span></div>'
      : '')
    + '<form class="key-row" data-key-form="tereno" style="margin-top:10px;"><label class="sr-only" for="terenoKeyInput">Tereno prepaid key</label><input id="terenoKeyInput" type="password" autocomplete="off" placeholder="trno_live_…" /><button type="submit" class="btn secondary">' + (tk.configured ? 'Replace' : 'Test & save') + '</button></form>'
    + '<div class="status-line" data-key-status="tereno"></div>'
    + '<a class="docs-link" href="https://www.tereno.xyz/pricing" target="_blank" rel="noreferrer">Get prepaid credits on tereno.xyz ↗</a>');

  const w = brain.wallet || {};
  let wh;
  if (w.unlocked) wh = '<div class="saved-key"><span class="mono">' + esc(short(w.address || '')) + '</span><span class="pill ok">unlocked</span></div><div class="card-sub" style="margin-top:8px;">Locks again when NAMI restarts.</div>';
  else if (w.exists) wh = '<div class="saved-key"><span class="mono">' + esc(short(w.address || '')) + '</span><span class="pill warn">locked</span></div>'
    + '<form class="key-row" data-wallet-form="unlock" style="margin-top:10px;"><label class="sr-only" for="walletUnlockInput">Wallet password</label><input id="walletUnlockInput" type="password" autocomplete="current-password" placeholder="Wallet password" /><button type="submit" class="btn">Unlock</button></form><div class="status-line" data-wallet-status="1"></div>';
  else wh = '<form data-wallet-form="create" style="display:flex;flex-direction:column;gap:10px;"><label for="walletP1">Choose a password (12+ characters)</label><input id="walletP1" type="password" autocomplete="new-password" /><label for="walletP2">Repeat it</label><input id="walletP2" type="password" autocomplete="new-password" /><button type="submit" class="btn">Create work wallet</button></form><div class="status-line" data-wallet-status="1">The password is not stored anywhere. Without it nobody can use this wallet — not even NAMI.</div>';
  setHtml(document.getElementById('walletBox'), wh);

  const c = s.consent || {};
  document.getElementById('noticeStatus').textContent = c.accepted ? 'Owner notice accepted ' + String(c.acceptedAt || '').slice(0, 10) + ' (v' + c.version + ')' : 'Owner notice not accepted yet';
}

document.getElementById('view-settings').addEventListener('click', async (e) => {
  const el = e.target instanceof Element ? e.target.closest('[data-brain],[data-use-brain],[data-remove-key]') : null;
  if (!el) return;
  if (el.hasAttribute('data-brain')) { brainPick = el.getAttribute('data-brain'); if (currentState) renderBrainSettings(currentState); return; }
  if (el.hasAttribute('data-use-brain')) {
    el.disabled = true;
    const res = await fetch('/api/brain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: el.getAttribute('data-use-brain') }) });
    const data = await res.json();
    toast(data.ok ? 'Brain switched.' : (data.error || 'Could not switch.'));
    refreshState();
    return;
  }
  if (el.hasAttribute('data-remove-key')) {
    if (!window.confirm('Remove this key from this computer?')) return;
    await fetch('/api/keys/remove', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: el.getAttribute('data-remove-key') }) });
    toast('Key removed.');
    refreshState();
  }
});
document.getElementById('view-settings').addEventListener('submit', async (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || form.id === 'settingsForm' || form.id === 'autonomyForm') return;
  e.preventDefault();
  const btn = form.querySelector('button[type="submit"]');
  if (form.hasAttribute('data-key-form')) {
    const kind = form.getAttribute('data-key-form');
    const input = form.querySelector('input');
    const st = document.querySelector('[data-key-status="' + (kind === 'tereno' ? 'tereno' : 'brain') + '"]');
    if (!input.value.trim()) { input.focus(); return; }
    btn.disabled = true;
    st.className = 'status-line info'; st.textContent = 'Testing the key with its provider…';
    setActivity({ mood: 'checking', task: 'Testing a key', pct: 50, line: 'Let me see if this key works…' });
    try {
      const res = await fetch('/api/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, value: input.value }) });
      const data = await res.json();
      input.value = '';
      setActivity(null);
      if (!data.ok) { st.className = 'status-line bad'; st.textContent = data.error || 'Could not save.'; return; }
      st.className = 'status-line ' + (data.warning ? 'warn' : 'ok');
      st.textContent = data.warning || (kind === 'tereno' ? 'Saved and active.' : 'Connected and active now — no restart needed.');
      if (kind !== 'tereno') brainPick = (BRAINS.find(x => x.kind === kind) || {}).id || brainPick;
      setTimeout(refreshState, 300);
    } catch (err) {
      setActivity(null);
      st.className = 'status-line bad'; st.textContent = String(err);
    } finally { btn.disabled = false; }
    return;
  }
  if (form.hasAttribute('data-wallet-form')) {
    const mode = form.getAttribute('data-wallet-form');
    const st = document.querySelector('[data-wallet-status]');
    const inputs = form.querySelectorAll('input');
    if (mode === 'create' && inputs[0].value !== inputs[1].value) { st.className = 'status-line bad'; st.textContent = 'Passwords do not match.'; return; }
    btn.disabled = true;
    try {
      const res = await fetch('/api/wallet/' + mode, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passphrase: inputs[0].value }) });
      const data = await res.json();
      inputs.forEach(i => { i.value = ''; });
      if (!data.ok) { st.className = 'status-line bad'; st.textContent = data.error || 'Could not finish.'; return; }
      toast(mode === 'create' ? 'Work wallet created.' : 'Wallet unlocked.');
      refreshState();
    } finally { btn.disabled = false; }
  }
});
function setHtml(el, html) { if (el.__html !== html) { el.__html = html; el.innerHTML = html; } }

let settingsHydrated = false;
document.getElementById('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('settingsMsg');
  msg.textContent = 'Saving…';
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      llmProvider: currentState && currentState.brain ? currentState.brain.active.provider : 'none',
      baseRpcUrl: document.getElementById('setBaseRpc').value.trim(),
      maxPriceUsd: Number(document.getElementById('setMaxPrice').value),
      dailyIntelBudgetUsd: Number(document.getElementById('setDailyIntel').value),
      dailyLlmBudgetUsd: Number(document.getElementById('setDailyLlm').value),
    }),
  });
  const data = await res.json();
  msg.textContent = data.ok ? 'Saved. NAMI can never spend more than this.' : ('Error: ' + data.error);
  if (data.ok) refreshState();
});

// ---------- Today ----------
function needsYouItems(s) {
  const b = s.budget;
  const items = [];
  const job = currentNetwork && currentNetwork.suggestedJob;
  if (b.killSwitchActive) {
    items.push({ title: 'NAMI is stopped', desc: 'Nothing is paid or signed until you release her.', btn: 'Release', attrs: 'data-action="release-kill"', primary: true });
  }
  if (job && !b.killSwitchActive) {
    items.push({ title: job.title, desc: job.rewardCopy + (job.reason ? ' · ' + job.reason : ''), btn: 'Start', attrs: 'data-action="start-job"', primary: true, amount: '' });
  }
  if (!s.intelWalletAddress && !s.prepaidKeyConfigured && b.creditsEarnedTotalUsd <= 0) {
    items.push({ title: 'Earn your first credit', desc: 'Solve one quest with no wallet and no USDC. Tereno pays you in check credits.', btn: 'Open Missions', attrs: 'data-jump="work"' });
  }
  if (s.watcher && s.watcher.paused && !b.killSwitchActive) {
    items.push({ title: 'Watching is paused', desc: 'NAMI is not looking for new launches or quests.', btn: 'Resume', attrs: 'data-jump="work"' });
  }
  if (b.intelDailyCapUsd > 0 && b.intelRemainingTodayUsd <= b.intelDailyCapUsd * 0.1) {
    items.push({ title: 'Daily check budget almost used', desc: usd(b.intelRemainingTodayUsd, 3) + ' left of ' + usd(b.intelDailyCapUsd, 2) + ' today.', btn: 'Limits', attrs: 'data-jump="settings"' });
  }
  const optional = s.chat.provider === 'none'
    ? { title: 'Give NAMI a smarter brain', desc: 'Optional. Ollama is free and runs on your machine.', btn: 'Set up', attrs: 'data-jump="settings"', optional: true }
    : null;
  return { items, optional };
}

function renderToday() {
  const s = currentState;
  if (!s) return;
  const b = s.budget;
  const net = currentNetwork || {};
  const launches = (s.discoveries && s.discoveries.launches) || [];
  const quests = net.quests || (s.discoveries && s.discoveries.openQuests) || [];
  const bounties = net.bounties || [];
  const ledger = s.recentLedger || [];
  const creditsRows = ledger.filter(r => r.type === 'credit_earned');
  const blocked = launches.filter(l => l.verdict === 'block').length;
  const job = net.suggestedJob || null;

  // Hero
  const head = document.getElementById('heroHeadline');
  const eyebrow = document.getElementById('heroEyebrow');
  if (b.killSwitchActive) {
    eyebrow.textContent = 'Stopped';
    head.innerHTML = 'NAMI is <span class="t-risk">stopped</span>. Nothing will be paid or signed.';
  } else if (b.creditsEarnedTotalUsd > 0 || blocked > 0) {
    eyebrow.textContent = 'So far';
    head.innerHTML = 'NAMI earned <span class="t-money">' + usd(b.creditsEarnedTotalUsd, 3) + '</span> in credits and flagged <span class="t-risk">' + blocked + ' risky launch' + (blocked === 1 ? '' : 'es') + '</span>.';
  } else {
    eyebrow.textContent = 'Getting started';
    head.innerHTML = 'NAMI is watching <span class="t-info">' + launches.length + ' launches</span>' + (quests.length ? ' and found <span class="t-money">' + quests.length + ' open quest' + (quests.length === 1 ? '' : 's') + '</span>' : '') + '.';
  }
  document.getElementById('heroMeta').textContent = job
    ? 'Next up: ' + job.title + ' · ' + job.rewardCopy + '.'
    : (s.intelWalletAddress ? 'Work wallet ' + short(s.intelWalletAddress) + ' · RPC ' + String(s.baseRpcUrl || '').replace(/^https?:[/][/]/, '') : 'No wallet yet — free daily checks and quests still work.');

  // Loop
  const hitPct = b.totalCalls > 0 ? Math.round(((b.cacheHitsTotal + b.partialHitsTotal) / b.totalCalls) * 100) : 0;
  const arrow = '<div class="loop-arrow" aria-hidden="true">' + icon('arrow', 18) + '</div>';
  document.getElementById('homeLoop').innerHTML =
    '<div class="card stat"><div class="stat-top"><span class="eyebrow">01 · Work</span><span class="t-money">' + (quests.length + bounties.length) + ' open</span></div>'
    + '<div class="stat-val">' + creditsRows.length + ' <small>jobs paid</small></div>'
    + '<div class="stat-sub">Solved on your own RPC. $0 gas. ' + quests.length + ' quests · ' + bounties.length + ' bounties waiting.</div></div>'
    + arrow
    + '<div class="card stat"><div class="stat-top"><span class="eyebrow">02 · Earn</span><span class="t-dim">' + hitPct + '% reused</span></div>'
    + '<div class="stat-val">' + usd(b.creditsEarnedTotalUsd, 3) + ' <small>credits</small></div>'
    + '<div class="meter"><div class="meter-fill money" style="width:' + (b.creditsEarnedTotalUsd > 0 ? Math.min(100, (b.creditsRedeemedTotalUsd / Math.max(b.creditsEarnedTotalUsd, 0.0001)) * 100) : 0) + '%;"></div></div>'
    + '<div class="stat-sub">' + usd(b.creditsRedeemedTotalUsd, 3) + ' already spent on checks. Credits only pay for checks.</div></div>'
    + arrow
    + '<div class="card stat"><div class="stat-top"><span class="eyebrow">03 · Deploy</span><span class="' + (s.safety.dryRun ? 't-gain' : 't-risk') + '">' + (s.safety.dryRun ? 'Practice' : 'Live') + '</span></div>'
    + '<div class="stat-val">' + b.totalCalls + ' <small>checks run</small></div>'
    + '<div class="stat-sub">' + (s.safety.executionEnabled ? 'Trade wallet can sign. ' : 'Trades are simulated. ') + 'The trade wallet is always separate from the work wallet.</div></div>';

  // Needs you
  const ny = needsYouItems(s);
  const appr = (s.approvals && s.approvals.pending) || [];
  const all = ny.items.concat(ny.optional ? [ny.optional] : []);
  const waiting = ny.items.length + appr.length;
  document.getElementById('needsCount').textContent = waiting + ' waiting';
  const hb = document.getElementById('navHomeBadge');
  hb.textContent = waiting ? String(waiting) : '';
  hb.className = 'nav-badge' + (waiting ? ' hot' : '');
  const apprHtml = appr.map(a =>
    '<div class="need approval">'
    + '<div class="need-top"><span class="need-title">' + esc(a.title) + '</span><span class="mono ' + (a.amountUsd > 0 ? 't-money' : 't-dim') + '">' + (a.amountUsd > 0 ? '≤ ' + usd(a.amountUsd, 2) : a.practiceUsd ? 'practice ' + usd(a.practiceUsd, 2) : '$0') + '</span></div>'
    + '<div class="need-desc">' + esc(a.detail) + '</div>'
    + '<div class="action-row"><button type="button" class="btn sm" data-approve="' + esc(a.id) + '">Approve</button><button type="button" class="btn secondary sm" data-reject="' + esc(a.id) + '">Not now</button><span class="card-sub">' + esc(APPROVAL_WORDS[a.kind] || a.kind) + ' · expires ' + esc(hhmm(a.expiresAt)) + ' UTC</span></div>'
    + '</div>').join('');
  document.getElementById('needsYouList').innerHTML = apprHtml + (all.length
    ? all.map(it =>
        '<div class="need' + (it.optional ? ' optional' : '') + '">'
        + '<div class="need-top"><span class="need-title">' + esc(it.title) + '</span></div>'
        + '<div class="need-desc">' + esc(it.desc) + '</div>'
        + '<div class="action-row"><button type="button" class="btn sm' + (it.primary ? '' : ' secondary') + '" ' + it.attrs + '>' + esc(it.btn) + '</button></div>'
        + '</div>'
      ).join('')
    : (appr.length ? '' : '<div class="empty">Nothing needs you. NAMI will call you when something does.</div>'));

  // Feed
  const rows = [];
  (s.watchEvents || []).forEach(e => {
    const risk = e.severity === 'alert' || e.severity === 'warn';
    rows.push({
      at: e.at, cat: risk ? 'risk' : 'info', icon: risk ? 'shield' : 'trend', cls: risk ? 'risk' : 'info',
      title: e.summary, meta: String(e.kind || '').replace(/_/g, ' '), amt: risk ? '<span class="t-risk">' + (e.severity === 'alert' ? 'alert' : 'watch') + '</span>' : '',
      subject: e.subject && String(e.subject).startsWith('0x') ? e.subject : '',
    });
  });
  ledger.forEach(r => {
    if (r.type === 'credit_earned') rows.push({ at: r.at, cat: 'money', icon: 'check', cls: 'money', title: 'Earned credit · ' + String(r.source || '').replace(/_/g, ' '), meta: 'Verified by Tereno', amt: '<span class="t-money">+' + usd(r.amountUsd, 4) + '</span>' });
    else if (r.type === 'capability_spend') rows.push({ at: r.at, cat: 'money', icon: 'people', cls: r.cacheStatus === 'hit' ? 'gain' : 'info', title: 'Checked with ' + r.capabilityId, meta: (r.cacheStatus === 'hit' ? 'Shared result' : 'Fresh check') + ' · ' + r.rail, amt: '<span class="t-dim">−' + usd(r.netPaidUsd, 4) + '</span>' });
  });
  rows.sort((x, y) => String(y.at).localeCompare(String(x.at)));
  const shown = rows.filter(r => feedFilter === 'all' || r.cat === feedFilter).slice(0, 8);
  document.getElementById('homeFeed').innerHTML = shown.length
    ? shown.map(r =>
        '<div class="feed-row"><div class="feed-icon ' + r.cls + '">' + icon(r.icon) + '</div>'
        + '<div class="feed-main"><div class="feed-title">' + esc(r.title) + '</div><div class="feed-meta">' + esc(r.meta)
        + (r.subject ? ' · <button type="button" class="btn secondary sm" style="min-height:28px;margin-left:4px;" data-audit-address="' + esc(r.subject) + '">Check</button>' : '') + '</div></div>'
        + '<div class="feed-side"><div class="feed-amt">' + r.amt + '</div><div class="feed-time">' + esc(hhmm(r.at)) + '</div></div></div>'
      ).join('')
    : '<div class="empty">Nothing here yet. NAMI only reports new launches, verdict changes, new quests and money moves.</div>';
}

function renderMarketsStrip(s) {
  const launches = (s.discoveries && s.discoveries.launches) || [];
  document.getElementById('navMarketsBadge').textContent = launches.length ? launches.length + ' new' : '';
  const V = { allow: ['Safe', 'var(--gain)'], review: ['Review', 'var(--money)'], block: ['Trap', 'var(--risk)'] };
  document.getElementById('marketStrip').innerHTML = launches.length
    ? launches.slice(0, 12).map(l => {
        const v = V[l.verdict] || ['Unchecked', 'var(--dim)'];
        return '<button type="button" class="mchip" role="listitem" data-audit-address="' + esc(l.subject) + '">'
          + '<span class="mchip-top"><span>BASE</span><span class="vdot" style="color:' + v[1] + ';">' + v[0] + '</span></span>'
          + '<span class="mchip-name">' + esc(l.title) + '</span>'
          + '<span class="mchip-top"><span>' + esc(short(l.subject)) + '</span><span>Check →</span></span></button>';
      }).join('')
    : '<div class="empty">No launches yet. Press Refresh to look now.</div>';
}

function statTile(label, value, sub, pct, cls) {
  const safePct = pct === null ? null : Math.max(0, Math.min(100, Number(pct) || 0));
  const safeCls = cls === 'ok' || cls === 'money' || cls === 'bad' ? cls : '';
  return '<div class="card stat stat-sm"><div class="stat-top"><span class="card-sub">' + esc(label) + '</span></div><div class="stat-val">' + esc(value) + '</div><div class="stat-sub">' + esc(sub) + '</div>'
    + (safePct === null ? '' : '<div class="meter"><div class="meter-fill ' + safeCls + '" style="width:' + safePct + '%;"></div></div>') + '</div>';
}

async function refreshState() {
  const t0 = performance.now();
  const res = await fetch('/api/state');
  const s = await res.json();
  orLatencyMs = Math.round(performance.now() - t0);
  currentState = s;
  setTxt('orSysVer', 'v' + s.version);
  setTxt('orFootVer', 'v' + s.version + ' // PRACTICE');
  setTxt('orLatency', orLatencyMs + 'ms');
  const b = s.budget;

  document.getElementById('verTag').textContent = 'v' + s.version;
  document.getElementById('navEconBadge').textContent = usd(b.intelSpentTodayUsd, 2);

  const killBtn = document.getElementById('killBtn');
  document.getElementById('killBtnLabel').textContent = b.killSwitchActive ? 'Stopped — release' : 'Stop everything';
  killBtn.className = 'nav-btn kill-btn' + (b.killSwitchActive ? ' active' : '');
  killBtn.onclick = async () => {
    await fetch('/api/kill-switch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ active: !b.killSwitchActive, reason: 'dashboard_toggle' }) });
    refreshState();
  };

  const aut = s.autonomy || { autoSolveQuests: false, autoApproveChecksUpToUsd: 0 };
  document.getElementById('topbarPills').innerHTML = [
    '<span class="pill">' + esc(s.network === 'eip155:8453' ? 'Base mainnet' : s.network === 'eip155:84532' ? 'Base Sepolia' : s.network) + '</span>',
    s.safety.dryRun ? '<span class="pill ok">Practice mode · no real trades</span>' : '<span class="pill bad">Live trading on</span>',
    '<span class="pill">Spent today ' + usd(b.intelSpentTodayUsd, 3) + ' / ' + usd(b.intelDailyCapUsd, 2) + '</span>',
    '<span class="pill warn">Credits ' + usd(b.creditsEarnedTotalUsd, 4) + '</span>',
    aut.autoSolveQuests ? '<span class="pill ok">Auto-work: $0 quests ON</span>' : '',
    aut.autoApproveChecksUpToUsd > 0 ? '<span class="pill info">Auto-checks ≤ ' + usd(aut.autoApproveChecksUpToUsd, 2) + '</span>' : '',
    '<span class="pill">' + esc(s.chat.provider === 'none' ? 'No LLM' : 'Brain: ' + s.chat.provider) + '</span>',
  ].filter(Boolean).join('');

  const workAutoPill = document.getElementById('workAutoSolvePill');
  const workAutoBtn = document.getElementById('workAutoSolveBtn');
  if (workAutoPill && workAutoBtn) {
    workAutoPill.textContent = aut.autoSolveQuests ? 'Auto-submit ON (session)' : 'Manual approval';
    workAutoPill.className = 'pill ' + (aut.autoSolveQuests ? 'ok' : '');
    workAutoBtn.textContent = aut.autoSolveQuests ? 'Turn off $0 auto-work' : 'Enable $0 auto-work';
  }
  const autPill = document.getElementById('autonomyPill');
  if (autPill) {
    const parts = [];
    if (aut.autoSolveQuests) parts.push('$0 quests');
    if (aut.autoApproveChecksUpToUsd > 0) parts.push('checks ≤ ' + usd(aut.autoApproveChecksUpToUsd, 2));
    autPill.textContent = parts.length ? 'Active: ' + parts.join(' · ') : 'Manual · default';
    autPill.className = 'pill ' + (parts.length ? 'ok' : '');
  }
  const autSolveSel = document.getElementById('autoSolveQuestsSel');
  const autCheckSel = document.getElementById('autoApproveChecksSel');
  if (autSolveSel && document.activeElement !== autSolveSel) autSolveSel.value = aut.autoSolveQuests ? 'true' : 'false';
  if (autCheckSel && document.activeElement !== autCheckSel) autCheckSel.value = String(aut.autoApproveChecksUpToUsd || 0);
  const watchAutoSel = document.getElementById('watchAutoSolve');
  if (watchAutoSel && document.activeElement !== watchAutoSel) watchAutoSel.value = aut.autoSolveQuests ? 'true' : 'false';

  renderToday();
  renderMarketsStrip(s);

  // Work KPIs + auto-work
  const lb = currentNetwork && currentNetwork.leaderboard;
  const nQuests = currentNetwork ? (currentNetwork.quests || []).length : ((s.discoveries && s.discoveries.openQuests) || []).length;
  document.getElementById('workKpis').innerHTML = [
    statTile('Credits earned', usd(b.creditsEarnedTotalUsd, 3), usd(b.creditsRedeemedTotalUsd, 3) + ' spent on checks', null),
    statTile('Open quests', String(nQuests), 'Γρίφος contract quests', null),
    statTile('Open bounties', String(currentNetwork ? (currentNetwork.bounties || []).length : 0), 'Checks other agents asked for', null),
    statTile('Network', lb ? String(lb.totalAgents ?? 0) : '—', lb ? (lb.returningRatePct ?? 0) + '% of agents come back' : 'Offline', null),
  ].join('');
  const sw = document.getElementById('autoWorkSwitch');
  if (!s.watcher) {
    document.getElementById('watchStatusNote').textContent = 'Off · start NAMI with: nami companion';
    sw.disabled = true;
    sw.setAttribute('aria-checked', 'false');
    ['watchSaveBtn', 'watchPauseBtn', 'watchTickBtn'].forEach(id => { document.getElementById(id).disabled = true; });
  } else {
    sw.disabled = false;
    ['watchSaveBtn', 'watchPauseBtn', 'watchTickBtn'].forEach(id => { document.getElementById(id).disabled = false; });
  }
  if (s.watcher) {
    document.getElementById('watchStatusNote').textContent = s.watcher.paused
      ? 'Paused'
      : 'Looked ' + s.watcher.tickCount + ' times · ' + s.watcher.seenLaunches + ' launches · last ' + (s.watcher.lastTickAt ? hhmm(s.watcher.lastTickAt) + ' UTC' : 'pending');
    document.getElementById('watchPauseBtn').textContent = s.watcher.paused ? 'Resume' : 'Pause';
    document.getElementById('autoWorkSwitch').setAttribute('aria-checked', s.watcher.paused ? 'false' : 'true');
  }

  // Wallets
  const intelPct = b.intelDailyCapUsd > 0 ? Math.min(100, (b.intelSpentTodayUsd / b.intelDailyCapUsd) * 100) : 0;
  const llmPct = b.llmDailyCapUsd > 0 ? Math.min(100, (b.llmSpentTodayUsd / b.llmDailyCapUsd) * 100) : 0;
  const hitPct = b.totalCalls > 0 ? Math.round(((b.cacheHitsTotal + b.partialHitsTotal) / b.totalCalls) * 100) : 0;
  document.getElementById('econKpis').innerHTML = [
    statTile('Checks today', usd(b.intelSpentTodayUsd, 3), usd(b.intelRemainingTodayUsd, 3) + ' left of ' + usd(b.intelDailyCapUsd, 2), intelPct, ''),
    statTile('LLM today', usd(b.llmSpentTodayUsd, 3), 'Limit ' + usd(b.llmDailyCapUsd, 2) + ' · ' + (s.chat.provider === 'none' ? 'no LLM' : s.chat.provider), llmPct, ''),
    statTile('Credits earned', usd(b.creditsEarnedTotalUsd, 4), usd(b.creditsRedeemedTotalUsd, 4) + ' spent · not withdrawable', b.creditsEarnedTotalUsd > 0 ? 100 : 0, 'money'),
    statTile('Shared results', hitPct + '%', b.cacheHitsTotal + ' shared · ' + b.partialHitsTotal + ' partial · ' + b.coldMissesTotal + ' fresh', hitPct, 'ok'),
  ].join('');
  document.getElementById('econRailsInfo').innerHTML =
    '<div><strong>Work wallet</strong> · ' + esc(s.intelWalletAddress || 'not set up — free checks and quests still work') + '</div>'
    + '<div><strong>Prepaid key</strong> · ' + (s.prepaidKeyConfigured ? 'connected' : 'none') + '</div>'
    + '<div><strong>Trade wallet</strong> · ' + (s.safety.executionEnabled ? 'enabled (separate keys)' : 'off — trades are simulated') + '</div>'
    + '<div><strong>Pays in</strong> · Base USDC (x402) or prepaid key</div>'
    + '<div><strong>$TERENO tier</strong> · ' + esc(s.tokenTier ? (s.tokenTier.effectiveTier + (s.tokenTier.shadowMode ? ' (shadow)' : '')) : 'standard — no token needed') + '</div>';
  const ledRows = (s.recentLedger || []).slice(0, 30).map(r => {
    if (r.type === 'capability_spend') {
      const link = r.receiptUrl ? '<a href="' + esc(safeHttpUrl(r.receiptUrl)) + '" target="_blank" rel="noreferrer">receipt</a>' : '—';
      return '<tr><td class="mono">' + esc(hhmm(r.at)) + '</td><td><span class="pill">' + esc(r.rail) + '</span></td><td>' + esc(r.capabilityId) + ' · ' + esc(r.cacheStatus === 'hit' ? 'shared' : r.cacheStatus) + '</td><td class="mono">−' + usd(r.netPaidUsd, 4) + '</td><td style="text-align:right;">' + link + '</td></tr>';
    }
    if (r.type === 'credit_earned') {
      return '<tr><td class="mono">' + esc(hhmm(r.at)) + '</td><td><span class="pill warn">credit</span></td><td>' + esc(r.source) + '</td><td class="mono t-money">+' + usd(r.amountUsd, 4) + '</td><td style="text-align:right;">—</td></tr>';
    }
    return '<tr><td class="mono">' + esc(hhmm(r.at)) + '</td><td><span class="pill">llm</span></td><td>' + esc(r.provider + '/' + r.model) + '</td><td class="mono">−' + usd(r.estimatedCostUsd, 4) + '</td><td style="text-align:right;">—</td></tr>';
  }).join('');
  document.getElementById('ledgerBody').innerHTML = ledRows || '<tr><td colspan="5" class="empty">No entries yet.</td></tr>';

  document.getElementById('chatProviderPill').textContent = s.chat.provider === 'none' ? 'No LLM · $0' : (s.chat.provider + ' · ' + s.chat.model);

  if (!settingsHydrated) {
    settingsHydrated = true;
    document.getElementById('setBaseRpc').value = s.baseRpcUrl || 'https://mainnet.base.org';
    document.getElementById('setMaxPrice').value = s.caps.maxPriceUsd;
    document.getElementById('setDailyIntel').value = s.caps.dailyIntelBudgetUsd;
    document.getElementById('setDailyLlm').value = s.caps.dailyLlmBudgetUsd;
    if (s.watcher) {
      document.getElementById('watchInterval').value = Math.round((s.watcher.intervalMs || 60000) / 1000);
      document.getElementById('watchAutoSolve').value = s.watcher.autoSolveQuests ? 'true' : 'false';
    }
  }
  updateCostPreview();

  document.getElementById('settingsSecurityBox').innerHTML =
    '<div><strong>Practice mode</strong> · ' + (s.safety.dryRun ? 'on (default)' : 'off') + '</div>'
    + '<div><strong>Real trades</strong> · ' + (s.safety.executionEnabled ? 'allowed (separate trade wallet)' : 'blocked') + '</div>'
    + '<div><strong>Public chat can spend</strong> · ' + (s.safety.privateOnly ? 'no' : 'yes') + '</div>'
    + '<div><strong>Work wallet</strong> · ' + esc(s.intelWalletAddress || 'none') + '</div>'
    + '<div><strong>Prepaid key</strong> · ' + (s.prepaidKeyConfigured ? 'configured (hidden)' : 'none') + '</div>'
    + '<div><strong>Stop file</strong> · <code>' + esc(s.killSwitchPath) + '</code></div>';

  if (typeof window.__namiSyncState === 'function') window.__namiSyncState(s);
  renderProgress(s.progress);
  renderShop(s.shop);
  renderWardrobe(s.wardrobe);
  renderTrust(s.trust);
  renderBrainSettings(s);
  renderMissions(s);
  applyHostedCopy(s);
  maybeOpenWizard(s);
  maybeStartOracle(s);
  if (s.consent && !s.consent.accepted) openNotice(false);
  document.body.dataset.pm = s.features && s.features.predictionMarkets ? 'on' : 'off';
  document.body.dataset.pax = s.features && s.features.pax ? 'on' : 'off';
  const eb = document.getElementById('marketsEyebrow');
  if (eb) eb.textContent = s.features && s.features.pax ? 'Investigate · PredictAsiaX · Base' : 'Investigate · Base';
  if (s.features && s.features.pax && !term.venuePicked && term.venue !== 'predictasiax') {
    term.venue = 'predictasiax';
    document.querySelectorAll('#termVenues .subtab').forEach(x => x.classList.toggle('active', x.getAttribute('data-venue') === 'predictasiax'));
    if (document.getElementById('view-investigate')?.classList.contains('active')) {
      term.sel = null;
      loadMarkets();
    }
  }
  if (s.features && s.features.pax && !invMarketPicked && currentInvMarket !== 'predictasiax') {
    setInvestigateMarket('predictasiax');
  }
  // The Hub is the front door (decision 2026-12-21): Tereno work lives under SYSTEM › Contracts.
  if (!userPickedView && !termStarted) {
    switchView('investigate', false);
    setGameplayStage(1);
  }
  if (s.goal) renderGoals(s.goal, s.goalProgress);
  if (Array.isArray(s.watchlist)) term.watchlist = s.watchlist;
}

// ---------- v0.2: Missions ----------
function renderMissions(s) {
  const grid = document.getElementById('missionGrid');
  if (!grid) return;
  const w = s.watcher;
  const a = s.autonomy || {};
  const killed = s.budget && s.budget.killSwitchActive;
  const sentinelOn = Boolean(w && !w.paused) && !killed;
  const workerOn = Boolean(a.autoSolveQuests) && !killed;
  const cards = [
    {
      tag: 'Sentinel', title: 'Watch new Base launches', on: sentinelOn,
      state: killed ? 'Stopped' : (w ? (w.paused ? 'Paused' : 'On') : 'Unavailable'),
      when: w ? 'Every ' + Math.round((w.intervalMs || 60000) / 1000) + 's' : '—',
      budget: '$0 local · paid checks ask first',
      approval: 'Above ' + usd(a.autoApproveChecksUpToUsd || 0, 2),
      last: w && w.lastTickAt ? hhmm(w.lastTickAt) + ' UTC · ' + w.seenLaunches + ' seen' : 'not yet',
      btn: w ? (w.paused ? 'Turn on' : 'Pause') : '', action: 'sentinel',
    },
    {
      tag: 'Worker', title: 'Solve network quests', on: workerOn,
      state: killed ? 'Stopped' : (workerOn ? 'On · autonomous this session' : 'Asks each time'),
      when: 'Whenever a $0 quest opens', budget: '$0 · earns usage credit',
      approval: workerOn ? 'Not needed for $0 quests' : 'Every quest',
      last: usd((s.budget && s.budget.creditsEarnedTotalUsd) || 0, 4) + ' earned',
      btn: workerOn ? 'Ask me each time' : 'Let her work', action: 'worker',
    },
    {
      tag: 'Bodyguard', title: 'Check before you sign', on: false,
      state: 'On demand', when: 'When you paste an address', budget: 'up to ' + usd(s.caps.maxPriceUsd, 2) + ' per check',
      approval: 'Paid checks', last: (s.budget ? s.budget.totalCalls : 0) + ' checks total',
      btn: 'Check something', action: 'bodyguard',
    },
  ];
  setHtml(grid, cards.map(c =>
    '<article class="mission' + (c.on ? ' on' : '') + '">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;"><span class="mission-tag">' + esc(c.tag) + '</span><span class="pill ' + (c.on ? 'ok' : '') + '">' + esc(c.state) + '</span></div>'
    + '<div class="mission-title">' + esc(c.title) + '</div>'
    + '<div class="mission-meta"><div><span>When</span>' + esc(c.when) + '</div><div><span>Budget</span>' + esc(c.budget) + '</div><div><span>Approval</span>' + esc(c.approval) + '</div><div><span>Last</span>' + esc(c.last) + '</div></div>'
    + (c.btn ? '<div class="mission-foot"><span></span><button type="button" class="btn ' + (c.on ? 'secondary' : 'accent') + ' sm" data-mission="' + c.action + '">' + esc(c.btn) + '</button></div>' : '')
    + '</article>').join(''));
}
document.getElementById('missionGrid').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-mission]');
  if (!btn || !currentState) return;
  const kind = btn.dataset.mission;
  if (kind === 'sentinel') postWatch({ paused: !(currentState.watcher && currentState.watcher.paused) });
  else if (kind === 'worker') postAutonomy({ autoSolveQuests: !(currentState.autonomy && currentState.autonomy.autoSolveQuests) });
  else if (kind === 'bodyguard') switchView('investigate');
});

// ---------- v0.2: Weekly report card ----------
let currentReport = null;
async function loadReport() {
  try {
    const res = await fetch('/api/report/weekly');
    const data = await res.json();
    if (!res.ok || !data.ok) return;
    currentReport = data.report;
    const r = currentReport;
    setHtml(document.getElementById('reportKpis'), [
      statTile('Checks run', String(r.checks), r.cacheHits + ' reused from the shared graph', r.checks ? 100 : 0, ''),
      statTile('Quests verified', String(r.questsVerified), 'work done for the network', r.questsVerified ? 100 : 0, 'ok'),
      statTile('Credits earned', usd(r.creditsEarnedUsd, 3), usd(r.reuseDividendsUsd, 3) + ' from reuse', r.creditsEarnedUsd > 0 ? 100 : 0, 'money'),
      statTile('Spent', usd(r.checksSpendUsd + r.llmSpendUsd, 3), 'checks ' + usd(r.checksSpendUsd, 3) + ' · LLM ' + usd(r.llmSpendUsd, 3), 0, ''),
    ].join(''));
    document.getElementById('reportNote').textContent = r.from.slice(0, 10) + ' → ' + r.to.slice(0, 10) + ' · since last start: '
      + r.sinceStart.launchesWatched + ' launches watched, ' + r.sinceStart.flaggedBlock + ' blocked, ' + r.sinceStart.flaggedReview + ' to review. Credits are usage discounts, not yield.';
  } catch {}
}
function reportText(r) {
  return 'My NAMI agent this week: ' + r.checks + ' checks (' + r.cacheHits + ' reused), '
    + r.questsVerified + ' network quests verified, ' + r.sinceStart.flaggedBlock + ' risky launches blocked, '
    + usd(r.checksSpendUsd + r.llmSpendUsd, 2) + ' spent. Built on @tereno — tereno.xyz/nami';
}
document.getElementById('reportCopyBtn').addEventListener('click', async () => {
  if (!currentReport) await loadReport();
  if (!currentReport) return;
  try { await navigator.clipboard.writeText(reportText(currentReport)); toast('Copied. Paste it anywhere.'); } catch { toast('Copy failed.'); }
});
document.getElementById('reportDownloadBtn').addEventListener('click', async () => {
  if (!currentReport) await loadReport();
  const r = currentReport;
  if (!r) return;
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 1200;
  const g = c.getContext('2d');
  g.fillStyle = '#0B0B0A'; g.fillRect(0, 0, 1200, 1200);
  const img = new Image();
  img.src = '/character/preview.png';
  await new Promise((ok) => { img.onload = ok; img.onerror = ok; });
  g.fillStyle = '#F6EAD9'; g.fillRect(800, 0, 400, 1200);
  if (img.naturalWidth) {
    const sw = img.naturalWidth * 0.62, sh = img.naturalHeight;
    g.drawImage(img, (img.naturalWidth - sw) / 2, 0, sw, sh, 800, 0, 400, 400 * sh / sw);
  }
  const sans = '"Instrument Sans", system-ui, sans-serif', mono = '"IBM Plex Mono", ui-monospace, monospace';
  g.fillStyle = '#FF4F00'; g.font = '500 22px ' + mono;
  g.fillText('NAMI · WEEKLY REPORT · ' + r.to.slice(0, 10), 64, 110);
  g.fillStyle = '#F4F1EA'; g.font = '600 72px ' + sans;
  ['My agent worked', 'all week.'].forEach((t, i) => g.fillText(t, 64, 230 + i * 82));
  const tiles = [
    [String(r.sinceStart.launchesWatched), 'launches watched', '#7DB4FF'],
    [String(r.sinceStart.flaggedBlock), 'risky launches blocked', '#FF7A57'],
    [String(r.questsVerified), 'network quests verified', '#6FE39C'],
    [usd(r.checksSpendUsd + r.llmSpendUsd, 2), 'total spent', '#F2B84B'],
  ];
  tiles.forEach(([v, l, col], i) => {
    const x = 64 + (i % 2) * 340, y = 470 + Math.floor(i / 2) * 230;
    g.fillStyle = col; g.fillRect(x, y, 300, 4);
    g.fillStyle = '#F4F1EA'; g.font = '600 64px ' + sans; g.fillText(v, x, y + 84);
    g.fillStyle = '#A9A59B'; g.font = '400 24px ' + sans; g.fillText(l, x, y + 124);
  });
  g.fillStyle = '#F4F1EA'; g.font = '600 28px ' + sans; g.fillText('tereno.xyz/nami', 64, 1080);
  g.fillStyle = '#8E8A80'; g.font = '400 18px ' + mono; g.fillText('from my local ledger · credits are not yield', 64, 1120);
  const a = document.createElement('a');
  a.download = 'nami-weekly-' + r.to.slice(0, 10) + '.png';
  a.href = c.toDataURL('image/png');
  a.click();
});

// ---------- v0.2: Hosted copy ----------
function applyHostedCopy(s) {
  const where = document.getElementById('railWhere');
  if (!where) return;
  where.textContent = s.hosted
    ? 'Hosted on NAMI Cloud' + (s.hosted.label ? ' · ' + s.hosted.label : '')
    : 'Keys stay on this machine · 127.0.0.1';
}

// ---------- v0.2: Create-your-agent wizard ----------
const WIZ_KEY = 'nami.onboarded.v2';
const wiz = { step: 0, mission: 'sentinel', open: false, checked: false };
function wizardDone() { try { return localStorage.getItem(WIZ_KEY) === '1'; } catch { return true; } }
function finishWizard() {
  try { localStorage.setItem(WIZ_KEY, '1'); } catch {}
  wiz.open = false;
  document.getElementById('wizardModal').classList.remove('open');
}
/** R-N2: home region from Create your NAMI opens the Hub there, and a brand-new agent goes straight to its first Replay. */
let oracleStartDone = false;
function maybeStartOracle(s) {
  const o = s && s.oracleStart;
  if (oracleStartDone || !o || !o.seeded) return;
  if (!s.consent || !s.consent.accepted) return;
  oracleStartDone = true;
  if (o.region && REGION_KEYWORDS[o.region] && gameplay.filter === 'pax' && !userPickedView) setGpFilter(o.region);
  let shown = false;
  try { shown = localStorage.getItem('nami.firstReplay.v1') === '1'; } catch { shown = true; }
  if (!o.firstRun || shown || userPickedView) return;
  try { localStorage.setItem('nami.firstReplay.v1', '1'); } catch {}
  openReplay(false);
  setTimeout(() => updateRpgDialogue('Welcome. Your home board is ' + (REGION_LABELS[o.region] || 'Asia') + ' and your limits are set. First move: a Replay, a market that already resolved. Call it, hold to seal, and I reveal how it ended.', 'FIRST PLAY · REPLAY'), 1600);
}
function maybeOpenWizard(s) {
  if (wiz.open || wizardDone()) return;
  // R-N2: an agent created in NAMI Cloud already chose region, bankroll and stop there.
  if (s.oracleStart && s.oracleStart.seeded) { try { localStorage.setItem(WIZ_KEY, '1'); } catch {} return; }
  if (!s.consent || !s.consent.accepted) return;
  if ((s.recentLedger || []).length > 0) { try { localStorage.setItem(WIZ_KEY, '1'); } catch {} return; }
  wiz.open = true;
  wiz.step = 0;
  renderWizard();
  document.getElementById('wizardModal').classList.add('open');
}
function renderWizard() {
  const s = currentState || {};
  const steps = document.querySelectorAll('#wizardCard .wiz-steps span');
  steps.forEach((el, i) => el.classList.toggle('done', i <= wiz.step));
  document.getElementById('wizEyebrow').textContent = 'Create your agent · ' + (wiz.step + 1) + ' of 4';
  document.getElementById('wizMsg').textContent = '';
  document.getElementById('wizBack').style.visibility = wiz.step === 0 ? 'hidden' : 'visible';
  const next = document.getElementById('wizNext');
  next.textContent = wiz.step === 3 ? 'Open Today' : 'Continue';
  const title = document.getElementById('wizTitle');
  const body = document.getElementById('wizBody');
  if (wiz.step === 0) {
    title.textContent = 'What should NAMI work on first?';
    const opts = [
      ['sentinel', 'Watch new Base launches', 'Simulates the buy and the sell of fresh tokens and tells you only when something changes.'],
      ['worker', 'Solve network quests', 'Does $0 Tereno quests on your own RPC and earns credit for future checks.'],
      ['bodyguard', 'Check before I sign', 'Waits for you to paste a contract or token, then answers allow, review or block.'],
    ];
    body.innerHTML = '<div class="wiz-choice">' + opts.map(([id, t, d]) => '<button type="button" data-wiz-mission="' + id + '" aria-pressed="' + (wiz.mission === id) + '"><strong>' + esc(t) + '</strong><small>' + esc(d) + '</small></button>').join('') + '</div>'
      + '<p class="card-sub" style="margin-top:10px;">You can run all three later from Missions.</p>';
  } else if (wiz.step === 1) {
    title.textContent = 'Set the spending limits';
    const caps = s.caps || {};
    body.innerHTML = '<div class="field"><label for="wizMaxPrice">Most NAMI may pay for one check (USD)</label><input id="wizMaxPrice" type="number" min="0" step="0.01" value="' + esc(caps.maxPriceUsd ?? 0.05) + '" /></div>'
      + '<div class="field"><label for="wizDaily">Most NAMI may spend on checks per day (USD)</label><input id="wizDaily" type="number" min="0" step="0.1" value="' + esc(caps.dailyIntelBudgetUsd ?? 1) + '" /></div>'
      + '<p class="card-sub">The economic engine enforces these, not the language model. Anything paid still waits for your approval.</p>';
  } else if (wiz.step === 2) {
    title.textContent = 'Pick a brain for chatting';
    const prov = s.chat ? s.chat.provider : 'none';
    body.innerHTML = '<div class="kv"><div><strong>Now</strong> · ' + esc(prov === 'none' ? 'No LLM — checks, quests and commands still work, $0' : prov + ' · ' + (s.chat.model || '')) + '</div></div>'
      + '<p class="card-sub">Ollama runs free on your machine. You can also add your own OpenAI, Anthropic or Gemini key. Keys never reach the prompt.</p>'
      + '<div class="action-row"><button type="button" class="btn secondary sm" id="wizOpenBrain">Choose in Settings</button></div>';
  } else {
    title.textContent = 'Say hi with a free first check';
    body.innerHTML = '<p class="card-sub">NAMI will check the USDC contract on Base. It uses the free daily check, so it costs nothing.</p>'
      + '<div class="action-row"><button type="button" class="btn accent" id="wizRunCheck"' + (wiz.checked ? ' disabled' : '') + '>' + (wiz.checked ? 'Done — see her answer' : 'Run my first check') + '</button></div>';
  }
}
document.getElementById('wizBody').addEventListener('click', async (e) => {
  const pick = e.target.closest('[data-wiz-mission]');
  if (pick) { wiz.mission = pick.dataset.wizMission; renderWizard(); return; }
  if (e.target.closest('#wizOpenBrain')) { finishWizard(); switchView('settings'); return; }
  if (e.target.closest('#wizRunCheck')) {
    wiz.checked = true;
    renderWizard();
    await sendChat('check contract 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
    document.getElementById('wizMsg').textContent = 'Her answer is in the NAMI window and in History.';
  }
});
document.getElementById('wizBack').addEventListener('click', () => { wiz.step = Math.max(0, wiz.step - 1); renderWizard(); });
document.getElementById('wizSkip').addEventListener('click', finishWizard);
document.getElementById('wizNext').addEventListener('click', async () => {
  const msg = document.getElementById('wizMsg');
  if (wiz.step === 0) {
    if (wiz.mission === 'sentinel' && currentState && currentState.watcher && currentState.watcher.paused) await postWatch({ paused: false });
    if (wiz.mission === 'worker') {
      const ok = await postAutonomy({ autoSolveQuests: true }, msg);
      if (!ok) return;
    }
  } else if (wiz.step === 1) {
    const s = currentState || {};
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        llmProvider: s.brain ? s.brain.active.provider : 'none',
        baseRpcUrl: s.baseRpcUrl || 'https://mainnet.base.org',
        maxPriceUsd: Number(document.getElementById('wizMaxPrice').value),
        dailyIntelBudgetUsd: Number(document.getElementById('wizDaily').value),
        dailyLlmBudgetUsd: s.caps ? s.caps.dailyLlmBudgetUsd : 0,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) { msg.textContent = 'Error: ' + (data.error || ('HTTP ' + res.status)); return; }
    settingsHydrated = false;
    refreshState();
  } else if (wiz.step === 3) {
    finishWizard();
    switchView(wiz.mission === 'bodyguard' ? 'investigate' : wiz.mission === 'worker' ? 'work' : 'home');
    return;
  }
  wiz.step += 1;
  renderWizard();
});

// ---------- Toast ----------
let toastTimer = null;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

const TMARK = '<svg class="tmark" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="0" width="1" height="12" fill="currentColor"/><rect x="3" y="0" width="1" height="12" fill="currentColor"/><rect x="6" y="0" width="4" height="12" fill="#FF4F00"/><rect x="11" y="0" width="1" height="12" fill="currentColor"/></svg>';

// ---------- Approvals (Needs you) ----------
const APPROVAL_WORDS = { paid_check: 'Paid check', quest_submit: 'Quest submit', paper_order: 'Practice order' };
function pendingApprovals() {
  return (currentState && currentState.approvals && currentState.approvals.pending) || [];
}
function approvalHint(resp) {
  if (resp && resp.pending && resp.approval) {
    toast('NAMI is asking you in her window: ' + resp.approval.title);
    if (currentState) {
      currentState.approvals = currentState.approvals || { pending: [], recent: [] };
      currentState.approvals.pending = [resp.approval].concat(pendingApprovals().filter(a => a.id !== resp.approval.id));
      renderToday();
      if (typeof window.__namiSyncState === 'function') window.__namiSyncState(currentState);
    }
    return true;
  }
  return false;
}
async function decideApproval(id, decision) {
  const rec = pendingApprovals().find(a => a.id === id);
  if (decision === 'approve' && rec) {
    setActivity({ mood: rec.kind === 'paid_check' ? 'checking' : 'working', task: rec.title, pct: 50, line: 'On it: ' + rec.title });
  }
  try {
    const res = await fetch('/api/approvals/' + encodeURIComponent(id), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ decision }) });
    const data = await res.json();
    setActivity(null);
    if (decision === 'reject') {
      toast('Skipped. Nothing was spent.');
      if (term.order && term.order.approvalId === id) setOrderTimeline(term.order.step || 'sent', 'CANCELLED');
    }
    else if (!data.ok) { toast('Could not finish: ' + (data.error || ('HTTP ' + res.status))); }
    else if (data.approval && data.approval.kind === 'paid_check' && data.result && data.result.report) {
      const report = data.result.report;
      document.getElementById('invResult').innerHTML = renderVerdictCard(report);
      if (checkRan(report)) {
        rememberCheck(data.approval.payload, report.overallVerdict, report);
        toast('Check done: ' + (VERDICT_WORDS[report.overallVerdict] || report.overallVerdict));
      } else {
        toast('The paid check did not run: ' + notRunReason(report).slice(0, 120));
      }
    } else if (data.approval && data.approval.kind === 'paper_order') {
      toast('Practice order filled.');
      setOrderTimeline('filled');
      loadPaper();
    } else if (data.approval && data.approval.kind === 'quest_submit') {
      const r = data.result || {};
      toast('Quest submitted' + (r.creditEarnedUsd ? ' · +' + usd(r.creditEarnedUsd, 4) : '') + '.');
      loadNetworkAndWork();
    }
  } catch (err) {
    setActivity(null);
    toast(String(err));
  }
  refreshState();
}

// ---------- Terminal ----------
const term = { confidence: 0.6, lootShown: {}, venue: 'all', venuePicked: false, rows: [], sel: null, range: '1W', candles: [], side: 'yes', checks: {}, checkMeta: {}, notRun: {}, reviewAck: {}, checking: null, order: null, snapshotAt: null, hubBriefed: false, hover: -1, paper: null, posTab: 'open', loading: false, lastPrices: {}, asiaOnly: false, watchOnly: false, watchlist: [], paxDetail: null, paxConnected: false };

function rowKey(r) { return r.venue + ':' + r.id; }
function fmtPrice(r, p) {
  const v = p === undefined ? r.price : p;
  if (r.kind === 'prediction') return (v * 100).toFixed(1) + '¢';
  if (v >= 1000) return '$' + v.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (v >= 1) return '$' + v.toFixed(3);
  if (v >= 0.01) return '$' + v.toFixed(4);
  return '$' + v.toPrecision(3);
}
function fmtChg(r) {
  if (r.change24h === null || r.change24h === undefined) return '<span class="t-dim">—</span>';
  const up = r.change24h >= 0;
  const txt = r.kind === 'prediction' ? (up ? '+' : '−') + Math.abs(r.change24h * 100).toFixed(1) + '¢' : (up ? '+' : '−') + Math.abs(r.change24h).toFixed(2) + '%';
  return '<span class="' + (up ? 'up' : 'down') + '">' + (up ? '▲ ' : '▼ ') + txt + '</span>';
}
function fmtUsdShort(n) {
  if (n === null || n === undefined) return '—';
  const a = Math.abs(n);
  if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Number(n).toFixed(0);
}
function checkPayloadFor(r) {
  if (r.venue === 'base') return { market: 'base', address: r.ref.tokenAddress || r.id, baseMode: 'launch', rail: 'auto' };
  if (r.venue === 'predictasiax') return { market: 'predictasiax', question: r.title, marketId: r.id, marketUrl: r.url || '', rail: 'auto' };
  if (r.venue === 'kalshi') return { market: 'kalshi', question: r.title, ticker: r.ref.ticker, compareVenues: true, rail: 'auto' };
  return { market: 'polymarket', question: r.title, marketUrl: r.url || '', rail: 'auto' };
}
function checkKeyFromPayload(p) {
  if (!p) return '';
  if (p.market === 'base') return 'base:' + String(p.address || '').toLowerCase();
  if (p.market === 'predictasiax') return 'predictasiax:' + String(p.marketId || p.question || '');
  if (p.market === 'kalshi') return 'kalshi:' + String(p.ticker || p.question || '');
  return 'polymarket:' + String(p.question || '');
}
function rememberCheck(payload, verdict, report) {
  const key = checkKeyFromPayload(payload);
  term.checks[key] = verdict;
  term.checkMeta[key] = {
    at: Date.now(),
    reasons: (report && Array.isArray(report.reasonCodes)) ? report.reasonCodes.map(String) : [],
    subjective: report ? /subjective|resolution_rules/.test(JSON.stringify(report).toLowerCase()) : false,
  };
  delete term.notRun[key];
  renderTermCheck();
  renderTicket();
}
/** Binary YES/NO markets only, PredictAsiaX first (R-Q1, R-Q2). */
function questRows() {
  return questRowsOf(term.rows);
}
/**
 * R-O1: one oracle state per quest, read by chips, dialogue and the seal button alike.
 * none | unchecked | checking | allow | review | block | stale (older than ORACLE_STALE_MS).
 */
const ORACLE_STALE_MS = 30 * 60 * 1000;
function oracleState(r) {
  r = r || term.sel;
  if (!r) return { state: 'none', key: '', reasons: [] };
  const key = checkKeyFromPayload(checkPayloadFor(r));
  const meta = term.checkMeta[key] || null;
  return resolveOracleState({
    key, verdict: term.checks[key], checkedAtMs: meta ? meta.at : null, reasons: meta ? meta.reasons : [],
    subjective: Boolean(meta && meta.subjective), notRunReason: term.notRun[key] || null, checkingKey: term.checking,
    nowMs: Date.now(), staleMs: ORACLE_STALE_MS,
  });
}
function currentCheck() {
  const o = oracleState();
  return o.state === 'allow' || o.state === 'review' || o.state === 'block' ? o.state : null;
}
function oracleChipHtml(o) {
  if (o.state === 'allow') return '<span class="buff-chip allow">✓ RULES CLEAR</span>';
  if (o.state === 'review') return '<span class="buff-chip warn">⚠ ORACLE: REVIEW</span>';
  if (o.state === 'block') return '<span class="buff-chip block">✕ BLOCKED: RISK</span>';
  if (o.state === 'checking') return '<span class="buff-chip info">◌ CHECKING WITH TERENO</span>';
  if (o.state === 'stale') return '<span class="buff-chip warn">○ CHECK EXPIRED</span>';
  if (o.notRun) return '<span class="buff-chip warn">○ CHECK DID NOT RUN</span>';
  return '<span class="buff-chip warn">○ UNSCANNED</span>';
}
function reasonText(code) {
  return String(code || '').replace(/_/g, ' ').toLowerCase();
}
/** R-O2, R-O3, R-S3: the seal opens only for an eligible quest with a valid check, inside the limits. */
function sealGate() {
  const r = term.sel;
  const o = oracleState(r);
  const size = Number(document.getElementById('orderSize').value || 0);
  const cash = term.paper ? term.paper.cashUsd : null;
  const gp = currentState && currentState.goalProgress ? currentState.goalProgress : null;
  const cap = gp ? Number(gp.suggestedMaxPositionUsd || 0) : 0;
  const stop = Boolean(gp && gp.stopTriggered && currentState.goal && currentState.goal.active);
  if (!r) return { ok: false, label: 'PICK A QUEST', o, size, cap };
  const d = sealDecision({
    isQuest: isQuestRow(r), snapshot: Boolean(r.snapshot), oracle: o, reviewRead: Boolean(term.reviewAck[o.key]),
    sizeUsd: size, cashUsd: cash, capUsd: cap, stopTriggered: stop, side: term.side,
    tiltUntilMs: term.paper && term.paper.tilt && term.paper.tilt.active ? term.paper.tilt.untilMs : null, nowMs: Date.now(),
  });
  return { ok: d.ok, label: d.label, o, size, cap };
}

async function loadMarkets() {
  if (term.loading) return;
  term.loading = true;
  try {
    const res = await fetch('/api/markets?venue=' + encodeURIComponent(term.venue));
    const data = await res.json();
    const prev = term.lastPrices;
    term.rows = data.rows || [];
    const hadRows = Boolean(term.hubBriefed);
    term.snapshotAt = data.snapshotAt || null;
    term.lastPrices = {};
    term.rows.forEach(r => { term.lastPrices[rowKey(r)] = r.price; });
    const errs = Object.entries(data.errors || {}).map(([v, e]) => v + ' unreachable (' + e + ')');
    document.getElementById('termErrors').textContent = errs.join(' · ');
    if (term.sel) {
      const again = term.rows.find(r => rowKey(r) === rowKey(term.sel));
      if (again) term.sel = again;
    }
    if (!term.sel && term.rows.length) {
      const first = gameplay.mode === 'gameplay' ? (questRows()[0] || null) : term.rows[0];
      if (first) selectMarket(first);
    }
    renderTermList(prev);
    if (term.sel) renderTermHead();
    if (!hadRows && gameplay.stage === 1 && gameplay.mode === 'gameplay') {
      term.hubBriefed = true;
      const paxOn = Boolean(currentState && currentState.features && currentState.features.pax);
      const line = questRows().length ? hubBriefLine()
        : paxOn ? 'The PredictAsiaX feed did not answer and there is no saved snapshot yet, so the map is quiet. I will keep trying every 30 seconds.'
        : 'PredictAsiaX is turned off on this NAMI, and quests come from PredictAsiaX. Start me with NAMI_PAX_ENABLED=true to open the map.';
      if (line) updateRpgDialogue(line, questRows().length ? 'HUB · PREDICTASIAX' : 'HUB · NO LIVE QUESTS');
      updateRpgChoicesForStage();
    }
  } catch (err) {
    document.getElementById('termErrors').textContent = String(err);
  } finally {
    term.loading = false;
  }
}

function renderTermList(prev) {
  const q = document.getElementById('termSearch').value.trim().toLowerCase();
  const watchIds = new Set((term.watchlist || []).map(w => w.id));
  const rows = term.rows.filter(r => {
    if (term.asiaOnly && !r.isAsiaFocused) return false;
    if (term.watchOnly && !watchIds.has(rowKey(r))) return false;
    return !q || (r.title + ' ' + r.symbol + ' ' + r.id + ' ' + (r.category || '')).toLowerCase().includes(q);
  });
  document.getElementById('termCount').textContent = rows.length + ' live';
    document.getElementById('termList').innerHTML = rows.length
    ? rows.map(r => {
        const k = rowKey(r);
        const before = prev && prev[k];
        const flash = before !== undefined && before !== r.price ? (r.price > before ? ' flash-up' : ' flash-down') : '';
        const verdict = term.checks[checkKeyFromPayload(checkPayloadFor(r))];
        const vdot = verdict ? '<span class="vdot" style="color:' + (verdict === 'allow' ? 'var(--gain)' : verdict === 'review' ? 'var(--money)' : 'var(--risk)') + ';"></span>' : '';
        return '<button type="button" class="trow' + (term.sel && rowKey(term.sel) === k ? ' active' : '') + flash + '" data-term-key="' + esc(k) + '">'
          + '<span class="trow-title">' + esc(r.kind === 'token' ? r.title : r.title) + '</span><span class="trow-price">' + fmtPrice(r) + '</span>'
          + '<span class="trow-meta"><span class="venue-tag ' + esc(r.venue) + '">' + esc(r.venue) + '</span>' + vdot + '<span>' + fmtUsdShort(r.volume24hUsd) + ' vol</span></span><span class="trow-chg">' + fmtChg(r) + '</span></button>';
      }).join('')
    : '<div class="empty" style="padding:16px;">No markets match. Some venues may be unreachable from this network.</div>';
  if (typeof renderGpRadar === 'function') renderGpRadar();
}

function selectMarket(r) {
  term.sel = r;
  term.lastPayload = null;
  term.paxDetail = null;
  term.side = r.kind === 'token' ? 'long' : 'yes';
  term.candles = [];
  syncRpgContext();
  if (r && r.venue === 'predictasiax' && (gameplay.mode === 'pro' || gameplay.stage >= 2)) {
    updateRpgDialogue('Target locked: "' + r.title + '" (observed YES ' + fmtPrice(r) + ', vol ' + fmtUsdShort(r.volume24hUsd) + '). Inspect the cyberpunk curve, then run [1] Tereno Intel to audit rules & independent evidence.', 'STAGE 02 · TARGET LOCK');
  }
  renderTermHead();
  renderTermList();
  renderTermCheck();
  renderTicket();
  loadHistory();
  loadPaxDetail();
}

async function loadPaxDetail() {
  const panel = document.getElementById('paxDetailPanel');
  const watchBtn = document.getElementById('termWatchBtn');
  if (watchBtn && term.sel) {
    const watched = (term.watchlist || []).some(w => w.id === rowKey(term.sel));
    watchBtn.textContent = watched ? '★ Watching' : '☆ Watch';
  }
  if (!panel) return;
  if (!term.sel || term.sel.venue !== 'predictasiax') {
    panel.style.display = 'none';
    return;
  }
  panel.style.display = 'block';
  document.getElementById('paxBids').textContent = 'Loading order book…';
  document.getElementById('paxAsks').textContent = 'Loading order book…';
  document.getElementById('paxResText').textContent = 'Loading resolution rules…';
  document.getElementById('paxSimOut').style.display = 'none';
  try {
    const res = await fetch('/api/pax/markets/' + encodeURIComponent(term.sel.id));
    const data = await res.json();
    if (!res.ok || !data.ok) return;
    term.paxDetail = data;
    const ob = data.orderbook;
    document.getElementById('paxBids').innerHTML = ob && ob.bids && ob.bids.length
      ? ob.bids.slice(0, 6).map(l => '<div class="pax-ob-row"><span class="up">' + esc((Number(l.price) * 100).toFixed(1)) + '¢</span><span>' + esc(Number(l.size).toFixed(1)) + '</span></div>').join('')
      : '<span class="t-dim">No bids</span>';
    document.getElementById('paxAsks').innerHTML = ob && ob.asks && ob.asks.length
      ? ob.asks.slice(0, 6).map(l => '<div class="pax-ob-row"><span class="down">' + esc((Number(l.price) * 100).toFixed(1)) + '¢</span><span>' + esc(Number(l.size).toFixed(1)) + '</span></div>').join('')
      : '<span class="t-dim">No asks</span>';
    const rs = data.resolution;
    const rulesTxt = rs
      ? (rs.rulesText || ('Status: ' + rs.status + (rs.settlementTime ? ' · settles ' + rs.settlementTime.slice(0, 10) : '')))
      : 'Resolution metadata unavailable.';
    document.getElementById('paxResText').textContent = rulesTxt;
  } catch {
    document.getElementById('paxResText').textContent = 'Could not load PredictAsiaX detail.';
  }
}

(function wirePaxControls() {
  const asiaBtn = document.getElementById('paxAsiaToggle');
  if (asiaBtn) asiaBtn.addEventListener('click', () => {
    term.asiaOnly = !term.asiaOnly;
    asiaBtn.dataset.asia = term.asiaOnly ? '1' : '0';
    asiaBtn.classList.toggle('active', term.asiaOnly);
    renderTermList();
  });
  const watchToggle = document.getElementById('paxWatchToggle');
  if (watchToggle) watchToggle.addEventListener('click', () => {
    term.watchOnly = !term.watchOnly;
    watchToggle.dataset.watch = term.watchOnly ? '1' : '0';
    watchToggle.classList.toggle('active', term.watchOnly);
    renderTermList();
  });
  const watchBtn = document.getElementById('termWatchBtn');
  if (watchBtn) watchBtn.addEventListener('click', async () => {
    if (!term.sel) return;
    const key = rowKey(term.sel);
    const exists = (term.watchlist || []).some(w => w.id === key);
    const res = exists
      ? await fetch('/api/watchlist/' + encodeURIComponent(key), { method: 'DELETE' })
      : await fetch('/api/watchlist', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ venue: term.sel.venue, marketId: term.sel.id, title: term.sel.title, price: term.sel.price, category: term.sel.category, url: term.sel.url }) });
    const data = await res.json();
    if (data.ok && Array.isArray(data.items)) {
      term.watchlist = data.items;
      watchBtn.textContent = exists ? '☆ Watch' : '★ Watching';
      renderTermList();
    }
  });
  const connectBtn = document.getElementById('paxConnectBtn');
  if (connectBtn) connectBtn.addEventListener('click', async () => {
    const pill = document.getElementById('paxConnPill');
    pill.textContent = 'PAX: Starting Device Connect…';
    try {
      const res = await fetch('/api/pax/connect/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const data = await res.json();
      if (res.ok && data.ok && data.data && data.data.verificationUriComplete) {
        pill.textContent = 'PAX: Approve link opened';
        window.open(data.data.verificationUriComplete, '_blank', 'noopener,noreferrer');
      } else {
        pill.textContent = 'PAX: ' + (data.error || 'Connect unavailable');
      }
    } catch (e) {
      pill.textContent = 'PAX: ' + String(e).slice(0, 48);
    }
  });
  const quoteBtn = document.getElementById('paxSimQuoteBtn');
  if (quoteBtn) quoteBtn.addEventListener('click', async () => {
    if (!term.sel || term.sel.venue !== 'predictasiax') return;
    const out = document.getElementById('paxSimOut');
    out.style.display = 'block';
    out.textContent = 'Requesting dry-run Tereno PAX quote ($1 virtual cap)…';
    try {
      const p = Math.min(0.95, Math.max(0.05, Math.round(term.sel.price * 100) / 100));
      const sz = Math.max(1, Math.floor(1 / p));
      const res = await fetch('/api/pax/orders/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ marketId: term.sel.id, side: 'yes', action: 'buy', orderType: 'limit', price: p.toFixed(2), size: String(sz), idempotencyKey: 'nami_q_' + Date.now() }),
      });
      const data = await res.json();
      out.textContent = JSON.stringify(data, null, 2);
    } catch (e) {
      out.textContent = String(e);
    }
  });
})();

function renderTermHead() {
  const r = term.sel;
  if (!r) return;
  document.getElementById('termSub').innerHTML = '<span class="venue-tag ' + esc(r.venue) + '">' + esc(r.venue) + '</span><span>' + esc(r.kind === 'token' ? short(r.ref.tokenAddress || r.id) : (r.ref.ticker || 'YES share')) + '</span>' + (r.endDate && r.kind === 'prediction' ? '<span>ends ' + esc(String(r.endDate).slice(0, 10)) + '</span>' : '');
  document.getElementById('termTitle').textContent = r.title;
  renderOrBattleHead(r);
  document.getElementById('termPrice').textContent = fmtPrice(r);
  document.getElementById('termChg').innerHTML = fmtChg(r);
  document.getElementById('termVol').textContent = fmtUsdShort(r.volume24hUsd);
  document.getElementById('termLiq').textContent = fmtUsdShort(r.liquidityUsd);
  const tugBar = document.getElementById('gpTugBar');
  if (tugBar) {
    if (r.kind === 'prediction') {
      const pct = Math.max(4, Math.min(96, Math.round(r.price * 100)));
      tugBar.style.display = 'flex';
      document.getElementById('gpTugYesFill').style.width = pct + '%';
      document.getElementById('gpTugYes').textContent = 'YES ' + fmtPrice(r);
      document.getElementById('gpTugNo').textContent = 'NO ' + fmtPrice(r, 1 - r.price);
      document.getElementById('gpTugSpark').style.left = pct + '%';
    } else {
      tugBar.style.display = 'none';
    }
  }
  const link = document.getElementById('termLink');
  const safeUrl = safeHttpUrl(r.url);
  link.href = safeUrl;
  link.style.visibility = safeUrl !== '#' ? 'visible' : 'hidden';
}

function renderOracleBuffs() {
  const o = oracleState();
  const chips = [oracleChipHtml(o)];
  if (o.subjective && (o.state === 'allow' || o.state === 'review')) chips.push('<span class="buff-chip warn">⚠ ORACLE: SUBJECTIVE</span>');
  if (term.sel && (term.sel.liquidityUsd || 0) >= 5000) chips.push('<span class="buff-chip info">◆ LIQUIDITY OK</span>');
  else if (term.sel) chips.push('<span class="buff-chip warn">◆ THIN LIQUIDITY</span>');
  const html = chips.join('');
  const b1 = document.getElementById('arenaBuffs');
  const b2 = document.getElementById('ticketBuffs');
  if (b1) b1.innerHTML = html;
  if (b2) b2.innerHTML = html;
  const live = document.getElementById('gpLiveOracleChip');
  if (live) {
    const tmp = document.createElement('span');
    tmp.innerHTML = oracleChipHtml(o);
    live.className = tmp.firstChild.className;
    live.textContent = tmp.firstChild.textContent;
  }
}

async function loadHistory() {
  const r = term.sel;
  if (!r) return;
  const empty = document.getElementById('chartEmpty');
  empty.style.display = 'flex';
  empty.textContent = 'Loading ' + term.range + ' chart…';
  const params = new URLSearchParams({ venue: r.venue, range: term.range });
  Object.entries(r.ref || {}).forEach(([k, v]) => { if (v) params.set(k, v); });
  try {
    const res = await fetch('/api/markets/history?' + params.toString());
    const data = await res.json();
    if (term.sel !== r) return;
    term.candles = data.ok ? (data.candles || []) : [];
    empty.style.display = term.candles.length ? 'none' : 'flex';
    if (!term.candles.length) empty.textContent = data.ok ? 'No trades in this range yet.' : ('Chart unavailable: ' + (data.error || 'unknown error'));
  } catch (err) {
    term.candles = [];
    empty.textContent = 'Chart unavailable: ' + err;
  }
  drawChart();
}

function drawChart() {
  const canvas = document.getElementById('termChart');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const c = term.candles;
  const r = term.sel;
  if (!c.length || !r) return;
  const pred = r.kind === 'prediction';
  const padL = 8, padR = 64, padT = 14, volH = pred ? 0 : 54, padB = 26;
  const plotH = H - padT - padB - volH - (volH ? 8 : 0);
  let lo = Infinity, hi = -Infinity, vmax = 0;
  c.forEach(k => { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); vmax = Math.max(vmax, k.v); });
  if (pred) { const lo0 = lo, hi0 = hi; lo = Math.min(lo0, 1 - hi0); hi = Math.max(hi0, 1 - lo0); lo = Math.max(0, lo - 0.03); hi = Math.min(1, hi + 0.03); }
  if (hi - lo < 1e-12) { hi = hi * 1.01 + 1e-9; lo = lo * 0.99; }
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  if (pred) { lo = Math.max(0, lo); hi = Math.min(1, hi); }
  const n = c.length;
  const step = (W - padL - padR) / n;
  const X = (i) => padL + step * (i + 0.5);
  const Y = (v) => padT + (1 - (v - lo) / (hi - lo)) * plotH;
  const ORANGE = '#FF4F00';
  const CYAN = '#00F0FF';
  const monoFont = getComputedStyle(document.body).getPropertyValue('--mono');

  // Cyberpunk deep radial cyber-glow backdrop
  const bgGlow = ctx.createRadialGradient(W * 0.62, padT + plotH * 0.35, 10, W * 0.55, padT + plotH * 0.5, W * 0.65);
  bgGlow.addColorStop(0, 'rgba(0, 240, 255, 0.085)');
  bgGlow.addColorStop(0.55, 'rgba(255, 79, 0, 0.045)');
  bgGlow.addColorStop(1, 'rgba(7, 7, 12, 0)');
  ctx.fillStyle = bgGlow;
  ctx.fillRect(padL, padT, W - padL - padR, plotH);

  // Corner holographic HUD targeting brackets
  const bLen = 12;
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  // top-left
  ctx.moveTo(padL, padT + bLen); ctx.lineTo(padL, padT); ctx.lineTo(padL + bLen, padT);
  // top-right
  ctx.moveTo(W - padR - bLen, padT); ctx.lineTo(W - padR, padT); ctx.lineTo(W - padR, padT + bLen);
  // bottom-left
  ctx.moveTo(padL, padT + plotH - bLen); ctx.lineTo(padL, padT + plotH); ctx.lineTo(padL + bLen, padT + plotH);
  // bottom-right
  ctx.moveTo(W - padR - bLen, padT + plotH); ctx.lineTo(W - padR, padT + plotH); ctx.lineTo(W - padR, padT + plotH - bLen);
  ctx.stroke();

  // Cyber radar grid (horizontal + vertical) & crisp y labels
  ctx.font = '10.5px ' + monoFont;
  ctx.textBaseline = 'middle';
  for (let g = 0; g <= 4; g++) {
    const v = lo + (hi - lo) * (g / 4);
    const y = Y(v);
    ctx.strokeStyle = g === 2 ? 'rgba(0, 240, 255, 0.14)' : 'rgba(0, 240, 255, 0.065)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 6]);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(0, 240, 255, 0.65)';
    ctx.fillText(fmtPrice(r, v), W - padR + 8, y);
  }
  const ticks = 5;
  ctx.textBaseline = 'alphabetic';
  for (let t = 0; t < ticks; t++) {
    const i = Math.floor((n - 1) * (t / (ticks - 1)));
    const x = X(i);
    ctx.strokeStyle = 'rgba(255, 79, 0, 0.065)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    const d = new Date(c[i].t);
    const label = term.range === '1D' ? d.toTimeString().slice(0, 5) : (d.getMonth() + 1) + '/' + d.getDate();
    ctx.fillStyle = 'rgba(154, 154, 166, 0.85)';
    ctx.fillText(label, Math.min(W - padR - 30, Math.max(padL, x - 14)), H - 8);
  }

  if (pred) {
    // Holographic spectrum bars along bottom baseline (momentum / volume texture)
    const barBase = padT + plotH;
    const barW = Math.max(1.5, Math.min(6, step * 0.45));
    for (let i = 0; i < n; i++) {
      const k = c[i];
      const prevC = i > 0 ? c[i - 1].c : k.o;
      const delta = Math.abs(k.c - prevC);
      const normV = vmax > 0 ? (k.v / vmax) : Math.min(1, delta * 18 + 0.12);
      const bh = Math.max(4, normV * Math.min(34, plotH * 0.18));
      ctx.fillStyle = k.c >= prevC ? 'rgba(0, 240, 255, 0.18)' : 'rgba(255, 79, 0, 0.22)';
      ctx.fillRect(X(i) - barW / 2, barBase - bh, barW, bh);
    }

    // Two lines, as in the direction screen: YES (cyan) and NO (pink = 1 − YES).
    const PINK = '#FF2E88';
    const yesGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
    yesGrad.addColorStop(0, 'rgba(0, 229, 255, 0.16)');
    yesGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
    ctx.beginPath();
    c.forEach((k, i) => { i ? ctx.lineTo(X(i), Y(k.c)) : ctx.moveTo(X(i), Y(k.c)); });
    ctx.lineTo(X(n - 1), padT + plotH); ctx.lineTo(X(0), padT + plotH); ctx.closePath();
    ctx.fillStyle = yesGrad; ctx.fill();
    const line = (val, color, glow) => {
      ctx.save();
      ctx.shadowColor = glow; ctx.shadowBlur = 12;
      ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
      ctx.beginPath();
      c.forEach((k, i) => { const v = val(k); i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)); });
      ctx.stroke();
      ctx.restore();
    };
    line(k => 1 - k.c, PINK, 'rgba(255, 46, 136, 0.8)');
    line(k => k.c, '#00E5FF', 'rgba(0, 229, 255, 0.85)');
    ctx.font = '700 11px ' + monoFont;
    ctx.textBaseline = 'middle';
    const lastYes = c[n - 1].c;
    ctx.fillStyle = PINK; ctx.fillText('NO', Math.max(padL, X(n - 1) - 26), Y(1 - lastYes) + (lastYes > 0.5 ? 12 : -12));
    ctx.fillStyle = '#00E5FF'; ctx.fillText('YES', Math.max(padL, X(n - 1) - 30), Y(lastYes) + (lastYes > 0.5 ? -12 : 12));
  } else {
    // volume
    const vy0 = H - padB;
    c.forEach((k, i) => {
      const h = vmax > 0 ? (k.v / vmax) * volH : 0;
      ctx.fillStyle = k.c >= k.o ? 'rgba(0,240,255,0.32)' : 'rgba(255,79,0,0.28)';
      ctx.fillRect(X(i) - Math.max(1, step * 0.35), vy0 - h, Math.max(1, step * 0.7), h);
    });
    // candles: up = electric cyan, down = neon orange
    const bw = Math.max(1, step * 0.62);
    c.forEach((k, i) => {
      const up = k.c >= k.o;
      const x = X(i);
      ctx.strokeStyle = up ? CYAN : ORANGE;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, Y(k.h)); ctx.lineTo(x, Y(k.l)); ctx.stroke();
      const y1 = Y(Math.max(k.o, k.c)), y2 = Y(Math.min(k.o, k.c));
      const bh = Math.max(1, y2 - y1);
      if (up) { ctx.fillStyle = CYAN; ctx.fillRect(x - bw / 2, y1, bw, bh); }
      else { ctx.fillStyle = '#0B0B10'; ctx.fillRect(x - bw / 2, y1, bw, bh); ctx.strokeRect(x - bw / 2 + 0.5, y1 + 0.5, Math.max(0, bw - 1), Math.max(0, bh - 1)); }
    });
  }

  // Last price horizontal laser + glowing chamfered tag + holographic target reticle
  const last = c[n - 1].c;
  const ly = Y(last);
  const lx = X(n - 1);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(padL, ly); ctx.lineTo(W - padR, ly); ctx.stroke(); ctx.setLineDash([]);

  // Glowing neon price badge on right axis
  ctx.save();
  ctx.shadowColor = 'rgba(255, 79, 0, 0.75)'; ctx.shadowBlur = 10;
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.moveTo(W - padR + 2, ly - 10);
  ctx.lineTo(W - 8, ly - 10);
  ctx.lineTo(W - 2, ly - 4);
  ctx.lineTo(W - 2, ly + 10);
  ctx.lineTo(W - padR + 2, ly + 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#07070A'; ctx.textBaseline = 'middle'; ctx.font = '700 11px ' + monoFont;
  ctx.fillText(fmtPrice(r, last), W - padR + 6, ly);

  if (pred) {
    // Concentric holographic target rings at live point
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(lx, ly, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 79, 0, 0.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(lx, ly, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowColor = CYAN; ctx.shadowBlur = 16; ctx.fillStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Cyberpunk laser crosshair on hover
  const tip = document.getElementById('chartTip');
  if (term.hover >= 0 && term.hover < n) {
    const k = c[term.hover];
    const x = X(term.hover), y = Y(k.c);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.65)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, H - padB); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke(); ctx.setLineDash([]);
    // Glowing diamond reticle
    ctx.save();
    ctx.shadowColor = CYAN; ctx.shadowBlur = 12; ctx.fillStyle = CYAN;
    ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill();
    ctx.restore();
    const d = new Date(k.t);
    tip.innerHTML = '<div class="mono" style="color:var(--cyan);font-size:10px;">' + d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</div>'
      + (pred ? '<div class="mono">YES <strong style="color:#FF4F00;">' + fmtPrice(r, k.c) + '</strong></div>'
              : '<div class="mono">O ' + fmtPrice(r, k.o) + ' · H ' + fmtPrice(r, k.h) + '</div><div class="mono">L ' + fmtPrice(r, k.l) + ' · C <strong style="color:#00F0FF;">' + fmtPrice(r, k.c) + '</strong></div><div class="t-dim">Vol ' + fmtUsdShort(k.v) + '</div>');
    tip.style.display = 'block';
    tip.style.left = Math.min(W - 190, x + 14) + 'px';
    tip.style.top = Math.max(4, y - 60) + 'px';
  } else {
    tip.style.display = 'none';
  }
}

function renderTermCheck() {
  const v = currentCheck();
  const el = document.getElementById('termCheck');
  if (!term.sel) return;
  el.innerHTML = v
    ? verdictPill(v) + ' <span class="t-dim">' + (v === 'allow' ? 'This check found no red flags. Not a guarantee.' : v === 'review' ? 'Read the details below.' : 'NAMI will not place practice orders here.') + '</span>'
    : 'Not checked yet. NAMI reuses a shared result if another agent already verified it.';
}

function renderTicket() {
  const r = term.sel;
  const seg = document.getElementById('sideSeg');
  const btn = document.getElementById('orderBtn');
  const sealBtn = document.getElementById('holdSealBtn');
  const sealLbl = document.getElementById('holdSealLabel');
  if (!r) { seg.innerHTML = ''; btn.disabled = true; if (sealBtn) sealBtn.disabled = true; return; }
  seg.innerHTML = r.kind === 'token'
    ? '<button type="button" class="side-btn active" data-side="long">Buy ' + esc(r.symbol) + '</button><button type="button" class="side-btn" disabled title="Selling short is not available">Sell</button>'
    : '<button type="button" class="side-btn' + (term.side === 'yes' ? ' active' : '') + '" data-side="yes">YES · ' + fmtPrice(r) + '</button><button type="button" class="side-btn no' + (term.side === 'no' ? ' active' : '') + '" data-side="no">NO · ' + fmtPrice(r, 1 - r.price) + '</button>';
  const size = Number(document.getElementById('orderSize').value || 0);
  const unit = term.side === 'no' ? 1 - r.price : r.price;
  const qty = unit > 0 ? size / unit : 0;
  const cash = term.paper ? term.paper.cashUsd : null;
  const cap = currentState && currentState.goalProgress ? Number(currentState.goalProgress.suggestedMaxPositionUsd || 0) : 0;
  document.getElementById('orderCalc').innerHTML =
    '<div class="kvline"><span>MAX LOSS</span><span style="color:var(--risk);font-weight:700;">−' + usd(size, 2) + '</span></div>'
    + (r.kind === 'prediction' ? '<div class="kvline"><span>IF RIGHT YOU GET</span><span style="color:var(--cyan);font-weight:700;">' + usd(qty, 2) + ' (+' + usd(qty - size, 2) + ')</span></div>' : '')
    + '<div class="kvline"><span>SHARES / FILL</span><span>' + (qty >= 1000 ? qty.toLocaleString(undefined, { maximumFractionDigits: 0 }) : qty.toFixed(2)) + ' @ ' + fmtPrice(r, unit) + '</span></div>'
    + (cap > 0 ? '<div class="kvline"><span>LIMIT / SETUP</span><span style="color:' + (size > cap ? 'var(--money)' : 'var(--gain)') + ';">$' + cap.toFixed(2) + (size > cap ? ' (above cap)' : ' (ok)') + '</span></div>' : '');
  renderOracleBuffs();
  renderStakeChips();
  const gate = sealGate();
  const o = gate.o;
  const ok = (color) => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const warn = (color) => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5h.01"/></svg>';
  const why = o.reasons && o.reasons.length ? ' <span class="t-dim">· ' + esc(o.reasons.slice(0, 2).map(reasonText).join(', ')) + '</span>' : '';
  const checkBtn = (label) => ' <button type="button" class="btn secondary sm" style="min-height:26px;padding:0 8px;margin-left:4px;" data-term-check="1">' + label + '</button>';
  const checks = [];
  if (o.state === 'checking') checks.push('<div class="ck">' + warn('var(--cyan)') + '<span>Checking with tereno…</span></div>');
  else if (o.state === 'allow') checks.push('<div class="ck">' + ok('var(--gain)') + '<span>Tereno check: no red flags</span></div>');
  else if (o.state === 'review') checks.push('<div class="ck">' + warn('var(--money)') + '<span>Tereno check: caution' + why
    + (term.reviewAck[o.key] ? ' <span class="t-dim">· read ✓</span>' : ' <button type="button" class="btn secondary sm" style="min-height:26px;padding:0 8px;margin-left:4px;" data-review-ack="1">I read it</button>') + '</span></div>');
  else if (o.state === 'block') checks.push('<div class="ck">' + warn('var(--risk)') + '<span>Tereno check: risk flags' + why + '</span></div>');
  else if (o.state === 'stale') checks.push('<div class="ck">' + warn('var(--money)') + '<span>Check is older than 30 min' + checkBtn('Recheck') + '</span></div>');
  else checks.push('<div class="ck">' + warn('var(--money)') + '<span>' + (o.notRun ? 'Check did not run' + why : 'Not checked by tereno yet') + checkBtn('Check') + '</span></div>');
  checks.push(cash === null || size <= cash
    ? '<div class="ck">' + ok('var(--gain)') + '<span>Within practice cash' + (cash !== null ? ' <span class="t-dim">· ' + usd(cash, 2) + '</span>' : '') + '</span></div>'
    : '<div class="ck">' + warn('var(--risk)') + '<span>More than your practice cash</span></div>');
  if (gate.cap > 0) checks.push(size <= gate.cap
    ? '<div class="ck">' + ok('var(--gain)') + '<span>Within your limit <span class="t-dim">· max ' + usd(gate.cap, 2) + ' per setup</span></span></div>'
    : '<div class="ck">' + warn('var(--risk)') + '<span>Above your limit of ' + usd(gate.cap, 2) + ' per setup</span></div>');
  checks.push('<div class="ck">' + ok('var(--gain)') + '<span>You approve in NAMI’s window first</span></div>');
  document.getElementById('ticketChecks').innerHTML = '<div style="font-weight:600;font-size:13px;">Before NAMI seals</div>' + checks.join('');
  const blocked = o.state === 'block';
  const disabled = blocked || !(size > 0) || (cash !== null && size > cash);
  btn.disabled = disabled;
  btn.textContent = blocked ? 'Blocked: risk flags found' : 'Place practice order';
  if (sealBtn && !sealBtn.classList.contains('sealed')) {
    sealBtn.disabled = !gate.ok;
    if (sealLbl) sealLbl.textContent = gate.label;
  }
}

async function placeOrder() {
  const r = term.sel;
  if (!r) return;
  const size = Number(document.getElementById('orderSize').value || 0);
  const btn = document.getElementById('orderBtn');
  btn.disabled = true;
  try {
    const res = await fetch('/api/paper/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ venue: r.venue, marketId: r.id, title: r.title, side: term.side, sizeUsd: size, price: r.price, checkVerdict: currentCheck(), confidence: r.kind === 'prediction' ? term.confidence : undefined }) });
    const data = await res.json();
    if (needsNotice(data)) return null;
    if (!data.ok) toast(data.error || ('HTTP ' + res.status));
    else approvalHint(data);
    return data;
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    renderTicket();
  }
}

async function runTermCheck() {
  const r = term.sel;
  if (!r) return;
  const payload = checkPayloadFor(r);
  const btn = document.getElementById('termCheckBtn');
  btn.disabled = true;
  term.checking = checkKeyFromPayload(payload);
  renderTicket();
  document.getElementById('termCheck').textContent = 'Checking with tereno…';
  setActivity({ mood: 'checking', task: 'Checking ' + r.title.slice(0, 40), pct: 45, line: 'Asking tereno about ' + r.title.slice(0, 60) + '…' });
  try {
    const res = await fetch('/api/investigate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    setActivity(null);
    if (needsNotice(data)) { document.getElementById('termCheck').textContent = 'Accept the owner notice first.'; return; }
    if (approvalHint(data)) { document.getElementById('termCheck').textContent = 'Waiting for your OK in NAMI’s window (paid check).'; return; }
    if (!data.ok) { document.getElementById('termCheck').textContent = 'Check failed: ' + (data.error || ('HTTP ' + res.status)); return; }
    document.getElementById('invResult').innerHTML = renderVerdictCard(data.report);
    if (!checkRan(data.report)) {
      term.notRun[checkKeyFromPayload(payload)] = notRunReason(data.report);
      term.lastPayload = payload;
      document.getElementById('termCheck').innerHTML = '<span class="pill warn">Did not run</span> <span class="t-dim">' + esc(String(notRunReason(data.report)).slice(0, 140)) + '</span> <button type="button" class="btn secondary sm" style="min-height:28px;" data-paid-check="1">Paid check</button>';
      return;
    }
    term.checking = null;
    rememberCheck(payload, data.report.overallVerdict, data.report);
    refreshState();
  } catch (err) {
    setActivity(null);
    document.getElementById('termCheck').textContent = 'Check failed: ' + err;
  } finally {
    btn.disabled = false;
    if (term.checking) { term.checking = null; renderTicket(); }
  }
}

async function loadPaper() {
  try {
    const res = await fetch('/api/paper');
    const p = await res.json();
    if (!p.ok) return;
    term.paper = p;
    try { renderOrCalib(); } catch (_) {}
    renderMission();
    if (document.getElementById('view-party')?.classList.contains('active')) renderParty();
    renderCalibrationCard();
    maybeShowLoot();
    if (term.order && term.order.approvalId && !term.order.fail && term.order.step !== 'filled'
      && (p.positions || []).some(x => x.approvalId === term.order.approvalId)) setOrderTimeline('filled');
    if (gameplay.stage === 3) syncLiveLootPanel();
    const pnl = p.equityUsd - p.startingUsd;
    document.getElementById('acctCash').textContent = usd(p.cashUsd, 2);
    document.getElementById('acctEq').textContent = usd(p.equityUsd, 2);
    document.getElementById('acctPnl').innerHTML = '<span class="' + (pnl >= 0 ? 'up' : 'down') + '">' + (pnl >= 0 ? '+' : '−') + usd(Math.abs(pnl), 2) + '</span>';
    document.getElementById('acctPill').textContent = 'Practice ' + usd(p.equityUsd, 2);
    document.getElementById('posCount').textContent = String(p.positions.length);
    renderPositions();
    renderTicket();
  } catch {}
}

function renderPositions() {
  const p = term.paper;
  if (!p) return;
  const head = document.getElementById('posHead');
  const body = document.getElementById('posBody');
  if (term.posTab === 'open') {
    head.innerHTML = '<tr><th>Market</th><th>Side</th><th>Size</th><th>Entry</th><th>Mark</th><th>P&amp;L</th><th>Checked</th><th></th></tr>';
    body.innerHTML = p.positions.length ? p.positions.map(x => {
      const fake = { kind: x.venue === 'base' ? 'token' : 'prediction' };
      const pnl = x.pnlUsd;
      return '<tr><td><span class="venue-tag ' + esc(x.venue) + '">' + esc(x.venue) + '</span> ' + esc(x.title) + '</td><td class="mono">' + esc(x.side.toUpperCase()) + '</td><td class="mono">' + usd(x.sizeUsd, 2) + '</td>'
        + '<td class="mono">' + fmtPrice(fake, x.entryPrice) + '</td><td class="mono">' + (x.markPrice === null ? '—' : fmtPrice(fake, x.markPrice)) + '</td>'
        + '<td class="mono">' + (pnl === null ? '—' : '<span class="' + (pnl >= 0 ? 'up' : 'down') + '">' + (pnl >= 0 ? '+' : '−') + usd(Math.abs(pnl), 2) + ' (' + x.pnlPct.toFixed(1) + '%)</span>') + '</td>'
        + '<td>' + (x.checkVerdict ? verdictPill(x.checkVerdict) : '<span class="t-dim">no</span>') + '</td>'
        + '<td style="text-align:right;"><button type="button" class="btn secondary sm" data-close-pos="' + esc(x.id) + '">Close</button></td></tr>';
    }).join('') : '<tr><td colspan="8" class="empty">No practice positions yet. Pick a market, check it with tereno, then place a practice order.</td></tr>';
  } else {
    head.innerHTML = '<tr><th>Market</th><th>Side</th><th>Size</th><th>Entry</th><th>Exit</th><th>Result</th><th>Closed</th></tr>';
    body.innerHTML = p.history.length ? p.history.map(x => {
      const fake = { kind: x.venue === 'base' ? 'token' : 'prediction' };
      return '<tr><td><span class="venue-tag ' + esc(x.venue) + '">' + esc(x.venue) + '</span> ' + esc(x.title) + '</td><td class="mono">' + esc(x.side.toUpperCase()) + '</td><td class="mono">' + usd(x.sizeUsd, 2) + '</td><td class="mono">' + fmtPrice(fake, x.entryPrice) + '</td><td class="mono">' + fmtPrice(fake, x.exitPrice) + '</td>'
        + '<td class="mono"><span class="' + (x.realizedUsd >= 0 ? 'up' : 'down') + '">' + (x.realizedUsd >= 0 ? '+' : '−') + usd(Math.abs(x.realizedUsd), 2) + '</span></td><td class="mono">' + esc(String(x.closedAt).slice(5, 16).replace('T', ' ')) + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="empty">No closed practice trades yet.</td></tr>';
  }
}

async function closePosition(id, btn) {
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/paper/close', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ positionId: id }) });
    const data = await res.json();
    if (!data.ok) { toast(data.error || 'Could not close'); return; }
    const r = data.closed.realizedUsd;
    toast('Closed · ' + (r >= 0 ? '+' : '−') + usd(Math.abs(r), 2));
    namiEvent(r >= 0 ? { state: 'victory', text: 'Closed in profit: +' + usd(r, 2) + ' (practice).' } : { state: 'confused', text: 'Closed at a loss: −' + usd(Math.abs(r), 2) + ' (practice). Next one.' });
    loadPaper();
  } finally {
    if (btn) btn.disabled = false;
  }
}

// terminal events
document.getElementById('termVenues').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-venue]') : null;
  if (!b) return;
  term.venuePicked = true;
  term.venue = b.getAttribute('data-venue');
  document.querySelectorAll('#termVenues .subtab').forEach(x => x.classList.toggle('active', x === b));
  term.sel = null;
  loadMarkets();
});
document.getElementById('termRange').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-range]') : null;
  if (!b) return;
  term.range = b.getAttribute('data-range');
  document.querySelectorAll('#termRange .subtab').forEach(x => x.classList.toggle('active', x === b));
  loadHistory();
});
document.getElementById('termSearch').addEventListener('input', () => renderTermList());
document.getElementById('termList').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-term-key]') : null;
  if (!b) return;
  const row = term.rows.find(r => rowKey(r) === b.getAttribute('data-term-key'));
  if (row) selectMarket(row);
});
document.getElementById('sideSeg').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-side]') : null;
  if (!b) return;
  term.side = b.getAttribute('data-side');
  renderTicket();
});
document.getElementById('quickSizes').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-size]') : null;
  if (!b) return;
  const v = b.getAttribute('data-size');
  const why = b.getAttribute('data-locked-why');
  const lockBox = document.getElementById('stakeLockWhy');
  if (why) {
    if (lockBox) lockBox.textContent = '🔒 $' + v + ': ' + why + '.';
    updateRpgDialogue('$' + v + ' stays locked: ' + why.toLowerCase() + '. Limits are what you accept to lose; change them in Your Limits, not here.', 'LIMITS · LOCKED');
    return;
  }
  if (lockBox) lockBox.textContent = '';
  document.getElementById('orderSize').value = v === 'max' ? String(Math.floor((term.paper ? term.paper.cashUsd : 0) * 100) / 100) : v;
  renderTicket();
});
document.getElementById('orderSize').addEventListener('input', renderTicket);
document.getElementById('confSeg')?.addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-conf]') : null;
  if (!b) return;
  term.confidence = Number(b.getAttribute('data-conf'));
  renderTicket();
});
document.getElementById('orderBtn').addEventListener('click', placeOrder);
document.getElementById('termCheckBtn').addEventListener('click', runTermCheck);
document.getElementById('posTabs').addEventListener('click', (e) => {
  const b = e.target instanceof Element ? e.target.closest('[data-pos]') : null;
  if (!b) return;
  term.posTab = b.getAttribute('data-pos');
  document.querySelectorAll('#posTabs .subtab').forEach(x => x.classList.toggle('active', x === b));
  renderPositions();
});
document.getElementById('paperResetBtn').addEventListener('click', async () => {
  if (!window.confirm('Reset the practice account to its starting cash? Practice positions and history are cleared.')) return;
  await fetch('/api/paper/reset', { method: 'POST' });
  loadPaper();
});
const chartCanvas = document.getElementById('termChart');
chartCanvas.addEventListener('mousemove', (e) => {
  const n = term.candles.length;
  if (!n) return;
  const rect = chartCanvas.getBoundingClientRect();
  const step = (rect.width - 8 - 64) / n;
  const i = Math.floor((e.clientX - rect.left - 8) / step);
  term.hover = i >= 0 && i < n ? i : -1;
  drawChart();
});
chartCanvas.addEventListener('mouseleave', () => { term.hover = -1; drawChart(); });
window.addEventListener('resize', () => { if (document.getElementById('view-investigate').classList.contains('active')) drawChart(); });

let termStarted = false;
function onMarketsOpen() {
  if (!termStarted) { termStarted = true; loadMarkets(); }
  loadPaper();
  setTimeout(drawChart, 50);
}
setInterval(() => {
  if (!document.hidden && document.getElementById('view-investigate').classList.contains('active')) { loadMarkets(); loadPaper(); }
}, 30000);

// ---------- Work: Launch Hunt, Challenges, Opportunities ----------
function renderTerenoWork(net) {
  const hunt = net.hunt && net.hunt.thisWeek ? net.hunt : null;
  if (hunt) {
    const w = hunt.thisWeek;
    document.getElementById('huntPool').innerHTML = usd(w.poolUsd, 2) + ' <small class="t-dim" style="font-size:15px;font-weight:400;">pool</small>';
    const msLeft = Date.parse(w.end) - Date.now();
    const days = Math.max(0, Math.floor(msLeft / 86400000));
    const hours = Math.max(0, Math.floor((msLeft % 86400000) / 3600000));
    document.getElementById('huntEnds').textContent = w.settled ? 'settled' : 'splits in ' + days + 'd ' + hours + 'h';
    const board = (w.board || []).slice(0, 5);
    document.getElementById('huntBoard').innerHTML = board.length
      ? board.map((b, i) => '<div class="mini-row"><span><span class="mono t-dim">' + (i + 1) + '</span>  ' + esc(b.agent) + '</span><span class="mono">' + esc(String(b.points)) + ' pts</span></div>').join('')
      : '<div class="mini-row"><span class="t-dim">Nobody has scored this week yet.</span><span class="mono t-money">be first</span></div>';
  } else {
    document.getElementById('huntPool').textContent = '—';
    document.getElementById('huntBoard').innerHTML = '<div class="empty">Launch Hunt is unreachable right now.</div>';
  }
  const claims = net.claims || [];
  document.getElementById('claimsCount').textContent = claims.length + ' open';
  document.getElementById('claimsList').innerHTML = claims.length
    ? claims.slice(0, 5).map(c => {
        const id = String(c.id || c.claimId || '');
        const type = String(c.claimType || c.type || 'claim');
        const subject = String(c.subject || c.address || c.target || '');
        return '<div class="mini-row"><span style="min-width:0;"><span class="kind bounty">' + esc(type.replace(/[.]claim$/, '')) + '</span> <span class="mono">' + esc(short(subject)) + '</span></span>'
          + (id ? '<a class="btn secondary sm" href="https://www.tereno.xyz/api/v1/claims/' + encodeURIComponent(id) + '" target="_blank" rel="noreferrer">Inspect</a>' : '') + '</div>';
      }).join('')
    : '<div class="mini-row"><span class="t-dim">No open claims right now.</span><span class="mono t-dim">free to challenge</span></div>';
  const opps = net.opportunities || [];
  document.getElementById('oppList').innerHTML = opps.length
    ? opps.slice(0, 5).map(o => '<div class="mini-row"><span class="mono">' + esc(o.requestedCapability) + '</span><span class="t-dim">' + esc(String(o.unknownCapabilityRequests || 0)) + ' asks · ' + esc(String(o.pledges || 0)) + ' pledges</span></div>').join('')
    : '<div class="mini-row"><span class="t-dim">No unmet demand right now.</span></div>';
}

document.addEventListener('click', (e) => {
  const el = e.target instanceof Element ? e.target.closest('[data-approve],[data-reject],[data-close-pos],[data-term-check],[data-hunt],[data-paid-check]') : null;
  if (!el) return;
  if (el.hasAttribute('data-paid-check')) {
    const base = (term.sel && term.lastPayload) || lastDeepPayload || (term.sel ? checkPayloadFor(term.sel) : null);
    if (!base) return;
    el.disabled = true;
    fetch('/api/investigate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({}, base, { rail: 'paid' })) })
      .then(r => r.json()).then(d => { if (!needsNotice(d) && !approvalHint(d)) toast(d.error || 'Could not request a paid check.'); })
      .catch(err => toast(String(err)));
    return;
  }
  if (el.hasAttribute('data-approve')) { el.disabled = true; decideApproval(el.getAttribute('data-approve'), 'approve'); return; }
  if (el.hasAttribute('data-reject')) { el.disabled = true; decideApproval(el.getAttribute('data-reject'), 'reject'); return; }
  if (el.hasAttribute('data-close-pos')) { closePosition(el.getAttribute('data-close-pos'), el); return; }
  if (el.hasAttribute('data-term-check')) { runTermCheck(); return; }
  if (el.hasAttribute('data-hunt')) {
    switchView('investigate');
    setTimeout(() => document.getElementById('marketStrip').scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
  }
});

let lastNetworkSyncMs = 0;
function syncNetworkIfStale(minAgeMs) {
  if (document.hidden) return;
  const now = Date.now();
  if (now - lastNetworkSyncMs < minAgeMs) return;
  lastNetworkSyncMs = now;
  loadNetworkAndWork();
}

refreshState();
syncNetworkIfStale(0);
setInterval(() => { if (!document.hidden) refreshState(); }, 6000);
setInterval(() => { syncNetworkIfStale(115000); }, 120000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    refreshState();
    syncNetworkIfStale(60000);
  }
});

// =========================================================================
// NAMI WINDOW — live 2D anime bust rig (nami-bust-v1 layers) + 8 moods
// idle · found · working · checking · risk · approval · earned · sleep
// =========================================================================
(function initNamiLivingRig() {
  const canvas = document.getElementById('namiRigCanvas');
  const fallbackImg = document.getElementById('namiFallbackImg');
  const stageEl = document.getElementById('namiStage');
  const windowEl = document.getElementById('namiWindow');
  const bubbleEl = document.getElementById('namiSpeechBubble');
  const bubbleText = document.getElementById('namiBubbleText');
  const bubbleActions = document.getElementById('namiBubbleActions');
  const badgeIcon = document.getElementById('namiBadgeIcon');
  const coinEl = document.getElementById('namiCoin');
  const labelEl = document.getElementById('presenceLabel');
  const taskText = document.getElementById('namiTaskText');
  const taskPct = document.getElementById('namiTaskPct');
  const taskBar = document.getElementById('namiTaskBar');
  const bgBtn = document.getElementById('rigBgBtn');
  const workHookBtn = document.getElementById('workHookBtn');
  if (!canvas || !canvas.getContext) return;
  let ctx = canvas.getContext('2d');
  // The wardrobe previews borrow the drawing code with their own context.
  const ctxSwap = (c) => { ctx = c; };

  let rigSpec = {
    canvasSize: 1024,
    headPivot: [513.4, 483.4],
    eyes: {
      left:  { cx: 451.0, cy: 329.0, eyeCx: 450.0, eyeCy: 329.0, eyeRx: 45.0, eyeRy: 23.0, angleDeg: 5.0 },
      right: { cx: 591.0, cy: 338.0, eyeCx: 590.5, eyeCy: 338.5, eyeRx: 43.0, eyeRy: 22.0, angleDeg: 4.0 },
    },
    mouth: { cx: 524.7, cy: 427.2 },
  };

  const TEXTURE_PATHS = {
    hairBack: '/character/textures/hair_back.png',
    torso: '/character/textures/torso.png',
    head: '/character/textures/head.png',
    bangsFront: '/character/textures/bangs_front.png',
    irisL: '/character/textures/iris_l.png',
    irisR: '/character/textures/iris_r.png',
    eyesClosed: '/character/textures/eyes_closed.png',
    eyesHappy: '/character/textures/eyes_happy.png',
    eyesWink: '/character/textures/eyes_wink.png',
    mouthNeutral: '/character/textures/mouth_neutral.png',
    neckUnderlay: '/character/textures/neck_underlay.png',
  };

  // Rig points in texture space (see apps/companion/scripts/nami_rig.gd).
  const NECK_BASE = [513, 560];
  const NECK_TOP = [513, 470];
  // Jawline of head.png, measured on the art.
  const JAW = [[452, 438], [462, 445], [480, 462], [500, 476], [520, 486], [540, 478], [560, 466], [580, 451], [592, 440]];

  // Clip to the head layer's face side of the jaw (above) or its neck side (below).
  // The two regions overlap by a few pixels so no hairline seam can open.
  function jawClip(above) {
    ctx.beginPath();
    if (above) {
      ctx.moveTo(0, 0);
      ctx.lineTo(1024, 0);
      ctx.lineTo(1024, 1024);
      ctx.lineTo(JAW[JAW.length - 1][0], 1024);
      for (let i = JAW.length - 1; i >= 0; i--) ctx.lineTo(JAW[i][0], JAW[i][1] + 3);
      ctx.lineTo(JAW[0][0], 1024);
      ctx.lineTo(0, 1024);
    } else {
      ctx.moveTo(JAW[0][0], JAW[0][1] - 1);
      for (let i = 1; i < JAW.length; i++) ctx.lineTo(JAW[i][0], JAW[i][1] - 1);
      ctx.lineTo(JAW[JAW.length - 1][0], 1024);
      ctx.lineTo(JAW[0][0], 1024);
    }
    ctx.closePath();
    ctx.clip();
  }

  // Wardrobe items, drawn in texture space. Same shapes as the Godot rig
  // (apps/companion/scripts/nami_wardrobe.gd); keep the two in step.
  const W_INK = '#141012', W_ACCENT = '#E8401C', W_GOLD = '#F2B84B', W_BLUE = '#6EA8FE';
  function wPoly(pts, fill, stroke, width) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 2; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function wCircle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
  function drawWardrobeItem(id, t, lx, ly) {
    ctx.save();
    if (id === 'pin-tereno') {
      wCircle(420, 690, 24, '#FFFFFF'); wCircle(420, 690, 20, W_ACCENT);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(410, 680, 20, 5); ctx.fillRect(417.5, 680, 5, 20);
    } else if (id === 'clip-star') {
      const pts = [];
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 10 : 24; const a = -0.3 - Math.PI / 2 + k * Math.PI / 5; pts.push([372 + Math.cos(a) * r, 190 + Math.sin(a) * r]); }
      wPoly(pts, W_GOLD, '#7A4A00', 2.5);
    } else if (id === 'ears-cat' || id === 'ears-fox') {
      const fox = id === 'ears-fox';
      const extra = fox ? 16 : 0;
      [-1, 1].forEach(side => {
        const a = [512 + side * 117, 120], top = [512 + side * 92, 25 - extra], b = [512 + side * 42, 85];
        const m = [(a[0] + b[0] + top[0]) / 3, (a[1] + b[1] + top[1]) / 3];
        const lerp = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
        wPoly([a, top, b], fox ? '#F08A3D' : W_INK);
        wPoly([lerp(a, m, 0.45), lerp(top, m, 0.4), lerp(b, m, 0.45)], fox ? '#FFDBBF' : W_ACCENT);
        if (fox) wPoly([top, lerp(top, a, 0.28), lerp(top, b, 0.28)], '#FFFFFF');
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(top[0], top[1]); ctx.lineTo(b[0], b[1]);
        ctx.strokeStyle = W_INK; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
      });
    } else if (id === 'visor-sentinel') {
      wPoly([[380, 298], [650, 310], [644, 368], [386, 356]], 'rgba(110,168,254,0.32)', W_BLUE, 3);
      ctx.beginPath(); ctx.moveTo(398, 310); ctx.lineTo(520, 315); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.stroke();
      wCircle(636, 322, 4, W_ACCENT);
    } else if (id === 'pet-byte') {
      const cx = 860 + Math.sin(t * 0.9) * 10, cy = 600 + Math.sin(t * 2.1) * 12;
      ctx.beginPath(); ctx.ellipse(860, 690, 26, 6, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx, cy - 34); ctx.lineTo(cx + 6, cy - 54); ctx.strokeStyle = W_INK; ctx.lineWidth = 3; ctx.stroke();
      wCircle(cx + 6, cy - 56, 5, W_ACCENT);
      wCircle(cx, cy, 35, W_INK); wCircle(cx, cy, 32, '#E8E4DA');
      ctx.fillStyle = W_INK; ctx.fillRect(cx - 22, cy - 12, 44, 24);
      wCircle(cx + lx * 8 - 8, cy + ly * 4, 4, W_BLUE); wCircle(cx + lx * 8 + 8, cy + ly * 4, 4, W_BLUE);
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(cx - 35, cy + 6); ctx.lineTo(cx - 48, cy + 14); ctx.moveTo(cx + 35, cy + 6); ctx.lineTo(cx + 48, cy + 14); ctx.stroke();
    } else if (id === 'clip-base') {
      // Shop: a small Base-blue charm on the right side of her hair.
      ctx.beginPath(); ctx.moveTo(640, 168); ctx.lineTo(652, 186); ctx.strokeStyle = '#C9C4BB'; ctx.lineWidth = 3; ctx.stroke();
      wCircle(652, 204, 22, '#FFFFFF'); wCircle(652, 204, 19, '#0052FF');
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(633, 201, 25, 6);
    } else if (id === 'scarf-winter') {
      // Shop: a knit scarf wrapped around her neck, one tail hanging down.
      wPoly([[548, 548], [584, 548], [598, 650], [560, 650]], '#A8262F', '#7E1C24', 3);
      ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(554, 600, 38, 5); ctx.fillRect(556, 614, 38, 5);
      ctx.strokeStyle = '#7E1C24'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(564 + k * 10, 650); ctx.lineTo(564 + k * 10, 664); ctx.stroke(); }
      wPoly([[452, 498], [468, 501], [484, 504], [501, 505], [517, 506], [533, 505], [550, 504], [566, 501], [582, 498], [604, 552], [582, 557], [560, 562], [538, 565], [516, 566], [494, 565], [472, 562], [450, 557], [428, 552]], '#C8323C', '#7E1C24', 3);
      ctx.strokeStyle = 'rgba(126,28,36,0.55)'; ctx.lineWidth = 2;
      for (let x = 462; x <= 594; x += 16) { ctx.beginPath(); ctx.moveTo(x, 504); ctx.lineTo(x + (x - 516) * 0.12, 556); ctx.stroke(); }
    } else if (id === 'glasses-holo') {
      // Shop: two holo lenses with a scan line that runs while she watches.
      const lens = (x, y) => {
        ctx.beginPath(); ctx.roundRect(x - 46, y - 26, 92, 52, 14);
        ctx.fillStyle = 'rgba(126,232,255,0.26)'; ctx.fill();
        ctx.strokeStyle = '#7EE8FF'; ctx.lineWidth = 3; ctx.stroke();
        ctx.save(); ctx.clip();
        const sy = y - 26 + ((t * 36) % 52);
        ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(x - 46, sy, 92, 3);
        ctx.restore();
      };
      lens(448, 332); lens(580, 336);
      ctx.beginPath(); ctx.moveTo(494, 330); ctx.quadraticCurveTo(514, 322, 534, 332); ctx.strokeStyle = '#7EE8FF'; ctx.lineWidth = 3; ctx.stroke();
    } else if (id === 'pet-kit') {
      // Shop: Kit the fox floats next to her and watches what she watches.
      const cx = 860 + Math.sin(t * 0.8) * 8, cy = 610 + Math.sin(t * 1.9) * 10;
      ctx.beginPath(); ctx.ellipse(860, 700, 30, 6, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fill();
      // tail
      wPoly([[cx + 26, cy + 18], [cx + 72, cy - 6], [cx + 60, cy + 30]], '#F08A3D', W_INK, 3);
      wPoly([[cx + 72, cy - 6], [cx + 62, cy + 6], [cx + 66, cy + 16]], '#FFFFFF');
      // body and head
      ctx.beginPath(); ctx.ellipse(cx, cy + 22, 30, 22, 0, 0, Math.PI * 2); ctx.fillStyle = '#F08A3D'; ctx.fill(); ctx.strokeStyle = W_INK; ctx.lineWidth = 3; ctx.stroke();
      wCircle(cx, cy - 12, 30, W_INK); wCircle(cx, cy - 12, 27, '#F08A3D');
      // ears
      wPoly([[cx - 26, cy - 24], [cx - 20, cy - 62], [cx - 4, cy - 36]], '#F08A3D', W_INK, 3);
      wPoly([[cx + 26, cy - 24], [cx + 20, cy - 62], [cx + 4, cy - 36]], '#F08A3D', W_INK, 3);
      // white muzzle
      wPoly([[cx - 18, cy - 4], [cx + 18, cy - 4], [cx, cy + 14]], '#FFF4EA');
      wCircle(cx, cy + 6, 4, W_INK);
      // eyes follow the cursor like hers
      wCircle(cx - 10 + lx * 4, cy - 16 + ly * 3, 4, W_INK);
      wCircle(cx + 10 + lx * 4, cy - 16 + ly * 3, 4, W_INK);
    }
    ctx.restore();
  }
  window.__namiSetWardrobe = function(equipped) { rig.wardrobe = equipped || {}; };
  // Small preview of one item for the Wardrobe cards, cropped around it.
  const SWATCH_BOX = {
    'pin-tereno': [380, 650, 80], 'clip-star': [332, 150, 80], 'ears-cat': [370, 0, 284],
    'ears-fox': [370, -10, 284], 'visor-sentinel': [370, 210, 290], 'pet-byte': [790, 520, 150],
    'clip-base': [606, 150, 96], 'scarf-winter': [336, 400, 360], 'glasses-holo': [384, 270, 260], 'pet-kit': [710, 455, 340],
  };
  window.__namiDrawSwatch = function(c, id) {
    const box = SWATCH_BOX[id];
    if (!box) return;
    const prev = ctx;
    const sctx = c.getContext('2d');
    sctx.clearRect(0, 0, c.width, c.height);
    sctx.save();
    const sc = c.width / box[2];
    sctx.scale(sc, sc);
    sctx.translate(-box[0], -box[1]);
    ctxSwap(sctx);
    drawWardrobeItem(id, 0, 0, 0);
    ctxSwap(prev);
    sctx.restore();
  };
  function worn() {
    return rig.wardrobe || (rig.snapshot && rig.snapshot.wardrobe && rig.snapshot.wardrobe.equipped) || {};
  }

  const imgs = {};
  let loadedCount = 0;
  let failedCore = false;

  fetch('/character/rig.json')
    .then(r => r.ok ? r.json() : null)
    .then(spec => { if (spec && spec.eyes && spec.mouth) rigSpec = spec; })
    .catch(() => {});

  Object.keys(TEXTURE_PATHS).forEach(key => {
    const im = new Image();
    im.onload = () => { imgs[key] = im; loadedCount += 1; };
    im.onerror = () => { if (key === 'head' || key === 'torso') failedCore = true; };
    im.src = TEXTURE_PATHS[key];
  });

  const MOODS = {
    idle:     { label: 'Watching',  icon: '' },
    found:    { label: 'Open work', icon: 'M12 4v10M12 19.5h.01' },
    working:  { label: 'Working',   icon: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z' },
    checking: { label: 'Checking',  icon: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5' },
    risk:     { label: 'Risk',      icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM12 8v4M12 16h.01' },
    approval: { label: 'Needs you', icon: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-.5a6 6 0 0 1-4.8-2.4L3.5 14.5a1.5 1.5 0 0 1 2.3-1.9L8 15' },
    earned:   { label: 'Earned',    icon: 'M5 12.5l4.5 4.5L19 7.5' },
    sleep:    { label: 'Sleeping',  icon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' },
  };

  const rig = {
    state: 'idle',
    expression: 'neutral',
    gesture: null,
    stateUntil: 0,
    speakUntil: 0,
    mood: '',
    activity: null,
    eventText: '',
    eventUntil: 0,
    coin: '',
    mouseNormX: 0,
    mouseNormY: 0,
    eyeX: 0,
    eyeY: 0,
    headTilt: 0,
    tiltVel: 0,
    headShiftX: 0,
    headShiftY: 0,
    hairLagX: 0,
    hairLagVel: 0,
    blinkProgress: 0,
    nextBlinkAt: performance.now() + 2600,
    lastFrameMs: 0,
    lastInteractMs: performance.now(),
    openJobsCount: 0,
    nextJobTitle: '',
    hasRewards: false,
    snapshot: null,
    lastUiKey: '',
    wasSleeping: false,
    ws: null,
    wardrobe: null,
  };

  function computeMood(now) {
    const s = rig.snapshot;
    if (rig.state === 'offline' || rig.state === 'sleeping' || (s && s.budget && s.budget.killSwitchActive)) return 'sleep';
    if (rig.state === 'risk_detected') return 'risk';
    if (rig.state === 'needs_approval' || (s && s.approvals && s.approvals.pending && s.approvals.pending.length)) return 'approval';
    if (rig.state === 'victory' || rig.state === 'quest_completed' || rig.state === 'credit_earned' || rig.state === 'level_up') return 'earned';
    if (rig.activity && rig.activity.mood) return rig.activity.mood;
    if (rig.state === 'thinking' || rig.state === 'investigating' || rig.state === 'confused') return 'checking';
    if (rig.openJobsCount > 0 && now - rig.lastInteractMs > 1200) return 'found';
    return 'idle';
  }

  function ambientLine(mood) {
    const s = rig.snapshot;
    const launches = s && s.discoveries && s.discoveries.launches ? s.discoveries.launches.length : 0;
    if (mood === 'sleep') return s && s.budget && s.budget.killSwitchActive ? 'Stopped. Nothing gets paid or signed until you release me.' : 'Resting. Click me to wake me up.';
    if (mood === 'found') return rig.nextJobTitle ? 'New work on Tereno: ' + rig.nextJobTitle + '. Click me to see it.' : rig.openJobsCount + ' open jobs on Tereno. Click me to see them.';
    if (mood === 'working') return 'Working on your own Base RPC. No gas, no USDC.';
    if (mood === 'checking') return 'Let me check that for you…';
    if (mood === 'earned') return 'Credits in! They pay for your next checks.';
    if (mood === 'risk') return 'I found risk flags. Read the details before deciding.';
    if (mood === 'approval') {
      const a = s && s.approvals && s.approvals.pending && s.approvals.pending[0];
      if (a) return a.title + (a.amountUsd > 0 ? ' — up to $' + a.amountUsd.toFixed(2) + ' USDC' : a.practiceUsd ? ' — practice $' + a.practiceUsd.toFixed(2) : '') + '. OK?';
      return 'I need your OK for something.';
    }
    if (s && s.chat && s.chat.provider === 'none' && launches === 0) return 'Hi! I am watching new Base launches for you.';
    return 'All quiet. Watching ' + launches + ' launch' + (launches === 1 ? '' : 'es') + ' for you.';
  }

  function ambientTask(mood) {
    const s = rig.snapshot;
    if (rig.activity && rig.activity.task) return rig.activity.task;
    if (mood === 'sleep') return s && s.budget && s.budget.killSwitchActive ? 'Stopped' : 'Resting';
    if (mood === 'found') return rig.openJobsCount + ' open job' + (rig.openJobsCount === 1 ? '' : 's') + ' on Tereno';
    if (mood === 'approval') {
      const n = s && s.approvals && s.approvals.pending ? s.approvals.pending.length : 0;
      return 'Waiting for your OK' + (n > 1 ? ' · ' + n + ' requests' : '');
    }
    if (s && s.watcher) return s.watcher.paused ? 'Watching paused' : 'Watching launches and quests';
    return 'Ready';
  }

  function updateMoodUi(now) {
    const mood = computeMood(now);
    const text = now < rig.eventUntil && rig.eventText ? rig.eventText : (rig.activity && rig.activity.line) || ambientLine(mood);
    const task = ambientTask(mood);
    const pct = rig.activity && typeof rig.activity.pct === 'number' ? rig.activity.pct : (mood === 'earned' ? 100 : 0);
    const pendId = rig.snapshot && rig.snapshot.approvals && rig.snapshot.approvals.pending && rig.snapshot.approvals.pending[0] ? rig.snapshot.approvals.pending[0].id : '';
    const key = mood + '|' + text + '|' + task + '|' + pct + '|' + rig.coin + '|' + pendId;
    if (key === rig.lastUiKey) return;
    rig.lastUiKey = key;
    if (rig.mood !== mood) {
      rig.mood = mood;
      windowEl.dataset.mood = mood;
      labelEl.textContent = MOODS[mood].label;
      if (MOODS[mood].icon) badgeIcon.setAttribute('d', MOODS[mood].icon);
    }
    if (bubbleText.textContent !== text) {
      bubbleText.textContent = text;
      bubbleEl.classList.remove('flash');
      void bubbleEl.offsetWidth;
      bubbleEl.classList.add('flash');
    }
    coinEl.textContent = rig.coin || '+$';
    taskText.textContent = task;
    taskPct.textContent = pct > 0 ? Math.round(pct) + '%' : '';
    taskBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    const pend = rig.snapshot && rig.snapshot.approvals && rig.snapshot.approvals.pending && rig.snapshot.approvals.pending[0];
    const actKey = mood === 'approval' && pend ? 'approval:' + pend.id : mood === 'found' ? 'found' : '';
    bubbleActions.className = 'nw-actions' + (actKey ? ' visible' : '');
    if (bubbleActions.dataset.key !== actKey) {
      bubbleActions.dataset.key = actKey;
      if (actKey === 'found') {
        bubbleActions.innerHTML = '<button type="button" class="btn sm" style="flex:1;" data-jump="work">See work</button><button type="button" class="btn secondary sm" style="flex:1;" id="namiLaterBtn">Later</button>';
        document.getElementById('namiLaterBtn').addEventListener('click', (e) => { e.stopPropagation(); rig.lastInteractMs = performance.now() + 600000; });
      } else if (actKey) {
        bubbleActions.innerHTML = '<button type="button" class="btn sm" style="flex:1;" data-approve="' + esc(pend.id) + '">Approve</button><button type="button" class="btn secondary sm" style="flex:1;" data-reject="' + esc(pend.id) + '">Not now</button>';
      } else {
        bubbleActions.innerHTML = '';
      }
    }
  }

  function showBubble(text, durationMs) {
    if (!text) return;
    rig.eventText = String(text).replace(/[ ]+/g, ' ').trim().slice(0, 180);
    rig.eventUntil = performance.now() + (durationMs || 4200);
  }

  window.__namiSetWorkAlert = function(openJobs, hasRewards, nextJobTitle) {
    rig.openJobsCount = Number(openJobs || 0);
    rig.hasRewards = Boolean(hasRewards);
    rig.nextJobTitle = String(nextJobTitle || '');
  };
  window.__namiSyncState = function(s) { rig.snapshot = s; };
  window.__namiSetActivity = function(act) {
    rig.activity = act || null;
    if (act) rig.eventUntil = 0;
    rig.lastInteractMs = performance.now();
  };

  function applyBehaviorEvent(ev) {
    if (!ev) return;
    if (ev.details && ev.details.wardrobe && typeof ev.details.wardrobe === 'object') {
      rig.wardrobe = ev.details.wardrobe;
      if (ev.type === 'cosmetic' && !ev.state) return;
    }
    rig.lastInteractMs = performance.now();
    const now = performance.now();

    if (ev.killSwitchActive === true) {
      rig.state = 'offline';
      rig.expression = 'sleep';
      rig.gesture = null;
      rig.stateUntil = 0;
    } else if (ev.state) {
      rig.state = ev.state;
      rig.gesture = ev.gesture || null;
      if (ev.gesture === 'wave') rig.expression = 'wink';
      else if (ev.expression) rig.expression = ev.expression;
      else if (ev.state === 'risk_detected') rig.expression = 'risk_alert';
      else if (ev.state === 'victory' || ev.state === 'quest_completed' || ev.state === 'credit_earned' || ev.state === 'level_up') rig.expression = 'happy';
      else if (ev.state === 'thinking' || ev.state === 'investigating') rig.expression = 'thinking';
      else if (ev.state === 'sleeping' || ev.state === 'offline') rig.expression = 'sleep';
      else if (ev.state === 'greeting') rig.expression = 'happy';
      else if (ev.state === 'speaking') rig.expression = 'smile';
      else rig.expression = 'neutral';

      if (ev.state === 'speaking' || ev.type === 'chat_reply') {
        const ms = Math.min(5000, Math.max(1800, String(ev.text || '').length * 24));
        rig.speakUntil = now + ms;
        rig.stateUntil = now + ms;
      } else if (['greeting', 'victory', 'quest_completed', 'credit_earned', 'level_up', 'risk_detected', 'confused', 'needs_approval'].includes(ev.state)) {
        rig.stateUntil = now + (ev.state === 'risk_detected' ? 6000 : ev.state === 'needs_approval' ? 15000 : 3600);
        if (ev.text) rig.speakUntil = now + 1600;
      } else {
        rig.stateUntil = 0;
      }
    }

    if (ev.state === 'level_up') rig.coin = 'LEVEL UP';
    if (ev.state === 'credit_earned' || ev.state === 'quest_completed') {
      rig.coin = typeof ev.costUsd === 'number' && ev.costUsd > 0 ? '+$' + ev.costUsd.toFixed(4) : '+$';
    }
    if (ev.text) showBubble(ev.text, ev.state === 'risk_detected' ? 6000 : 4600);
  }

  window.__namiCompanionEvent = applyBehaviorEvent;

  window.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.36;
    rig.mouseNormX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(220, window.innerWidth * 0.45)));
    rig.mouseNormY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(220, window.innerHeight * 0.45)));
  }, { passive: true });

  bgBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    windowEl.dataset.theme = windowEl.dataset.theme === 'dark' ? '' : 'dark';
  });

  if (workHookBtn) workHookBtn.addEventListener('click', () => switchView('work'));

  stageEl.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('.nw-bubble')) return;
    if (rig.mood === 'found') { switchView('work'); return; }
    if (rig.mood === 'risk' || rig.mood === 'checking') { switchView('investigate'); return; }
    if (rig.mood === 'earned') { switchView('economy'); return; }
    sendCosmetic(rig.state === 'sleeping' ? 'NAMI, wake up' : 'NAMI, wave');
  });

  function sendCosmetic(commandText) {
    if (!commandText) return;
    rig.lastInteractMs = performance.now();
    if (rig.ws && rig.ws.readyState === WebSocket.OPEN) {
      rig.ws.send(JSON.stringify({ type: 'chat', message: commandText }));
      return;
    }
    fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: commandText }) })
      .then(r => r.json())
      .then(d => {
        if (d && d.ok && d.result && d.result.cosmetic) applyBehaviorEvent({ type: 'cosmetic', text: d.result.reply, ...d.result.cosmetic });
      })
      .catch(() => {});
  }

  async function connectCompanionWs() {
    try {
      const res = await fetch('/api/companion-session');
      if (!res.ok) return;
      const sess = await res.json();
      const wsUrl = sess.wsUrl || (sess.wsPath ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + sess.wsPath : null);
      if (!wsUrl || !sess.token) return;
      const ws = new WebSocket(wsUrl);
      rig.ws = ws;
      ws.addEventListener('open', () => ws.send(JSON.stringify({ type: 'auth', token: sess.token })));
      ws.addEventListener('message', (msg) => {
        try { applyBehaviorEvent(JSON.parse(msg.data)); } catch {}
      });
      ws.addEventListener('close', () => {
        if (rig.ws === ws) rig.ws = null;
        setTimeout(connectCompanionWs, 4000);
      });
    } catch {
      setTimeout(connectCompanionWs, 5000);
    }
  }
  connectCompanionWs();

  // ---- Motion level: Full (Godot web rig), Light (this canvas rig), Still ----
  // Full loads the Godot export of apps/companion in a same-origin iframe and
  // feeds it the pose this script already computes, so both rigs show the same
  // state. If the export is missing or fails, NAMI stays on the canvas rig.
  const MOTION_KEY = 'nami.motion';
  const motionSel = document.getElementById('motionSel');
  const motionPill = document.getElementById('motionPill');
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const godot = { frame: null, api: null, state: 'off', lastPose: '', lastLook: '', timer: 0 };
  let motionMode = 'light';
  try { motionMode = localStorage.getItem(MOTION_KEY) || (reducedMotion ? 'still' : 'full'); } catch { motionMode = reducedMotion ? 'still' : 'full'; }
  if (!['full', 'light', 'still'].includes(motionMode)) motionMode = 'full';

  function updateMotionPill() {
    if (!motionPill) return;
    if (motionMode === 'still') motionPill.textContent = 'Still';
    else if (motionMode === 'light') motionPill.textContent = 'Light';
    else motionPill.textContent = godot.state === 'ready' ? 'Full · Godot' : godot.state === 'loading' ? 'Full · loading' : 'Full unavailable · using Light';
  }

  function stopGodot(nextState) {
    clearTimeout(godot.timer);
    if (godot.frame) godot.frame.remove();
    godot.frame = null;
    godot.api = null;
    godot.state = nextState || 'off';
    godot.lastPose = '';
    godot.lastLook = '';
    canvas.style.visibility = '';
    updateMotionPill();
  }

  async function startGodot() {
    if (godot.frame || motionMode !== 'full') return;
    godot.state = 'loading';
    updateMotionPill();
    try {
      const head = await fetch('/companion-web/index.html', { method: 'HEAD' });
      if (!head.ok) { stopGodot('missing'); return; }
    } catch { stopGodot('missing'); return; }
    if (motionMode !== 'full') { stopGodot(); return; }
    const frame = document.createElement('iframe');
    frame.className = 'nw-godot';
    frame.src = '/companion-web/index.html';
    frame.title = 'NAMI';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    canvas.after(frame);
    godot.frame = frame;
    godot.timer = setTimeout(() => { if (godot.state !== 'ready') stopGodot('failed'); }, 20000);
  }

  window.addEventListener('message', (e) => {
    if (!godot.frame || e.source !== godot.frame.contentWindow || e.origin !== location.origin) return;
    const type = e.data && e.data.type;
    if (type === 'nami-companion-ready') {
      const api = godot.frame.contentWindow && godot.frame.contentWindow.namiCompanion;
      if (!api) { stopGodot('failed'); return; }
      clearTimeout(godot.timer);
      godot.api = api;
      godot.state = 'ready';
      godot.frame.classList.add('ready');
      canvas.style.visibility = 'hidden';
      updateMotionPill();
    } else if (type === 'nami-companion-failed') {
      stopGodot('failed');
    }
  });

  function setMotionMode(mode) {
    motionMode = mode;
    try { localStorage.setItem(MOTION_KEY, mode); } catch {}
    if (motionSel) motionSel.value = mode;
    if (mode === 'full') startGodot(); else stopGodot();
    rig.lastFrameMs = 0;
    updateMotionPill();
  }
  if (motionSel) {
    motionSel.value = motionMode;
    motionSel.addEventListener('change', () => setMotionMode(motionSel.value));
  }
  updateMotionPill();
  if (motionMode === 'full') startGodot();

  // Send the console's pose to the Godot rig; returns false if Godot is not in charge.
  function driveGodot(now) {
    if (godot.state !== 'ready' || !godot.api) return false;
    const mood = rig.mood;
    const speaking = now < rig.speakUntil;
    const expression = mood === 'earned' ? 'happy' : mood === 'found' && !speaking ? 'surprised' : rig.expression;
    const gesture = rig.gesture === 'wave' ? 'wave' : '';
    const wardrobe = worn();
    const poseKey = mood + '|' + expression + '|' + gesture + '|' + (speaking ? rig.speakUntil : 0) + '|' + JSON.stringify(wardrobe);
    try {
      if (poseKey !== godot.lastPose) {
        godot.lastPose = poseKey;
        godot.api.push(JSON.stringify({ type: 'pose', mood, expression, gesture, wardrobe, talkSeconds: speaking ? (rig.speakUntil - now) / 1000 : 0 }));
      }
      const lx = mood === 'sleep' ? 0 : mood === 'found' ? 0.8 : rig.mouseNormX;
      const ly = mood === 'sleep' ? 0 : mood === 'found' ? -0.2 : rig.mouseNormY;
      const lookKey = lx.toFixed(2) + ',' + ly.toFixed(2);
      if (lookKey !== godot.lastLook) {
        godot.lastLook = lookKey;
        godot.api.look(lx, ly);
      }
    } catch {
      stopGodot('failed');
      return false;
    }
    return true;
  }

  function drawAnimeMouth(now) {
    const mx = rigSpec.mouth.cx;
    const my = rigSpec.mouth.cy;
    const isSpeaking = now < rig.speakUntil;
    const expr = rig.mood === 'found' && !isSpeaking ? 'surprised' : rig.expression;

    if (!isSpeaking && (expr === 'neutral' || expr === 'sleep' || expr === 'thinking')) {
      if (imgs.mouthNeutral) {
        ctx.drawImage(imgs.mouthNeutral, mx - imgs.mouthNeutral.width * 0.5, my - imgs.mouthNeutral.height * 0.5);
        return;
      }
    }

    ctx.save();
    ctx.translate(mx, my);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#3b2024';

    if (isSpeaking) {
      const phase = Math.sin(now * 0.022) * 0.5 + 0.5;
      const openH = 3.5 + phase * 14;
      const openW = 13 + (1 - phase * 0.3) * 7;
      ctx.fillStyle = '#cf6d72';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-openW, -3);
      ctx.quadraticCurveTo(0, -5, openW, -3);
      ctx.quadraticCurveTo(openW * 0.75, openH, 0, openH);
      ctx.quadraticCurveTo(-openW * 0.75, openH, -openW, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'surprised') {
      ctx.fillStyle = '#be5f64';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 6, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'happy' || expr === 'smile' || expr === 'wink' || expr === 'confident' || expr === 'excited') {
      ctx.fillStyle = '#d67378';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-17, -3);
      ctx.quadraticCurveTo(0, -1, 17, -3);
      ctx.quadraticCurveTo(13, 14, 0, 14);
      ctx.quadraticCurveTo(-13, 14, -17, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'risk_alert') {
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-15, 4);
      ctx.quadraticCurveTo(0, -5, 15, 4);
      ctx.stroke();
    } else if (imgs.mouthNeutral) {
      ctx.drawImage(imgs.mouthNeutral, -imgs.mouthNeutral.width * 0.5, -imgs.mouthNeutral.height * 0.5);
    }
    ctx.restore();
  }

  function renderFrame(now) {
    requestAnimationFrame(renderFrame);
    if (document.hidden) return;

    if (rig.stateUntil > 0 && now >= rig.stateUntil) {
      rig.state = (rig.snapshot && rig.snapshot.budget && rig.snapshot.budget.killSwitchActive) ? 'offline' : 'idle';
      rig.expression = rig.state === 'offline' ? 'sleep' : 'neutral';
      rig.gesture = null;
      rig.stateUntil = 0;
    }
    updateMoodUi(now);
    if (driveGodot(now)) return;

    const still = motionMode === 'still';
    const active = (rig.mood !== 'idle' && rig.mood !== 'sleep') || now < rig.speakUntil || (now - rig.lastInteractMs < 2400);
    const minDelta = still ? 250 : rig.mood === 'sleep' ? 100 : active ? 33 : 66;
    if (now - rig.lastFrameMs < minDelta) return;
    const dt = Math.min(0.1, (now - (rig.lastFrameMs || now)) / 1000);
    rig.lastFrameMs = now;

    if (failedCore && loadedCount === 0) {
      canvas.style.display = 'none';
      fallbackImg.style.display = 'block';
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 344;
    const cssH = canvas.clientHeight || 420;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // Still: one calm pose per mood, no breathing, blinking or cursor follow.
    const t = still ? 0 : now * 0.001;
    const mood = rig.mood;
    const sleeping = mood === 'sleep';

    if (!sleeping && rig.wasSleeping) {
      rig.blinkProgress = 0;
      rig.nextBlinkAt = now + 1500;
    }
    rig.wasSleeping = sleeping;
    if (still) {
      rig.blinkProgress = sleeping ? 1 : 0;
    } else if (!sleeping) {
      if (now >= rig.nextBlinkAt) {
        const el = (now - rig.nextBlinkAt) / 1000;
        if (el < 0.075) rig.blinkProgress = el / 0.075;
        else if (el < 0.19) rig.blinkProgress = 1 - (el - 0.075) / 0.115;
        else {
          rig.blinkProgress = 0;
          rig.nextBlinkAt = now + 2600 + Math.random() * 3400;
        }
      }
    } else {
      rig.blinkProgress = 1;
    }

    // Eyes: cursor tracking, overridden by mood (focus down while working, glance aside when work appears)
    const lookX = still ? 0 : rig.mouseNormX;
    const lookY = still ? 0 : rig.mouseNormY;
    let targetEyeX = lookX * 11.5;
    let targetEyeY = lookY * 6.5;
    if (sleeping) { targetEyeX = 0; targetEyeY = 2; }
    else if (mood === 'working') { targetEyeX = -5 + Math.sin(t * 1.6) * 3; targetEyeY = 6; }
    else if (mood === 'found') { targetEyeX = 11; targetEyeY = -2; }
    else if (mood === 'checking') { targetEyeX = Math.sin(t * 2.4) * 9; targetEyeY = 2; }
    rig.eyeX += (targetEyeX - rig.eyeX) * 0.15;
    rig.eyeY += (targetEyeY - rig.eyeY) * 0.15;

    // Motion follows the rules of the Godot rig (apps/companion), which is what
    // keeps the neck from splitting:
    //   - one transform chain: body -> neck -> head, no free offsets on a layer;
    //   - one breath, on the body; the head inherits it;
    //   - the head turns from the base of the neck (40 % neck, 60 % head),
    //     clamped to about 6 degrees, driven by a spring;
    //   - the skin below the jaw stays on the body, and neck_underlay.png fills
    //     what the turning jaw uncovers.
    const MAX_TILT = 0.105;
    let targetTilt =
      sleeping ? 0.08 + Math.sin(t * 0.85) * 0.007 :
      mood === 'risk' ? Math.sin(t * 26) * 0.045 * Math.max(0, 1 - ((now - rig.lastInteractMs) / 900)) + 0.035 :
      mood === 'working' ? -0.052 + Math.sin(t * 4.2) * 0.009 :
      mood === 'found' ? -0.07 :
      mood === 'checking' ? -0.04 :
      mood === 'approval' ? 0.06 :
      (lookX * 0.095 + Math.sin(t * 1.15) * 0.014);
    if (rig.gesture === 'wave' || rig.state === 'greeting') targetTilt += Math.sin(t * 5.2) * 0.05;
    targetTilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, targetTilt));
    rig.tiltVel += ((targetTilt - rig.headTilt) * 70 - rig.tiltVel * 13) * dt;
    rig.headTilt += rig.tiltVel * dt;

    // headShiftX is the body's sway; headShiftY lifts or drops the neck a little.
    const targetSwayX = sleeping ? 0 : mood === 'found' ? 4 : lookX * 5.0;
    const targetNeckY =
      sleeping ? 3 :
      mood === 'approval' ? 2.5 :
      mood === 'risk' ? -2.5 :
      mood === 'working' ? 1.5 + Math.abs(Math.sin(t * 4.2)) * 1.5 :
      lookY * 2.5;
    rig.headShiftX += (targetSwayX - rig.headShiftX) * 0.12;
    rig.headShiftY += (targetNeckY - rig.headShiftY) * 0.15;

    // Back hair lags behind the turn, then settles.
    const hairTarget = Math.max(-0.06, Math.min(0.06, -rig.tiltVel * 0.09));
    rig.hairLagVel += ((hairTarget - rig.hairLagX) * 55 - rig.hairLagVel * 5.5) * dt;
    rig.hairLagX += rig.hairLagVel * dt;

    const breathSpeed = sleeping ? 1.05 : 1.75;
    const breathPhase = Math.sin(t * breathSpeed);
    const cheerBounce = mood === 'earned' ? -Math.abs(Math.sin(t * 7.0)) * 15 : 0;
    const waveSwayX = rig.gesture === 'wave' ? Math.sin(t * 5.2) * 5 : 0;
    const chestY = breathPhase * (sleeping ? 4.5 : 3.0) + cheerBounce;
    const chestScaleY = 1.0 + breathPhase * 0.006;

    const scale = Math.max(cssW / 1024, cssH / 1024) * 1.02;
    const offsetX = (cssW - 1024 * scale) * 0.5;
    const offsetY = 2;

    const neckTilt = rig.headTilt * 0.4;
    const headTilt = rig.headTilt * 0.6;
    function applyBody() {
      ctx.translate(rig.headShiftX + waveSwayX, chestY);
      ctx.translate(512, 1024);
      ctx.scale(1.0, chestScaleY);
      ctx.translate(-512, -1024);
    }
    function applyNeck() {
      applyBody();
      ctx.translate(NECK_BASE[0], NECK_BASE[1] + rig.headShiftY);
      ctx.rotate(neckTilt);
      ctx.translate(-NECK_BASE[0], -NECK_BASE[1]);
    }
    function applyHead() {
      applyNeck();
      ctx.translate(NECK_TOP[0], NECK_TOP[1]);
      ctx.rotate(headTilt);
      ctx.translate(-NECK_TOP[0], -NECK_TOP[1]);
    }

    ctx.save();
    if (sleeping) ctx.filter = 'brightness(0.62) saturate(0.7)';
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    if (imgs.hairBack) {
      ctx.save();
      applyNeck();
      ctx.translate(NECK_TOP[0], NECK_TOP[1]);
      ctx.rotate(headTilt * 0.6 + rig.hairLagX);
      ctx.translate(-NECK_TOP[0], -NECK_TOP[1]);
      ctx.drawImage(imgs.hairBack, 0, 0, 1024, 1024);
      ctx.restore();
    }

    if (imgs.neckUnderlay) {
      ctx.save();
      applyNeck();
      ctx.drawImage(imgs.neckUnderlay, 0, 0, 1024, 1024);
      ctx.restore();
    }

    if (imgs.torso) {
      ctx.save();
      applyBody();
      ctx.drawImage(imgs.torso, 0, 0, 1024, 1024);
      if (worn().chest) drawWardrobeItem(worn().chest, t, 0, 0);
      ctx.restore();
    }

    if (imgs.head) {
      // The neck skin painted on head.png, below the jaw, belongs to the body.
      ctx.save();
      applyBody();
      jawClip(false);
      ctx.drawImage(imgs.head, 0, 0, 1024, 1024);
      ctx.restore();

      ctx.save();
      applyHead();
      ctx.save();
      jawClip(true);
      ctx.drawImage(imgs.head, 0, 0, 1024, 1024);
      ctx.restore();

      const happyEyes = (rig.expression === 'happy' || mood === 'earned') && !sleeping;
      const winkEyes = rig.expression === 'wink' && !sleeping && !happyEyes;

      if (!happyEyes && rig.blinkProgress < 0.88) {
        const pairs = winkEyes
          ? [[rigSpec.eyes.right, imgs.irisR]]
          : [[rigSpec.eyes.left, imgs.irisL], [rigSpec.eyes.right, imgs.irisR]];
        pairs.forEach(([eye, irisImg]) => {
          if (!irisImg) return;
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(eye.eyeCx, eye.eyeCy, eye.eyeRx, eye.eyeRy, ((eye.angleDeg || 0) * Math.PI) / 180, 0, Math.PI * 2);
          ctx.clip();
          const irisScale = mood === 'found' ? 1.06 : 1.0; // shrinking shows the painted eye behind
          const dw = irisImg.width * irisScale;
          const dh = irisImg.height * irisScale;
          ctx.drawImage(irisImg, eye.cx + rig.eyeX - dw * 0.5, eye.cy + rig.eyeY - dh * 0.5, dw, dh);
          ctx.restore();
        });
      }

      if (happyEyes && imgs.eyesHappy) {
        ctx.drawImage(imgs.eyesHappy, 0, 0, 1024, 1024);
      } else if (winkEyes && imgs.eyesWink) {
        ctx.drawImage(imgs.eyesWink, 0, 0, 1024, 1024);
      } else if (rig.blinkProgress > 0.08 && imgs.eyesClosed) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, Math.pow(rig.blinkProgress, 0.65));
        ctx.drawImage(imgs.eyesClosed, 0, 0, 1024, 1024);
        ctx.restore();
      }

      if (imgs.bangsFront) ctx.drawImage(imgs.bangsFront, 0, 0, 1024, 1024);

      if (happyEyes || rig.expression === 'smile' || rig.expression === 'wink' || mood === 'approval') {
        ctx.fillStyle = 'rgba(244, 114, 128, 0.16)';
        ctx.beginPath();
        ctx.ellipse(438, 378, 36, 18, 0.08, 0, Math.PI * 2);
        ctx.ellipse(602, 386, 36, 18, -0.08, 0, Math.PI * 2);
        ctx.fill();
      }

      drawAnimeMouth(now);
      const w = worn();
      ['hair', 'head', 'face'].forEach(slot => { if (w[slot]) drawWardrobeItem(w[slot], t, 0, 0); });
      ctx.restore();
    }
    if (worn().pet) drawWardrobeItem(worn().pet, t, lookX, lookY);

    ctx.restore();
  }

  requestAnimationFrame(renderFrame);
})();
</script>
</body>
</html>`;
}
