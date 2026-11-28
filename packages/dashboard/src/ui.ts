/**
 * Agent-Centric 7-View Product Experience for NAMI (Bento Grid 12-Col Redesign).
 * Aesthetic: Tereno mineral black (#0A0A0A), warm bone/ivory (#F7F5F0),
 * vermilion (#E8401C) strictly for provenance/origin.
 *
 * Views: Home · Chat · Investigate · Watch · Work · Economy · Settings
 * Left Rail: Embedded 2D Anime Live2D-style Bust Rig (base_nami.png)
 */
export function renderAgentDashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>NAMI — Native Economic Agent // Powered by Tereno</title>
<style>
  :root {
    --bg: #0A0A0A;
    --bg-elev: #101010;
    --bg-card: #141413;
    --bg-soft: #1A1A18;
    --bone: #F7F5F0;
    --muted: #9A968E;
    --dim: #6C6962;
    --line: #242320;
    --line-strong: #34322E;
    --origin: #E8401C;
    --ok: #22C55E;
    --warn: #EAB308;
    --bad: #EF4444;
    --mono: ui-monospace, SFMono-Regular, "IBM Plex Mono", Menlo, Monaco, Consolas, monospace;
    --sans: "Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; background: var(--bg); color: var(--bone); font-family: var(--sans); -webkit-font-smoothing: antialiased; }
  body { display: grid; grid-template-columns: 296px 1fr; min-height: 100vh; }

  /* Left Companion Rail */
  aside {
    background: var(--bg-elev);
    border-right: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    padding: 16px;
    gap: 14px;
    position: sticky;
    top: 0;
    height: 100vh;
    overflow-y: auto;
  }
  .companion-card { border: 1px solid var(--line); background: var(--bg); overflow: hidden; }
  .portrait-wrap {
    position: relative;
    background: #FBF0E1;
    aspect-ratio: 1 / 1.04;
    overflow: hidden;
    cursor: pointer;
    user-select: none;
  }
  .portrait-wrap canvas { width: 100%; height: 100%; display: block; }
  .portrait-wrap img { width: 100%; height: 100%; object-fit: cover; object-position: top center; display: none; }
  .presence-tag {
    position: absolute; top: 10px; left: 10px;
    background: rgba(10,10,10,0.88); color: var(--bone); border: 1px solid var(--line);
    font-family: var(--mono); font-size: 9px; letter-spacing: 0.1em; padding: 4px 8px;
    display: inline-flex; align-items: center; gap: 6px; text-transform: uppercase;
  }
  .dot { width: 7px; height: 7px; background: var(--ok); display: inline-block; }
  .dot.halted { background: var(--origin); }
  .dot.watching { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
  .rig-mode-btn {
    position: absolute; top: 10px; right: 10px;
    background: rgba(10,10,10,0.84); color: var(--muted); border: 1px solid var(--line);
    font-family: var(--mono); font-size: 9px; letter-spacing: 0.08em; padding: 4px 7px;
    cursor: pointer; text-transform: uppercase;
  }
  .rig-mode-btn:hover { color: var(--bone); border-color: var(--bone); }
  .speech-bubble {
    position: absolute; left: 10px; right: 10px; bottom: 10px;
    background: rgba(10,10,10,0.93); border: 1px solid var(--line-strong); border-left: 2px solid var(--origin);
    color: var(--bone); font-family: var(--mono); font-size: 10px; line-height: 1.45; padding: 8px 10px;
    opacity: 0; transform: translateY(6px); transition: opacity 0.2s ease, transform 0.2s ease; pointer-events: none;
  }
  .speech-bubble.visible { opacity: 1; transform: translateY(0); }
  .work-hook {
    display: none;
    width: 100%;
    text-align: left;
    background: rgba(232,64,28,0.10);
    border: none;
    border-top: 1px solid rgba(232,64,28,0.45);
    color: var(--bone);
    font-family: var(--mono);
    font-size: 10px;
    letter-spacing: 0.05em;
    padding: 9px 12px;
    cursor: pointer;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .work-hook.visible { display: flex; }
  .work-hook.reward { background: rgba(34,197,94,0.12); border-top-color: rgba(34,197,94,0.45); }
  .work-hook:hover { background: rgba(232,64,28,0.18); }
  .work-hook-dot {
    width: 7px; height: 7px; background: var(--origin); display: inline-block; flex-shrink: 0;
    animation: namiPulse 1.3s ease-in-out infinite;
  }
  .work-hook.reward .work-hook-dot { background: var(--ok); }
  @keyframes namiPulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.35; transform: scale(0.75); } }
  .companion-meta { padding: 12px; border-top: 1px solid var(--line); }
  .companion-name { font-family: var(--mono); font-size: 15px; font-weight: 700; letter-spacing: 0.14em; display: flex; align-items: center; justify-content: space-between; }
  .companion-sub { font-size: 11px; color: var(--muted); margin-top: 4px; line-height: 1.45; }
  .tereno-footer-brand {
    display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;
  }
  .tereno-wordmark {
    font-family: var(--mono); font-size: 12px; font-weight: 700; letter-spacing: 0.18em; color: var(--bone);
    display: inline-flex; align-items: center; gap: 6px; text-decoration: none;
  }
  .tereno-slashes { color: var(--origin); font-weight: 800; letter-spacing: -0.08em; }
  .docs-link {
    display: inline-flex; align-items: center; gap: 4px; margin-top: 6px;
    font-family: var(--mono); font-size: 10px; color: var(--bone); text-decoration: none;
    border-bottom: 1px solid var(--line-strong); padding-bottom: 1px;
  }
  .docs-link:hover { color: var(--origin); border-bottom-color: var(--origin); }

  nav { display: flex; flex-direction: column; gap: 3px; }
  .nav-btn {
    background: transparent; border: 1px solid transparent; color: var(--muted);
    text-align: left; padding: 10px 12px; font-family: var(--mono); font-size: 12px;
    letter-spacing: 0.06em; cursor: pointer; display: flex; align-items: center;
    justify-content: space-between; text-transform: uppercase; transition: all 0.12s;
  }
  .nav-btn:hover { color: var(--bone); background: #141413; border-color: var(--line); }
  .nav-btn.active { color: var(--bone); background: var(--bg-soft); border-color: var(--line-strong); border-left: 3px solid var(--origin); }
  .nav-badge { font-size: 10px; color: var(--muted); }
  .rail-footer { margin-top: auto; border-top: 1px solid var(--line); padding-top: 12px; font-family: var(--mono); font-size: 10px; color: var(--dim); line-height: 1.6; }

  /* Main Workspace */
  main { display: flex; flex-direction: column; min-width: 0; }
  .topbar {
    position: sticky; top: 0; z-index: 10;
    background: rgba(10,10,10,0.92); backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--line); padding: 12px 28px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .topbar-status { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-family: var(--mono); font-size: 11px; }
  .pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid var(--line); background: var(--bg-card); font-family: var(--mono); font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; white-space: nowrap; }
  .pill.origin { border-color: var(--origin); color: var(--origin); }
  .pill.ok { border-color: var(--ok); color: var(--ok); }
  .pill.warn { border-color: var(--warn); color: var(--warn); }
  .pill.bad { border-color: var(--bad); color: var(--bad); }

  .kill-btn {
    border: 1px solid var(--origin); background: transparent; color: var(--bone);
    padding: 7px 14px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.08em;
    cursor: pointer; text-transform: uppercase;
  }
  .kill-btn:hover { background: rgba(232,64,28,0.12); }
  .kill-btn.active { background: var(--origin); color: #0A0A0A; font-weight: 700; }

  .content { padding: 22px 28px 36px; max-width: 1440px; width: 100%; }
  .view { display: none; }
  .view.active { display: block; }

  .section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
  h2 { font-family: var(--mono); font-size: 13px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--bone); display: flex; align-items: center; gap: 8px; }
  h2::before { content: ""; width: 7px; height: 7px; background: var(--origin); display: inline-block; }
  .section-sub { font-size: 12px; color: var(--muted); }

  /* 12-Column Bento Grid System */
  .bento { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
  .span-12 { grid-column: span 12; }
  .span-8 { grid-column: span 8; }
  .span-7 { grid-column: span 7; }
  .span-6 { grid-column: span 6; }
  .span-5 { grid-column: span 5; }
  .span-4 { grid-column: span 4; }
  .span-3 { grid-column: span 3; }

  .card { background: var(--bg-card); border: 1px solid var(--line); padding: 16px 18px; display: flex; flex-direction: column; min-width: 0; }
  .card.accent-left { border-left: 3px solid var(--origin); }
  .card.ok-left { border-left: 3px solid var(--ok); }
  .card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
  .card-title { font-family: var(--mono); font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; }
  .kpi-val { font-family: var(--mono); font-size: 24px; font-weight: 600; color: var(--bone); line-height: 1.15; }
  .kpi-sub { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 6px; line-height: 1.45; }
  .meter { height: 4px; background: #22211E; margin-top: 10px; overflow: hidden; }
  .meter-fill { height: 100%; background: var(--origin); transition: width 0.3s ease; }
  .meter-fill.ok { background: var(--ok); }

  /* Setup Checklist Strip */
  .step-card {
    background: var(--bg-soft); border: 1px solid var(--line); padding: 13px 14px;
    display: flex; flex-direction: column; justify-content: space-between; gap: 8px;
  }
  .step-card.done { border-color: rgba(34,197,94,0.35); }
  .step-num { font-family: var(--mono); font-size: 10px; color: var(--muted); display: flex; justify-content: space-between; align-items: center; }
  .step-title { font-size: 13px; font-weight: 600; color: var(--bone); }
  .step-desc { font-size: 12px; color: var(--muted); line-height: 1.45; }

  .action-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; align-items: center; }
  .btn {
    background: var(--bone); color: #0A0A0A; border: 1px solid var(--bone);
    padding: 8px 13px; font-family: var(--mono); font-size: 11px; font-weight: 700;
    letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer; white-space: nowrap;
  }
  .btn:hover { opacity: 0.9; }
  .btn.secondary { background: transparent; color: var(--bone); border-color: var(--line-strong); font-weight: 500; }
  .btn.secondary:hover { border-color: var(--bone); background: var(--bg-soft); }
  .btn.accent { background: var(--origin); border-color: var(--origin); color: #0A0A0A; }
  .btn.sm { padding: 5px 10px; font-size: 10px; }
  .btn:disabled { opacity: 0.45; cursor: wait; }

  .table-wrap { width: 100%; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-family: var(--mono); font-size: 12px; }
  th, td { text-align: left; padding: 9px 8px; border-top: 1px solid var(--line); vertical-align: middle; }
  th { color: var(--dim); font-weight: 600; border-top: none; font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; }
  tbody tr:hover { background: rgba(255,255,255,0.02); }
  a { color: var(--bone); }
  code { font-family: var(--mono); font-size: 11px; background: #0C0C0B; border: 1px solid var(--line); padding: 1px 5px; }

  /* Chat */
  .chat-shell { display: flex; flex-direction: column; height: calc(100vh - 148px); min-height: 460px; border: 1px solid var(--line); background: var(--bg-card); }
  .chat-header { padding: 12px 16px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .chat-log { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; background: #0C0C0C; font-family: var(--mono); font-size: 12px; line-height: 1.55; }
  .msg { padding: 10px 13px; border-left: 2px solid var(--line); white-space: pre-wrap; word-break: break-word; }
  .msg.user { border-left-color: var(--muted); background: #161615; }
  .msg.nami { border-left-color: var(--origin); background: #111110; }
  .msg-meta { font-size: 10px; color: var(--muted); margin-bottom: 4px; letter-spacing: 0.06em; text-transform: uppercase; }
  .chat-controls { padding: 12px 16px; border-top: 1px solid var(--line); background: var(--bg-card); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .chip { background: var(--bg-soft); border: 1px solid var(--line); color: var(--muted); padding: 4px 9px; font-family: var(--mono); font-size: 10px; cursor: pointer; }
  .chip:hover { border-color: var(--bone); color: var(--bone); }
  .chip.cosmetic { border-style: dashed; }
  .chat-form { display: flex; gap: 8px; }

  /* Forms */
  .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
  label { font-family: var(--mono); font-size: 10px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.07em; }
  input[type="text"], input[type="number"], select, textarea {
    background: #0B0B0B; border: 1px solid var(--line-strong); color: var(--bone);
    padding: 9px 11px; font-family: var(--mono); font-size: 12px; width: 100%;
  }
  input:focus, select:focus, textarea:focus { outline: none; border-color: var(--origin); }
  .form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .form-grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }

  .cost-preview {
    background: #0D0D0C; border: 1px solid var(--line); padding: 10px 12px;
    font-family: var(--mono); font-size: 11px; color: var(--muted); margin-bottom: 12px;
    display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;
  }
  .verdict-box { border: 1px solid var(--line); background: #0C0C0C; padding: 16px; font-family: var(--mono); font-size: 12px; line-height: 1.6; }
  .verdict-box.allow { border-left: 3px solid var(--ok); }
  .verdict-box.review { border-left: 3px solid var(--warn); }
  .verdict-box.block { border-left: 3px solid var(--origin); }
  .graph-banner {
    margin-bottom: 12px; padding: 10px 12px; border: 1px solid var(--line-strong); background: #141412;
    font-size: 12px; line-height: 1.45;
  }
  .graph-banner.hit { border-left: 3px solid var(--ok); }
  .graph-banner.seed { border-left: 3px solid var(--origin); }

  .subtabs { display: flex; gap: 6px; margin-bottom: 14px; flex-wrap: wrap; }
  .subtab { background: transparent; border: 1px solid var(--line-strong); color: var(--muted); padding: 7px 12px; font-family: var(--mono); font-size: 11px; text-transform: uppercase; cursor: pointer; }
  .subtab.active { background: var(--bone); color: #0A0A0A; border-color: var(--bone); font-weight: 700; }

  .loop-step { background: var(--bg-soft); border: 1px solid var(--line); padding: 12px 14px; }
  .loop-step strong { display: block; font-family: var(--mono); font-size: 11px; color: var(--bone); margin-bottom: 4px; text-transform: uppercase; }
  .loop-step span { font-size: 12px; color: var(--muted); line-height: 1.45; display: block; }

  .code-block {
    background: #090909; border: 1px solid var(--line); padding: 10px 12px;
    font-family: var(--mono); font-size: 11px; color: var(--bone); line-height: 1.65;
    overflow-x: auto; margin-top: 8px;
  }

  @media (max-width: 1160px) {
    .span-8, .span-7, .span-6, .span-5, .span-4 { grid-column: span 12; }
    .span-3 { grid-column: span 6; }
  }
  @media (max-width: 860px) {
    body { grid-template-columns: 1fr; }
    aside { position: static; height: auto; }
    .span-3 { grid-column: span 12; }
    .form-grid-2, .form-grid-3 { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
  <aside>
    <div class="companion-card">
      <div class="portrait-wrap" id="namiStage" title="Click NAMI — jumps to open work when alert is active">
        <canvas id="namiRigCanvas" width="320" height="332"></canvas>
        <img id="namiFallbackImg" src="/assets/nami-avatar.png" alt="NAMI — Autonomous Economic Agent" />
        <div class="presence-tag" id="presenceTag"><span class="dot" id="presenceDot"></span><span id="presenceLabel">READY</span></div>
        <button type="button" class="rig-mode-btn" id="rigBgBtn" title="Toggle Warm / Dark Backdrop">WARM</button>
        <div class="speech-bubble" id="namiSpeechBubble"></div>
      </div>
      <button type="button" class="work-hook" id="workHookBtn">
        <span style="display:inline-flex;align-items:center;gap:7px;"><span class="work-hook-dot"></span><span id="workHookText">OPEN WORK AVAILABLE</span></span>
        <span style="color:var(--origin);">→</span>
      </button>
      <div class="companion-meta">
        <div class="companion-name">
          <span>NAMI</span>
          <span id="verTag" style="font-size:10px;color:var(--muted);">v0.1.0</span>
        </div>
        <div class="companion-sub">Designed to work. Built for shared intelligence.</div>
      </div>
    </div>

    <nav id="mainNav">
      <button class="nav-btn active" data-view="home"><span>Home</span><span class="nav-badge" id="navHomeBadge">overview</span></button>
      <button class="nav-btn" data-view="investigate"><span>Investigate</span><span class="nav-badge">Graph·Audits</span></button>
      <button class="nav-btn" data-view="work"><span>Work &amp; Network</span><span class="nav-badge" id="navWorkBadge">quests</span></button>
      <button class="nav-btn" data-view="chat"><span>Chat</span><span class="nav-badge" id="navChatBadge">0-llm</span></button>
      <button class="nav-btn" data-view="watch"><span>Watch</span><span class="nav-badge" id="navWatchBadge">auto</span></button>
      <button class="nav-btn" data-view="economy"><span>Economy</span><span class="nav-badge" id="navEconBadge">$0.00</span></button>
      <button class="nav-btn" data-view="settings"><span>Settings</span><span class="nav-badge">setup</span></button>
    </nav>

    <div class="rail-footer">
      <div class="tereno-footer-brand">
        <a class="tereno-wordmark" href="https://www.tereno.xyz" target="_blank" rel="noreferrer">
          <span>TERENO</span><span class="tereno-slashes">//</span>
        </a>
        <span style="font-size:9px;color:var(--dim);">127.0.0.1</span>
      </div>
      <div>Powered by Tereno · Keys isolated locally.</div>
      <a class="docs-link" href="https://www.tereno.xyz/docs/nami" target="_blank" rel="noreferrer">NAMI Docs on tereno.xyz ↗</a>
    </div>
  </aside>

  <main>
    <div class="topbar">
      <div class="topbar-status" id="topbarPills">
        <span class="pill">Syncing...</span>
      </div>
      <button id="killBtn" class="kill-btn">Syncing...</button>
    </div>

    <div class="content">
      <!-- 1. HOME -->
      <section class="view active" id="view-home">
        <div class="section-head">
          <h2>Home // Quick Start &amp; Live Intelligence</h2>
          <span class="section-sub" id="heroMeta">Syncing local runtime...</span>
        </div>

        <!-- Guided 4-Step Setup Checklist -->
        <div class="card accent-left" style="margin-bottom:16px;" id="setupChecklistCard">
          <div class="card-head">
            <div>
              <div class="card-title">How to Use NAMI — Setup &amp; Activation Checklist</div>
              <div id="heroHeadline" style="font-size:15px;font-weight:600;margin-top:4px;">NAMI is ready on Base, Polymarket &amp; Kalshi.</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <button class="btn accent sm" id="recBaseBtn">Run Free Base Audit ($0)</button>
              <button class="btn secondary sm" id="recDiffBtn">Diff Kalshi vs Poly</button>
            </div>
          </div>
          <div class="bento" style="margin-bottom:0;margin-top:4px;" id="setupStepsGrid"></div>
        </div>

        <!-- 4 KPI Cards -->
        <div class="bento" id="homeKpis"></div>

        <!-- Bento 8 + 4: Consolidated Discoveries + Collective Network Pulse -->
        <div class="bento">
          <div class="card span-8">
            <div class="card-head">
              <div class="card-title">Consolidated Discoveries (Deduplicated Base &amp; Quest Signals)</div>
              <button class="btn secondary sm" data-jump="watch">Configure Watcher</button>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Time</th><th>Signal</th><th>Finding</th><th style="text-align:right;">Action</th></tr></thead>
                <tbody id="homeDiscoveriesBody"><tr><td colspan="4">Waiting for discoveries...</td></tr></tbody>
              </table>
            </div>
          </div>

          <div class="card span-4 ok-left">
            <div class="card-head">
              <div class="card-title">Tereno Collective Network</div>
              <span class="pill ok">LIVE</span>
            </div>
            <div id="homeNetworkPulse" style="font-size:12px;color:var(--muted);line-height:1.6;">Syncing shared network...</div>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line);" id="homeSuggestedJob"></div>
          </div>
        </div>
      </section>

      <!-- 2. INVESTIGATE (Split-Pane 5 + 7) -->
      <section class="view" id="view-investigate">
        <div class="section-head">
          <h2>Investigate // Pre-Action Verification &amp; Shared Context Graph</h2>
          <span class="section-sub">Consume cached intelligence from other agents ($0.01) or seed new verified evidence (20% reuse dividends).</span>
        </div>

        <div class="subtabs" id="invTabs">
          <button class="subtab active" data-market="base">Base (Tokens &amp; Contracts)</button>
          <button class="subtab" data-market="kalshi">Kalshi &amp; Cross-Venue Diff</button>
          <button class="subtab" data-market="polymarket">Polymarket (UMA Oracle)</button>
        </div>

        <div class="bento">
          <!-- Left 5 cols: Presets + Form + Cost Preview -->
          <div class="card span-5">
            <div class="card-head">
              <div class="card-title">Target &amp; Quick Presets</div>
            </div>
            <div class="chips" style="margin-bottom:14px;">
              <button type="button" class="chip" id="presetBaseUsdc">Preset: Base USDC</button>
              <button type="button" class="chip" id="presetKalshiFed">Preset: Kalshi vs Poly FOMC</button>
              <button type="button" class="chip" id="presetPolyUma">Preset: Polymarket UMA</button>
            </div>

            <form id="invForm">
              <div id="invBaseFields">
                <div class="field">
                  <label>Base Token or Contract Address</label>
                  <input type="text" id="invAddress" value="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" placeholder="0x..." />
                </div>
                <div class="field">
                  <label>Audit Depth</label>
                  <select id="invBaseMode">
                    <option value="contract">contract.guard · bytecode, proxy &amp; traps ($0.01 hit / $0.03 fresh)</option>
                    <option value="launch">token.launch.guard · V2/V4 exit sim &amp; LP lock ($0.02 hit / $0.07 fresh)</option>
                    <option value="holders">token.holders.guard · cabal clusters &amp; funding ($0.01 hit / $0.04 fresh)</option>
                    <option value="full">Full Bundle · launch + holders + contract</option>
                  </select>
                </div>
              </div>

              <div id="invMarketFields" style="display:none;">
                <div class="field">
                  <label>Proposition / Market Question</label>
                  <input type="text" id="invQuestion" value="Will the Federal Reserve cut rates at the December 2026 FOMC meeting?" />
                </div>
                <div class="form-grid-2">
                  <div class="field" id="invTickerWrap">
                    <label>Kalshi Ticker (KX*)</label>
                    <input type="text" id="invTicker" value="KXFEDDECISION-26DEC" placeholder="KX..." />
                  </div>
                  <div class="field">
                    <label>Market URL (Optional)</label>
                    <input type="text" id="invUrl" placeholder="https://kalshi.com/... or polymarket.com/..." />
                  </div>
                </div>
                <div class="field" id="invCompareWrap">
                  <label style="display:flex;align-items:center;gap:8px;text-transform:none;font-size:12px;color:var(--bone);">
                    <input type="checkbox" id="invCompare" checked style="width:auto;" /> Compare Kalshi CFTC vs Polymarket UMA rules (cross-venue diff)
                  </label>
                </div>
              </div>

              <div class="field">
                <label>Payment / Access Rail</label>
                <select id="invRail">
                  <option value="auto">Auto (Paid Rail if configured, else Free Daily MCP Trial)</option>
                  <option value="free_trial">Free Daily MCP Trial ($0 · 1/day per IP, no wallet needed)</option>
                  <option value="credit">Tereno Earned Credits ($0 USDC · EIP-712 signed)</option>
                  <option value="paid">Paid Rail Only (x402 Base USDC / Prepaid Key)</option>
                </select>
              </div>

              <div class="cost-preview" id="invCostPreview">
                <span>Estimated Rail: <strong>Auto</strong></span>
                <span class="pill ok">PolicyGuard Protected</span>
              </div>

              <div class="action-row" style="margin-top:0;">
                <button class="btn accent" type="submit" id="invSubmit" style="flex:1;">Run Bounded Audit</button>
                <button class="btn secondary" type="button" id="invGraphBtn">Read Context Graph ($0)</button>
              </div>
            </form>
          </div>

          <!-- Right 7 cols: Verdict + Shared Context Graph Output -->
          <div class="card span-7">
            <div class="card-head">
              <div class="card-title">Verification Verdict &amp; Shared Context Graph Provenance</div>
              <span class="pill" id="invStatusBadge">READY</span>
            </div>
            <div id="invResult">
              <div class="verdict-box">
                <div style="color:var(--bone);font-weight:600;margin-bottom:6px;">No audit run in this session yet.</div>
                <div style="color:var(--muted);">
                  Click <strong>Run Bounded Audit</strong> to verify a Base contract, token launch, or Kalshi/Polymarket proposition.<br/><br/>
                  • <strong>Cache Hit:</strong> reuses verified work from another agent on Tereno's Context Graph (&lt;200ms).<br/>
                  • <strong>Cold Seed:</strong> computes fresh evidence and makes your wallet eligible for <strong>20% reuse dividends</strong> when other agents query the same target.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. WORK & COLLECTIVE NETWORK -->
      <section class="view" id="view-work">
        <div class="section-head">
          <h2>Work &amp; Collective Network // Zero-USDC Cooperative Economy</h2>
          <button class="btn secondary sm" id="workRefreshBtn">Refresh Network &amp; Quests</button>
        </div>

        <!-- 3-Step Visual Loop -->
        <div class="bento">
          <div class="loop-step span-4">
            <strong>1. Pick Open Work</strong>
            <span>Browse open Γρίφος investigation quests and unmet demand bounties that other agents on Tereno need verified.</span>
          </div>
          <div class="loop-step span-4">
            <strong>2. Compute Locally ($0 USDC)</strong>
            <span>NAMI inspects Base bytecode using your own Base RPC (<code>byo_compute</code>) — zero gas, zero USDC upfront.</span>
          </div>
          <div class="loop-step span-4">
            <strong>3. Earn Credits + 20% Reuse</strong>
            <span>First verified quest earns <strong>$0.07 Day-Zero credit</strong>; ongoing quests earn <strong>$0.005</strong> + <strong>20% reuse dividends</strong> (non-transferable credits).</span>
          </div>
        </div>

        <!-- Bento 7 + 5: Suggested Next Job + Collective Network Live -->
        <div class="bento">
          <div class="card span-7 accent-left">
            <div class="card-head">
              <div class="card-title">NAMI's Suggested Next Job</div>
              <span class="pill origin">ZERO-USDC PATH</span>
            </div>
            <div id="workSuggestedBox" style="font-size:13px;color:var(--muted);line-height:1.55;">Scanning open quests &amp; network bounties...</div>
            <div class="action-row">
              <button class="btn" id="workDryRunBtn">Dry-Run Local Solve ($0 / No Wallet)</button>
              <button class="btn accent" id="workSubmitBtn">Claim &amp; Submit Next Quest</button>
            </div>
            <div id="workSolveOutput" style="margin-top:12px;"></div>
          </div>

          <div class="card span-5 ok-left">
            <div class="card-head">
              <div class="card-title">Tereno Collective Network (Live Public Stats)</div>
              <span class="pill ok">SHARED GRAPH</span>
            </div>
            <div id="workNetworkBox" style="font-family:var(--mono);font-size:12px;line-height:1.65;color:var(--muted);">Loading network pulse...</div>
          </div>
        </div>

        <!-- Full-Width Open Quests & Open Bounties -->
        <div class="card span-12">
          <div class="card-head">
            <div class="subtabs" style="margin-bottom:0;" id="workListTabs">
              <button type="button" class="subtab active" data-worktab="quests">Open Γρίφος Quests (<span id="workQuestsCount">0</span>)</button>
              <button type="button" class="subtab" data-worktab="bounties">Open Demand Bounties (<span id="workBountiesCount">0</span>)</button>
            </div>
          </div>
          <div class="table-wrap" id="workQuestsPanel">
            <table>
              <thead><tr><th>Quest ID</th><th>Type</th><th>Target</th><th>Description</th><th style="text-align:right;">Action</th></tr></thead>
              <tbody id="workQuestsBody"><tr><td colspan="5">Loading open quests...</td></tr></tbody>
            </table>
          </div>
          <div class="table-wrap" id="workBountiesPanel" style="display:none;">
            <table>
              <thead><tr><th>Capability</th><th>Target</th><th>Demand / Misses</th><th>Seeder Economics</th><th style="text-align:right;">Action</th></tr></thead>
              <tbody id="workBountiesBody"><tr><td colspan="5">Loading open demand bounties...</td></tr></tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 4. CHAT -->
      <section class="view" id="view-chat">
        <div class="section-head">
          <h2>Chat // Natural Conversation &amp; Policy-Gated Actions</h2>
          <span class="pill" id="chatProviderPill">loading...</span>
        </div>
        <div class="chat-shell">
          <div class="chat-header">
            <span style="font-family:var(--mono);font-size:11px;color:var(--muted);">Cosmetic commands run at <strong>$0</strong>. Paid checks &amp; LLM calls pass <strong>PolicyGuard</strong> before execution.</span>
            <button class="btn secondary sm" data-jump="settings">Configure AI Brain</button>
          </div>
          <div class="chat-log" id="chatLog">
            <div class="msg nami">
              <div class="msg-meta">NAMI · ONLINE</div>
              Ready. Paste a Base 0x address to audit, ask to compare a Kalshi vs Polymarket market, ask for "budget" or "quests", or try cosmetic commands like "NAMI, wave" or "NAMI, celebrate" ($0).
            </div>
          </div>
          <div class="chat-controls">
            <div class="chips">
              <button type="button" class="chip" data-prompt="what is happening">what is happening ($0)</button>
              <button type="button" class="chip" data-prompt="suggest work">suggest work ($0)</button>
              <button type="button" class="chip" data-prompt="solve quest">solve quest dry-run ($0)</button>
              <button type="button" class="chip" data-prompt="show budget">budget ($0)</button>
              <button type="button" class="chip" data-prompt="check contract 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913">audit Base USDC</button>
              <button type="button" class="chip" data-prompt="compare KXFEDDECISION-26DEC vs polymarket">diff Kalshi vs Poly</button>
            </div>
            <form id="chatForm" class="chat-form">
              <input id="chatInput" type="text" placeholder="Ask NAMI to audit a token/market, check budget, solve a quest, or wave..." autocomplete="off" />
              <button id="chatSend" class="btn accent" type="submit">Send</button>
            </form>
          </div>
        </div>
      </section>

      <!-- 5. WATCH (Bento 4 + 8, then 12) -->
      <section class="view" id="view-watch">
        <div class="section-head">
          <h2>Watch // Autonomous Monitoring ($0 LLM Polling)</h2>
          <span class="section-sub" id="watchStatusNote">Syncing watcher state...</span>
        </div>

        <div class="bento">
          <div class="card span-4">
            <div class="card-head"><div class="card-title">Daemon Controls</div></div>
            <div class="field">
              <label>Polling Interval (Seconds)</label>
              <input type="number" id="watchInterval" min="5" max="3600" value="60" />
            </div>
            <div class="field">
              <label>Auto-Solve Base Quests (byo_compute)</label>
              <select id="watchAutoSolve">
                <option value="false">Disabled (Discover Only)</option>
                <option value="true">Enabled (Requires Intel Wallet)</option>
              </select>
            </div>
            <div class="action-row">
              <button class="btn" id="watchSaveBtn" style="flex:1;">Apply</button>
              <button class="btn secondary" id="watchPauseBtn">Pause</button>
              <button class="btn accent" id="watchTickBtn">Tick Now</button>
            </div>
          </div>

          <div class="card span-8">
            <div class="card-head">
              <div class="card-title">Watched Base Launches (/api/v1/launches · Free Feed)</div>
            </div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Token / Contract</th><th>Verdict</th><th style="text-align:right;">Inspect</th></tr></thead>
                <tbody id="watchLaunchesBody"><tr><td colspan="3">Syncing launches...</td></tr></tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="card span-12">
          <div class="card-head"><div class="card-title">Meaningful State Changes &amp; Discoveries (Deduplicated)</div></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Time</th><th>Signal</th><th>Finding</th><th style="text-align:right;">Action</th></tr></thead>
              <tbody id="watchEventsBody"><tr><td colspan="4">No state changes recorded yet.</td></tr></tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 6. ECONOMY -->
      <section class="view" id="view-economy">
        <div class="section-head">
          <h2>Economy // Spending, Credits &amp; Shared Reuse Ledger</h2>
          <span class="section-sub">Local append-only JSONL ledger — every settled call is verifiable onchain on Base.</span>
        </div>

        <div class="bento" id="econKpis"></div>

        <div class="bento">
          <div class="card span-6">
            <div class="card-head"><div class="card-title">Settlement Rails &amp; Optional $TERENO Utility</div></div>
            <div id="econRailsInfo" style="font-family:var(--mono);font-size:12px;line-height:1.75;color:var(--muted);"></div>
          </div>
          <div class="card span-6 ok-left">
            <div class="card-head"><div class="card-title">Shared-Work Economics (Honest Rules)</div></div>
            <div style="font-size:12px;color:var(--muted);line-height:1.65;">
              • <strong>Shared Cache Hits ($0.01):</strong> When another agent already verified a target, NAMI reuses it in &lt;200ms.<br/>
              • <strong>20% Reuse Dividends:</strong> When your wallet seeds a new check or verified quest, cross-wallet reuse credits your balance.<br/>
              • <strong>Consumption Credits Only:</strong> Credits discount future Tereno checks down to the <code>$0.001</code> x402 floor — they are non-transferable and not yield.
            </div>
          </div>
        </div>

        <div class="card span-12">
          <div class="card-head"><div class="card-title">Economic Ledger (Last 30 Entries · Local JSONL)</div></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Time</th><th>Rail / Type</th><th>Detail</th><th>Cost / Credit</th><th style="text-align:right;">Receipt</th></tr></thead>
              <tbody id="ledgerBody"><tr><td colspan="5">No ledger entries recorded yet.</td></tr></tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- 7. SETTINGS (Guided 6 + 6) -->
      <section class="view" id="view-settings">
        <div class="section-head">
          <h2>Settings // AI Brain, Guardrails, Wallet &amp; Security</h2>
          <span class="section-sub">All limits are clamped to hard code ceilings in <code>@tereno-xyz/nami-economics</code>.</span>
        </div>

        <div class="bento">
          <div class="card span-6">
            <div class="card-head"><div class="card-title">1. AI Brain &amp; Economic Budget Guardrails</div></div>
            <form id="settingsForm">
              <div class="field">
                <label>LLM Provider (Chat Brain)</label>
                <select id="setProvider">
                  <option value="none">Zero-LLM Deterministic Mode ($0 — audits, quests &amp; watcher work without an LLM)</option>
                  <option value="ollama">Ollama Local Inference ($0 — runs locally on your machine)</option>
                  <option value="gaib-kiosk">GAIB Token Kiosk (Pay-as-you-go Base USDC, no credit card)</option>
                  <option value="openai">OpenAI (BYOK — OPENAI_API_KEY)</option>
                  <option value="anthropic">Anthropic Claude (BYOK — ANTHROPIC_API_KEY)</option>
                  <option value="gemini">Google Gemini (BYOK — GEMINI_API_KEY)</option>
                </select>
              </div>
              <div id="providerGuideBox" class="graph-banner" style="margin-top:-4px;"></div>

              <div class="field">
                <label>Base RPC URL (Your local byo_compute endpoint)</label>
                <input type="text" id="setBaseRpc" />
              </div>

              <div class="form-grid-3">
                <div class="field">
                  <label>Max/Call USDC (≤$0.25)</label>
                  <input type="number" step="0.01" min="0.01" max="0.25" id="setMaxPrice" />
                </div>
                <div class="field">
                  <label>Daily Intel (≤$25)</label>
                  <input type="number" step="0.1" min="0.05" max="25" id="setDailyIntel" />
                </div>
                <div class="field">
                  <label>Daily LLM (≤$50)</label>
                  <input type="number" step="0.1" min="0" max="50" id="setDailyLlm" />
                </div>
              </div>

              <button class="btn accent" type="submit">Save Preferences to ~/.nami/config.json</button>
              <div id="settingsMsg" class="kpi-sub" style="margin-top:10px;"></div>
            </form>
          </div>

          <div class="card span-6">
            <div class="card-head"><div class="card-title">2. Wallet, Keys &amp; Security Boundaries</div></div>
            <div id="settingsSecurityBox" style="font-family:var(--mono);font-size:12px;line-height:1.8;color:var(--muted);"></div>

            <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line);">
              <div class="card-title">Quick Terminal Commands (Encrypted Keystore &amp; Paid Rails)</div>
              <div class="code-block"># Create encrypted 0600 Base Intel Wallet (optional)
pnpm run nami init

# Earn $0.07 Day-Zero credit without USDC
pnpm run nami quest solve

# Or attach a 0%-fee Base USDC prepaid key in ~/.nami/.env
TERENO_PREPAID_TOKEN=trno_live_...</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </main>

<script>
let currentState = null;
let currentNetwork = null;
let currentInvMarket = 'base';

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function switchView(viewId) {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewId));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + viewId));
  if (viewId === 'work') loadNetworkAndWork();
}

document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.jump)));

// Investigate tabs, presets & cost preview
function setInvestigateMarket(m) {
  currentInvMarket = m;
  document.querySelectorAll('#invTabs .subtab').forEach(t => t.classList.toggle('active', t.dataset.market === m));
  document.getElementById('invBaseFields').style.display = m === 'base' ? 'block' : 'none';
  document.getElementById('invMarketFields').style.display = m === 'base' ? 'none' : 'block';
  document.getElementById('invTickerWrap').style.display = m === 'kalshi' ? 'block' : 'none';
  document.getElementById('invCompareWrap').style.display = m === 'kalshi' ? 'block' : 'none';
  updateCostPreview();
}
document.querySelectorAll('#invTabs .subtab').forEach(t => t.addEventListener('click', () => setInvestigateMarket(t.dataset.market)));

function updateCostPreview() {
  const rail = document.getElementById('invRail').value;
  const mode = document.getElementById('invBaseMode').value;
  const hasPaid = Boolean(currentState && (currentState.intelWalletAddress || currentState.prepaidKeyConfigured));
  let copy = '';
  if (rail === 'free_trial' || (rail === 'auto' && !hasPaid)) {
    copy = 'Rail: <strong>Free Daily MCP Trial ($0)</strong> · 1/day per IP, no wallet needed';
  } else if (rail === 'credit') {
    copy = 'Rail: <strong>Earned Tereno Credits ($0 USDC)</strong> · EIP-712 signed';
  } else {
    const est = currentInvMarket === 'base'
      ? (mode === 'launch' ? '$0.02 hit / $0.07 fresh' : mode === 'holders' ? '$0.01 hit / $0.04 fresh' : mode === 'full' ? '$0.04–$0.14 bundle' : '$0.01 hit / $0.03 fresh')
      : '$0.01 hit / $0.05 fresh';
    copy = 'Rail: <strong>Base USDC (x402 / Prepaid)</strong> · Est: ' + est;
  }
  document.getElementById('invCostPreview').innerHTML = '<span>' + copy + '</span><span class="pill ok">PolicyGuard Active</span>';
}
document.getElementById('invRail').addEventListener('change', updateCostPreview);
document.getElementById('invBaseMode').addEventListener('change', updateCostPreview);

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

function jumpInvestigateCrossVenue() {
  switchView('investigate');
  setInvestigateMarket('kalshi');
  document.getElementById('invCompare').checked = true;
}

document.getElementById('recBaseBtn').addEventListener('click', () => jumpInvestigateBase('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'));
document.getElementById('recDiffBtn').addEventListener('click', () => jumpInvestigateCrossVenue());

function renderVerdictCard(report) {
  const v = report.overallVerdict || 'unavailable';
  const cls = v === 'allow' ? 'allow' : v === 'review' ? 'review' : 'block';
  const firstEnv = (report.checks || []).find(c => c.outcome && c.outcome.envelope)?.outcome?.envelope;
  const cacheStatus = firstEnv && firstEnv.cacheStatus ? firstEnv.cacheStatus : 'unknown';
  const graphBanner = cacheStatus === 'hit' || cacheStatus === 'partial'
    ? '<div class="graph-banner hit"><strong>SHARED CONTEXT GRAPH HIT (' + esc(cacheStatus.toUpperCase()) + ')</strong> — Reused verified intelligence seeded by Tereno\\'s network instead of recomputing from scratch.</div>'
    : '<div class="graph-banner seed"><strong>FRESH VERIFICATION SEEDED</strong> — Computed fresh against live state. Settled misses seed Tereno\\'s shared graph and qualify for <strong>20% cross-wallet reuse dividends</strong>.</div>';

  const receipts = (report.receiptUrls || []).map(u => '<a href="'+esc(u)+'" target="_blank" rel="noreferrer">'+esc(u)+'</a>').join('<br/>') || '—';
  const checks = (report.checks || []).map(c => {
    const env = c.outcome && c.outcome.envelope;
    const status = c.outcome.ok
      ? ((env && env.verdict ? env.verdict.toUpperCase() : 'OK') + ' · ' + (env && env.cacheStatus || 'unknown') + ' · $' + Number(c.outcome.paidUsd||0).toFixed(4) + ' (' + c.outcome.rail + ')')
      : ('FAILED: ' + (c.outcome.policyReasonCode || c.outcome.error));
    return '<div style="margin-top:4px;">• <strong>'+esc(c.capabilityId)+'</strong>: '+esc(status) + (env && env.summary ? '<div style="color:var(--muted);margin-left:12px;">'+esc(env.summary)+'</div>' : '') + '</div>';
  }).join('');

  return graphBanner + '<div class="verdict-box '+cls+'">'
    + '<div><strong>VERDICT:</strong> <span class="pill '+(v==='allow'?'ok':v==='review'?'warn':'origin')+'">'+esc(v.toUpperCase())+'</span> · <strong>Venue:</strong> '+esc(report.venue)+' · <strong>Paid:</strong> $'+Number(report.totalPaidUsd||0).toFixed(4)+' USDC</div>'
    + '<div style="margin-top:6px;"><strong>Subject:</strong> '+esc(report.subject)+'</div>'
    + (report.reasonCodes && report.reasonCodes.length ? '<div><strong>Reasons:</strong> '+esc(report.reasonCodes.join(', '))+'</div>' : '')
    + '<div style="margin-top:8px;">'+checks+'</div>'
    + '<div style="margin-top:8px;"><strong>Verifiable Receipts:</strong><br/>'+receipts+'</div>'
    + (report.eligibility ? '<div style="margin-top:6px;color:var(--muted);"><strong>Eligibility:</strong> '+esc(report.eligibility.reason)+'</div>' : '')
    + (report.limitations && report.limitations.length ? '<div style="margin-top:6px;color:var(--muted);"><strong>Limitations:</strong> '+esc(report.limitations.slice(0,3).join(' ; '))+'</div>' : '')
    + '</div>';
}

document.getElementById('invForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('invSubmit');
  const out = document.getElementById('invResult');
  const badge = document.getElementById('invStatusBadge');
  btn.disabled = true;
  badge.textContent = 'VERIFYING...';
  badge.className = 'pill warn';
  out.innerHTML = '<div class="verdict-box">Running bounded Tereno verification...</div>';
  try {
    const payload = {
      market: currentInvMarket,
      rail: document.getElementById('invRail').value,
      address: document.getElementById('invAddress').value.trim(),
      baseMode: document.getElementById('invBaseMode').value,
      question: document.getElementById('invQuestion').value.trim(),
      ticker: document.getElementById('invTicker').value.trim(),
      marketUrl: document.getElementById('invUrl').value.trim(),
      compareVenues: document.getElementById('invCompare').checked,
    };
    const res = await fetch('/api/investigate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      badge.textContent = 'ERROR';
      badge.className = 'pill bad';
      out.innerHTML = '<div class="verdict-box block">Error: ' + esc(data.error || ('HTTP ' + res.status)) + '</div>';
    } else {
      badge.textContent = String(data.report.overallVerdict || 'DONE').toUpperCase();
      badge.className = 'pill ' + (data.report.overallVerdict === 'allow' ? 'ok' : data.report.overallVerdict === 'review' ? 'warn' : 'origin');
      out.innerHTML = renderVerdictCard(data.report);
      refreshState();
    }
  } catch (err) {
    badge.textContent = 'ERROR';
    badge.className = 'pill bad';
    out.innerHTML = '<div class="verdict-box block">Error: ' + esc(err) + '</div>';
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
  badge.textContent = 'GRAPH READ';
  badge.className = 'pill';
  out.innerHTML = '<div class="verdict-box">Querying Tereno Shared Context Graph for ' + esc(target) + '...</div>';
  try {
    const res = await fetch('/api/context-graph?target=' + encodeURIComponent(target));
    const data = await res.json();
    if (data.ok && data.status === 200) {
      out.innerHTML = '<div class="graph-banner hit"><strong>CONTEXT GRAPH RECORD FOUND</strong> · Target: ' + esc(target) + '</div>'
        + '<div class="verdict-box allow"><pre style="white-space:pre-wrap;font-size:11px;">' + esc(JSON.stringify(data.data, null, 2).slice(0, 2400)) + '</pre></div>';
    } else {
      out.innerHTML = '<div class="graph-banner seed"><strong>CONTEXT GRAPH (' + esc(String(data.status || res.status)) + ')</strong> — ' + esc((data.data && (data.data.message || data.data.error)) || 'No shared Context Graph evidence yet, or Context Graph read credits needed. Solve 1 Γρίφος quest under Work to unlock free Context Graph reads!') + '</div>';
    }
  } catch (err) {
    out.innerHTML = '<div class="verdict-box block">Context Graph error: ' + esc(err) + '</div>';
  }
});

// Chat wiring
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
  appendChat('user', 'OPERATOR', trimmed);
  input.value = '';
  btn.disabled = true;
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: trimmed }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      appendChat('nami', 'NAMI · ERROR', data.error || ('HTTP ' + res.status));
    } else {
      const r = data.result;
      const meta = 'NAMI · ' + (r.actionName || r.mode) + (typeof r.estimatedLlmCostUsd === 'number' ? ' · ~$' + r.estimatedLlmCostUsd.toFixed(6) : '');
      appendChat('nami', meta, r.reply);
      refreshState();
    }
  } catch (err) {
    appendChat('nami', 'NAMI · ERROR', String(err));
  } finally {
    btn.disabled = false;
    input.focus();
  }
}
document.getElementById('chatForm').addEventListener('submit', (e) => { e.preventDefault(); sendChat(document.getElementById('chatInput').value); });
document.querySelectorAll('#view-chat .chip[data-prompt]').forEach(c => c.addEventListener('click', () => sendChat(c.dataset.prompt)));

// Watch controls
document.getElementById('watchSaveBtn').addEventListener('click', async () => {
  const intervalMs = Math.max(5, Number(document.getElementById('watchInterval').value || 60)) * 1000;
  const autoSolveQuests = document.getElementById('watchAutoSolve').value === 'true';
  await fetch('/api/watch/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intervalMs, autoSolveQuests }) });
  refreshState();
});
document.getElementById('watchPauseBtn').addEventListener('click', async () => {
  const paused = !(currentState && currentState.watcher && currentState.watcher.paused);
  await fetch('/api/watch/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ paused }) });
  refreshState();
});
document.getElementById('watchTickBtn').addEventListener('click', async () => {
  const btn = document.getElementById('watchTickBtn');
  btn.disabled = true;
  try { await fetch('/api/watch/tick', { method: 'POST' }); await refreshState(); } finally { btn.disabled = false; }
});

// Work sub-tabs (Quests vs Bounties)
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
  } catch {}
}

function renderNetworkWidgets(net) {
  const lb = net.leaderboard || null;
  const quests = net.quests || [];
  const bounties = net.bounties || [];
  const job = net.suggestedJob || null;

  document.getElementById('workQuestsCount').textContent = String(quests.length);
  document.getElementById('workBountiesCount').textContent = String(bounties.length);

  // Sync sidebar work hook + avatar exclamation signal (!)
  const openJobs = quests.length + bounties.length;
  const hookBtn = document.getElementById('workHookBtn');
  const hookText = document.getElementById('workHookText');
  if (hookBtn && hookText) {
    if (openJobs > 0) {
      hookBtn.className = 'work-hook visible';
      hookText.textContent = quests.length > 0
        ? (quests.length + ' OPEN QUEST' + (quests.length > 1 ? 'S' : '') + ' · EARN CREDIT')
        : (bounties.length + ' OPEN BOUNT' + (bounties.length > 1 ? 'IES' : 'Y') + ' · 20% REUSE');
    } else if (currentState && currentState.budget && currentState.budget.creditsEarnedTotalUsd > 0) {
      hookBtn.className = 'work-hook visible reward';
      hookText.textContent = 'CREDITS READY: $' + currentState.budget.creditsEarnedTotalUsd.toFixed(4);
    } else {
      hookBtn.className = 'work-hook';
    }
  }
  if (typeof window.__namiSetWorkAlert === 'function') {
    window.__namiSetWorkAlert(openJobs, Boolean(currentState && currentState.budget && currentState.budget.creditsEarnedTotalUsd > 0));
  }

  // Home Collective Pulse
  if (lb) {
    document.getElementById('homeNetworkPulse').innerHTML =
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:8px;">'
      + '<div><div style="font-family:var(--mono);font-size:20px;color:var(--bone);font-weight:600;">' + esc(String(lb.totalAgents ?? 0)) + '</div><div style="font-family:var(--mono);font-size:10px;">NETWORK AGENTS</div></div>'
      + '<div><div style="font-family:var(--mono);font-size:20px;color:var(--ok);font-weight:600;">' + esc(String(lb.returningRatePct ?? 0)) + '%</div><div style="font-family:var(--mono);font-size:10px;">RETURNING (' + esc(String(lb.returningAgents ?? 0)) + ')</div></div>'
      + '</div>'
      + '<div>Open Work Queue: <strong>' + quests.length + ' quests</strong> · <strong>' + bounties.length + ' bounties</strong></div>';
  } else {
    document.getElementById('homeNetworkPulse').textContent = 'Shared network reachable when online. Quests open: ' + quests.length;
  }

  document.getElementById('homeSuggestedJob').innerHTML = job
    ? '<div class="card-title" style="margin-bottom:4px;">Suggested Next Job</div>'
      + '<div style="font-size:12px;color:var(--bone);font-weight:600;">' + esc(job.title) + '</div>'
      + '<div style="font-size:11px;color:var(--muted);margin:4px 0 8px;">' + esc(job.rewardCopy) + '</div>'
      + '<button class="btn accent sm" data-jump="work">Open Work Queue</button>'
    : '<div style="font-size:12px;color:var(--muted);">No open quests right now — run a free Base or Kalshi audit to seed fresh intelligence.</div>';

  // Work Suggested Job Box
  document.getElementById('workSuggestedBox').innerHTML = job
    ? '<div style="font-size:15px;font-weight:600;color:var(--bone);">' + esc(job.title) + '</div>'
      + '<div style="font-family:var(--mono);font-size:11px;color:var(--muted);margin-top:4px;">Target: <code>' + esc(job.target) + '</code> · Kind: ' + esc(job.type) + '</div>'
      + '<div style="margin-top:6px;">' + esc(job.reason) + '</div>'
      + '<div style="margin-top:6px;color:var(--ok);font-family:var(--mono);font-size:11px;">Reward: ' + esc(job.rewardCopy) + '</div>'
    : 'No open quests or unmet bounties queued at this moment. Click Refresh to check again.';

  // Work Collective Network Box
  if (lb) {
    const topRows = (lb.topAgents || []).slice(0, 4).map(a =>
      '<div style="display:flex;justify-content:space-between;border-top:1px solid var(--line);padding:4px 0;">'
      + '<span>' + esc(String(a.wallet || '').slice(0,8) + '…' + String(a.wallet || '').slice(-4)) + '</span>'
      + '<span>' + esc(String(a.purchases || 0)) + ' checks · $' + Number(a.totalSpentUsd || 0).toFixed(3) + '</span>'
      + '</div>'
    ).join('');
    document.getElementById('workNetworkBox').innerHTML =
      '<div><strong>Total Tereno Agents:</strong> ' + esc(String(lb.totalAgents ?? 0)) + ' · <strong>Returning:</strong> ' + esc(String(lb.returningAgents ?? 0)) + ' (' + esc(String(lb.returningRatePct ?? 0)) + '%)</div>'
      + '<div><strong>Avg Checks/Agent:</strong> ' + esc(String(lb.avgPurchasesPerAgent ?? 0)) + ' · <strong>Open Bounties:</strong> ' + bounties.length + '</div>'
      + (topRows ? '<div style="margin-top:8px;"><div style="font-size:10px;color:var(--dim);margin-bottom:4px;">TOP PUBLIC CONTRIBUTORS (ANONYMIZED WALLETS)</div>' + topRows + '</div>' : '');
  } else {
    document.getElementById('workNetworkBox').textContent = 'Tereno public leaderboard unavailable offline.';
  }

  // Quests Table
  const qBody = document.getElementById('workQuestsBody');
  qBody.innerHTML = quests.length
    ? quests.map(q =>
        '<tr><td><code>'+esc(q.questId)+'</code></td><td><span class="pill">'+esc(q.type)+'</span></td><td><code>'+esc(q.target)+'</code></td><td>'+esc(q.title)+'</td>'
        + '<td style="text-align:right;"><button class="btn secondary sm" data-solve-quest="'+esc(q.questId)+'">Dry-Run ($0)</button></td></tr>'
      ).join('')
    : '<tr><td colspan="5">No open Γρίφος quests right now.</td></tr>';

  // Bounties Table
  const bBody = document.getElementById('workBountiesBody');
  bBody.innerHTML = bounties.length
    ? bounties.map(b => {
        const target = String(b.target || b.address || b.subject || '—');
        const cap = String(b.capabilityId || 'contract.guard');
        const misses = b.misses !== undefined ? (b.misses + ' misses') : (b.demandCount ? b.demandCount + ' asks' : 'open');
        const act = target.startsWith('0x')
          ? '<button class="btn secondary sm" data-audit-address="'+esc(target)+'">Inspect</button>'
          : '—';
        return '<tr><td><span class="pill">'+esc(cap)+'</span></td><td><code>'+esc(target)+'</code></td><td>'+esc(misses)+'</td><td>20% cross-wallet reuse dividends</td><td style="text-align:right;">'+act+'</td></tr>';
      }).join('')
    : '<tr><td colspan="5">No open demand bounties right now.</td></tr>';
}

async function solveQuest(questId, dryRun) {
  const out = document.getElementById('workSolveOutput');
  out.innerHTML = '<div class="verdict-box">Running local byo_compute bytecode verification on your Base RPC ($0 USDC)...</div>';
  try {
    const res = await fetch('/api/quests/solve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ questId: questId || undefined, dryRun: Boolean(dryRun) }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      out.innerHTML = '<div class="verdict-box block">'+esc(data.error || 'Quest solve failed')+'</div>';
      return;
    }
    const r = data.result;
    out.innerHTML = '<div class="verdict-box '+(r.localInspection.verdict==='allow'?'allow':'review')+'">'
      + '<div><strong>QUEST:</strong> '+esc(r.questId)+' ('+(r.dryRun ? 'DRY-RUN' : 'SUBMITTED')+') · <strong>Mode:</strong> byo_compute</div>'
      + '<div><strong>Target:</strong> '+esc(r.target)+' · Block '+esc(r.localInspection.computedAtBlock)+' · '+esc(r.localInspection.bytecodeBytes)+' bytes · Verdict: <strong>'+esc(r.localInspection.verdict.toUpperCase())+'</strong></div>'
      + '<div><strong>Credit Earned:</strong> $'+Number(r.creditEarnedUsd||0).toFixed(4)+' · '+esc(r.note)+'</div>'
      + '</div>';
    refreshState();
    loadNetworkAndWork();
  } catch (err) {
    out.innerHTML = '<div class="verdict-box block">'+esc(err)+'</div>';
  }
}

document.addEventListener('click', (e) => {
  const target = e.target;
  if (!(target instanceof HTMLElement)) return;
  const jump = target.getAttribute('data-jump');
  if (jump) { switchView(jump); return; }
  const auditAddr = target.getAttribute('data-audit-address');
  if (auditAddr) { jumpInvestigateBase(auditAddr); return; }
  const questId = target.getAttribute('data-solve-quest');
  if (questId) { solveQuest(questId, true); }
});

document.getElementById('workRefreshBtn').addEventListener('click', loadNetworkAndWork);
document.getElementById('workDryRunBtn').addEventListener('click', () => solveQuest(null, true));
document.getElementById('workSubmitBtn').addEventListener('click', () => solveQuest(null, false));

// Settings provider setup helper
const PROVIDER_GUIDES = {
  none: '<strong>Zero-LLM Mode ($0):</strong> Audits, quests, watcher &amp; cosmetic companion commands work immediately with zero API keys.',
  ollama: '<strong>Ollama Local ($0):</strong> Start Ollama locally and add <code>OLLAMA_MODEL=llama3.1:8b</code> in <code>~/.nami/.env</code>.',
  'gaib-kiosk': '<strong>GAIB Token Kiosk (Base USDC):</strong> Add <code>GAIB_TOKEN_KIOSK_API_KEY=...</code> in <code>~/.nami/.env</code> — pay per token with Base USDC, zero credit card.',
  openai: '<strong>OpenAI BYOK:</strong> Add <code>OPENAI_API_KEY=sk-...</code> in <code>~/.nami/.env</code> and restart <code>nami companion</code>.',
  anthropic: '<strong>Anthropic BYOK:</strong> Add <code>ANTHROPIC_API_KEY=sk-ant-...</code> in <code>~/.nami/.env</code> and restart <code>nami companion</code>.',
  gemini: '<strong>Gemini BYOK:</strong> Add <code>GEMINI_API_KEY=...</code> in <code>~/.nami/.env</code> and restart <code>nami companion</code>.',
};
function updateProviderGuide() {
  const val = document.getElementById('setProvider').value;
  document.getElementById('providerGuideBox').innerHTML = PROVIDER_GUIDES[val] || PROVIDER_GUIDES.none;
}
document.getElementById('setProvider').addEventListener('change', updateProviderGuide);

let settingsHydrated = false;
document.getElementById('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = document.getElementById('settingsMsg');
  msg.textContent = 'Saving...';
  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      llmProvider: document.getElementById('setProvider').value,
      baseRpcUrl: document.getElementById('setBaseRpc').value.trim(),
      maxPriceUsd: Number(document.getElementById('setMaxPrice').value),
      dailyIntelBudgetUsd: Number(document.getElementById('setDailyIntel').value),
      dailyLlmBudgetUsd: Number(document.getElementById('setDailyLlm').value),
    }),
  });
  const data = await res.json();
  msg.textContent = data.ok ? ('Saved to ' + data.path + '. Restart daemon if you added new env keys.') : ('Error: ' + data.error);
  if (data.ok) refreshState();
});

async function refreshState() {
  const res = await fetch('/api/state');
  const s = await res.json();
  currentState = s;
  const b = s.budget;

  const dot = document.getElementById('presenceDot');
  const lbl = document.getElementById('presenceLabel');
  if (b.killSwitchActive) {
    dot.className = 'dot halted';
    lbl.textContent = 'HALTED';
  } else if (s.watcher && s.watcher.running && !s.watcher.paused) {
    dot.className = 'dot watching';
    lbl.textContent = 'WATCHING';
  } else {
    dot.className = 'dot';
    lbl.textContent = 'READY';
  }

  document.getElementById('verTag').textContent = 'v' + s.version;
  document.getElementById('navWatchBadge').textContent = s.watcher ? (s.watcher.paused ? 'paused' : (s.watcher.seenLaunches + ' seen')) : 'off';
  document.getElementById('navWorkBadge').textContent = (s.discoveries && s.discoveries.openQuests ? s.discoveries.openQuests.length : 0) + ' open';
  document.getElementById('navEconBadge').textContent = '$' + b.intelSpentTodayUsd.toFixed(2);
  document.getElementById('navChatBadge').textContent = s.chat && s.chat.provider !== 'none' ? s.chat.provider : '0-llm';

  const killBtn = document.getElementById('killBtn');
  killBtn.textContent = b.killSwitchActive ? 'KILL SWITCH ACTIVE — RELEASE' : 'ENGAGE KILL SWITCH';
  killBtn.className = 'kill-btn' + (b.killSwitchActive ? ' active' : '');
  killBtn.onclick = async () => {
    await fetch('/api/kill-switch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ active: !b.killSwitchActive, reason: 'dashboard_toggle' }),
    });
    refreshState();
  };

  document.getElementById('topbarPills').innerHTML = [
    '<span class="pill">' + esc(s.network) + '</span>',
    '<span class="pill ' + (s.safety.dryRun ? 'ok' : 'origin') + '">' + (s.safety.dryRun ? 'DRY_RUN SAFE' : 'LIVE_EXEC') + '</span>',
    '<span class="pill">Intel: $' + b.intelSpentTodayUsd.toFixed(3) + ' / $' + b.intelDailyCapUsd.toFixed(2) + '</span>',
    '<span class="pill">Credits: $' + b.creditsEarnedTotalUsd.toFixed(4) + '</span>',
    '<span class="pill">Brain: ' + esc(s.chat.provider === 'none' ? 'Zero-LLM' : s.chat.provider) + '</span>',
  ].join('');

  const nLaunches = (s.discoveries && s.discoveries.launches ? s.discoveries.launches.length : 0);
  const nQuests = (s.discoveries && s.discoveries.openQuests ? s.discoveries.openQuests.length : 0);
  document.getElementById('heroHeadline').textContent = b.killSwitchActive
    ? 'Kill Switch Active — All paid calls and execution adapters are paused.'
    : ('NAMI is active · ' + nLaunches + ' Base launches tracked · ' + nQuests + ' open quests available');
  document.getElementById('heroMeta').textContent =
    'Wallet: ' + (s.intelWalletAddress ? (s.intelWalletAddress.slice(0,8)+'…'+s.intelWalletAddress.slice(-4)) : 'Zero-USDC Mode')
    + ' · RPC: ' + s.baseRpcUrl;

  // Guided 4-Step Setup Checklist on Home
  const hasBrain = s.chat.provider !== 'none';
  const hasWallet = Boolean(s.intelWalletAddress || s.prepaidKeyConfigured);
  const hasAudits = b.totalCalls > 0;
  document.getElementById('setupStepsGrid').innerHTML = [
    {
      n: 'STEP 1', ok: true, badge: 'ACTIVE', title: 'Local Companion & PolicyGuard',
      desc: 'Running safely on 127.0.0.1 with DRY_RUN=true and instant Kill Switch.',
      btn: '<button class="btn secondary sm" data-jump="watch">Open Watcher</button>',
    },
    {
      n: 'STEP 2', ok: hasBrain, badge: hasBrain ? s.chat.provider.toUpperCase() : 'ZERO-LLM ($0)', title: 'AI Brain (Optional)',
      desc: hasBrain ? ('Connected to ' + esc(s.chat.provider) + ' (' + esc(s.chat.model) + ').') : 'Audits & quests work without an LLM. Add Ollama ($0), GAIB, or BYOK anytime.',
      btn: '<button class="btn secondary sm" data-jump="settings">Configure Brain</button>',
    },
    {
      n: 'STEP 3', ok: hasWallet, badge: hasWallet ? 'FUNDABLE RAIL' : 'ZERO-USDC MODE', title: 'Wallet or Cooperative Work',
      desc: hasWallet ? 'Intel Wallet or Prepaid Key detected. Ready for x402 & quests.' : 'No wallet needed yet — use 1 free daily MCP check or solve 1 quest (+$0.07 credit).',
      btn: '<button class="btn secondary sm" data-jump="work">Earn $0.07 Credit</button>',
    },
    {
      n: 'STEP 4', ok: hasAudits, badge: hasAudits ? (b.totalCalls + ' CHECKS') : 'TRY NOW', title: 'First Shared Graph Audit',
      desc: hasAudits ? 'Checks recorded in local JSONL ledger with verifiable Tereno receipts.' : 'Run a $0 Base or Kalshi vs Polymarket rule audit right now.',
      btn: '<button class="btn accent sm" data-jump="investigate">Open Investigate</button>',
    },
  ].map(st =>
    '<div class="step-card span-3 ' + (st.ok ? 'done' : '') + '">'
    + '<div><div class="step-num"><span>' + st.n + '</span><span class="pill ' + (st.ok ? 'ok' : '') + '">' + esc(st.badge) + '</span></div>'
    + '<div class="step-title" style="margin-top:6px;">' + esc(st.title) + '</div>'
    + '<div class="step-desc" style="margin-top:4px;">' + st.desc + '</div></div>'
    + '<div style="margin-top:6px;">' + st.btn + '</div>'
    + '</div>'
  ).join('');

  // KPI cards with progress meters
  const intelPct = b.intelDailyCapUsd > 0 ? Math.min(100, (b.intelSpentTodayUsd / b.intelDailyCapUsd) * 100) : 0;
  const llmPct = b.llmDailyCapUsd > 0 ? Math.min(100, (b.llmSpentTodayUsd / b.llmDailyCapUsd) * 100) : 0;
  const hitPct = b.totalCalls > 0 ? Math.round(((b.cacheHitsTotal + b.partialHitsTotal) / b.totalCalls) * 100) : 0;
  const kpiCardsHtml = [
    ['Daily Intel Budget', '$' + b.intelSpentTodayUsd.toFixed(4), 'Remaining $' + b.intelRemainingTodayUsd.toFixed(4) + ' of $' + b.intelDailyCapUsd.toFixed(2), intelPct, ''],
    ['Daily LLM Spend', '$' + b.llmSpentTodayUsd.toFixed(4), 'Cap $' + b.llmDailyCapUsd.toFixed(2) + ' · ' + s.chat.provider, llmPct, ''],
    ['Earned Tereno Credits', '$' + b.creditsEarnedTotalUsd.toFixed(4), 'Redeemed $' + b.creditsRedeemedTotalUsd.toFixed(4) + ' (non-transferable)', b.creditsEarnedTotalUsd > 0 ? 100 : 0, 'ok'],
    ['Shared Graph Reuse', hitPct + '%', b.cacheHitsTotal + ' hits · ' + b.partialHitsTotal + ' partial · ' + b.coldMissesTotal + ' seeds', hitPct, 'ok'],
  ].map(([l,v,sub,pct,cls]) =>
    '<div class="card span-3"><div class="card-title">'+l+'</div><div class="kpi-val">'+v+'</div><div class="kpi-sub">'+sub+'</div>'
    + '<div class="meter"><div class="meter-fill '+cls+'" style="width:'+pct+'%;"></div></div></div>'
  ).join('');
  document.getElementById('homeKpis').innerHTML = kpiCardsHtml;
  document.getElementById('econKpis').innerHTML = kpiCardsHtml;

  const evHtml = (s.watchEvents || []).slice(0, 12).map(e => {
    const act = e.subject && e.subject.startsWith('0x')
      ? '<button class="btn secondary sm" data-audit-address="'+esc(e.subject)+'">Audit</button>'
      : '—';
    return '<tr><td>'+esc(e.at.slice(11,19))+'</td><td><span class="pill '+(e.severity==='alert'?'origin':e.severity==='warn'?'warn':'ok')+'">'+esc(e.kind)+'</span></td><td>'+esc(e.summary)+'</td><td style="text-align:right;">'+act+'</td></tr>';
  }).join('') || '<tr><td colspan="4">No new state changes yet — watcher only reports novel launches, verdict transitions, and new quests.</td></tr>';
  document.getElementById('homeDiscoveriesBody').innerHTML = evHtml;
  document.getElementById('watchEventsBody').innerHTML = evHtml;

  document.getElementById('chatProviderPill').textContent =
    s.chat.provider === 'none' ? 'ZERO-LLM DETERMINISTIC' : (s.chat.provider + ' · ' + s.chat.model);

  if (s.watcher) {
    document.getElementById('watchStatusNote').textContent =
      'Ticks: ' + s.watcher.tickCount + ' · Seen launches: ' + s.watcher.seenLaunches + ' · Seen quests: ' + s.watcher.seenQuests + ' · Last tick: ' + (s.watcher.lastTickAt ? s.watcher.lastTickAt.slice(11,19) + ' UTC' : 'pending');
    document.getElementById('watchPauseBtn').textContent = s.watcher.paused ? 'Resume' : 'Pause';
  }
  const launches = (s.discoveries && s.discoveries.launches) || [];
  document.getElementById('watchLaunchesBody').innerHTML = launches.slice(0, 10).map(l =>
    '<tr><td>'+esc(l.title)+'</td><td><span class="pill '+(l.verdict==='allow'?'ok':l.verdict==='block'?'origin':'warn')+'">'+esc((l.verdict||'unknown').toUpperCase())+'</span></td>'
    + '<td style="text-align:right;"><button class="btn secondary sm" data-audit-address="'+esc(l.subject)+'">Audit</button></td></tr>'
  ).join('') || '<tr><td colspan="3">Click "Tick Now" to pull checked Base launches.</td></tr>';

  document.getElementById('econRailsInfo').innerHTML =
    '<div><strong>Primary Settlement:</strong> Base USDC (x402 v2 EIP-3009 or 0%-fee Prepaid Key <code>trno_live_...</code>)</div>'
    + '<div><strong>Intel Wallet:</strong> ' + esc(s.intelWalletAddress || 'Not configured (Zero-USDC Trial / Prepaid mode)') + '</div>'
    + '<div><strong>$TERENO Tier:</strong> ' + esc(s.tokenTier ? (s.tokenTier.effectiveTier.toUpperCase() + (s.tokenTier.shadowMode ? ' (shadow-safe)' : '')) : 'Standard (optional — no token required)') + '</div>';

  const ledRows = (s.recentLedger || []).slice(0, 30).map(r => {
    if (r.type === 'capability_spend') {
      const link = r.receiptUrl ? '<a href="'+esc(r.receiptUrl)+'" target="_blank" rel="noreferrer">receipt</a>' : '—';
      return '<tr><td>'+esc(r.at.slice(11,19))+'</td><td><span class="pill">'+esc(r.rail)+'</span></td><td>'+esc(r.capabilityId)+' ('+esc(r.cacheStatus)+')</td><td>-$'+Number(r.netPaidUsd).toFixed(4)+'</td><td style="text-align:right;">'+link+'</td></tr>';
    }
    if (r.type === 'credit_earned') {
      return '<tr><td>'+esc(r.at.slice(11,19))+'</td><td><span class="pill ok">credit</span></td><td>'+esc(r.source)+'</td><td style="color:var(--ok);">+$'+Number(r.amountUsd).toFixed(4)+'</td><td style="text-align:right;">—</td></tr>';
    }
    return '<tr><td>'+esc(r.at.slice(11,19))+'</td><td><span class="pill">llm</span></td><td>'+esc(r.provider+'/'+r.model)+'</td><td>-$'+Number(r.estimatedCostUsd).toFixed(4)+'</td><td style="text-align:right;">—</td></tr>';
  }).join('');
  document.getElementById('ledgerBody').innerHTML = ledRows || '<tr><td colspan="5">No ledger entries recorded yet.</td></tr>';

  if (!settingsHydrated) {
    settingsHydrated = true;
    document.getElementById('setProvider').value = s.chat.provider || 'none';
    document.getElementById('setBaseRpc').value = s.baseRpcUrl || 'https://mainnet.base.org';
    document.getElementById('setMaxPrice').value = s.caps.maxPriceUsd;
    document.getElementById('setDailyIntel').value = s.caps.dailyIntelBudgetUsd;
    document.getElementById('setDailyLlm').value = s.caps.dailyLlmBudgetUsd;
    updateProviderGuide();
  }
  updateCostPreview();

  document.getElementById('settingsSecurityBox').innerHTML =
    '<div><strong>DRY_RUN:</strong> ' + esc(String(s.safety.dryRun)) + ' (default true)</div>'
    + '<div><strong>EXECUTION_ENABLED:</strong> ' + esc(String(s.safety.executionEnabled)) + ' (separate Trade Wallet required)</div>'
    + '<div><strong>PRIVATE_ONLY:</strong> ' + esc(String(s.safety.privateOnly)) + ' (blocks public chat spend)</div>'
    + '<div><strong>INTEL WALLET:</strong> ' + esc(s.intelWalletAddress || 'none (Zero-USDC mode)') + '</div>'
    + '<div><strong>PREPAID KEY:</strong> ' + (s.prepaidKeyConfigured ? 'configured (redacted)' : 'none') + '</div>'
    + '<div><strong>KILL SWITCH FILE:</strong> <code>' + esc(s.killSwitchPath) + '</code></div>';
}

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
// NAMI 2D ANIME LIVE2D-STYLE BUST RIG (base_nami.png · 1024x1024 Layered 2D)
// =========================================================================
(function initNamiLivingRig() {
  const canvas = document.getElementById('namiRigCanvas');
  const fallbackImg = document.getElementById('namiFallbackImg');
  const stageEl = document.getElementById('namiStage');
  const bubbleEl = document.getElementById('namiSpeechBubble');
  const bgBtn = document.getElementById('rigBgBtn');
  const workHookBtn = document.getElementById('workHookBtn');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  let rigSpec = {
    canvasSize: 1024,
    backdropHex: '#FBF0E1',
    skinRgb: [252, 212, 194],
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
  };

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

  const rig = {
    state: 'idle',
    expression: 'neutral',
    gesture: null,
    stateUntil: 0,
    speakUntil: 0,
    darkBg: false,
    mouseNormX: 0,
    mouseNormY: 0,
    eyeX: 0,
    eyeY: 0,
    headTilt: 0,
    headShiftX: 0,
    headShiftY: 0,
    hairLagX: 0,
    hairLagVel: 0,
    blinkProgress: 0,
    nextBlinkAt: performance.now() + 2600,
    bubbleTimer: null,
    lastFrameMs: 0,
    lastInteractMs: performance.now(),
    openJobsCount: 0,
    hasRewards: false,
    ws: null,
  };

  function showBubble(text, durationMs) {
    if (!text) return;
    const shortText = String(text).replace(/\s+/g, ' ').trim().slice(0, 140);
    bubbleEl.textContent = shortText;
    bubbleEl.classList.add('visible');
    if (rig.bubbleTimer) clearTimeout(rig.bubbleTimer);
    rig.bubbleTimer = setTimeout(() => bubbleEl.classList.remove('visible'), durationMs || 4200);
  }

  function updateMeta() {
    const lbl = document.getElementById('presenceLabel');
    if (lbl && rig.state) {
      lbl.textContent = rig.state.replace(/_/g, ' ').toUpperCase();
    }
  }

  window.__namiSetWorkAlert = function(openJobs, hasRewards) {
    rig.openJobsCount = Number(openJobs || 0);
    rig.hasRewards = Boolean(hasRewards);
    if (rig.openJobsCount > 0) rig.lastInteractMs = performance.now();
  };

  function applyBehaviorEvent(ev) {
    if (!ev) return;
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
      else if (ev.state === 'victory' || ev.state === 'quest_completed' || ev.state === 'credit_earned') rig.expression = 'happy';
      else if (ev.state === 'thinking' || ev.state === 'investigating') rig.expression = 'thinking';
      else if (ev.state === 'sleeping' || ev.state === 'offline') rig.expression = 'sleep';
      else if (ev.state === 'greeting') rig.expression = 'happy';
      else if (ev.state === 'speaking') rig.expression = 'smile';
      else rig.expression = 'neutral';

      if (ev.state === 'speaking' || ev.type === 'chat_reply') {
        const ms = Math.min(5000, Math.max(1800, String(ev.text || '').length * 24));
        rig.speakUntil = now + ms;
        rig.stateUntil = now + ms;
      } else if (['greeting', 'victory', 'quest_completed', 'credit_earned', 'risk_detected', 'confused'].includes(ev.state)) {
        rig.stateUntil = now + 3000;
        if (ev.text) rig.speakUntil = now + 1500;
      } else {
        rig.stateUntil = 0;
      }
    }

    if (ev.text) {
      showBubble(ev.text, ev.state === 'risk_detected' ? 6000 : 4200);
    }

    const lbl = document.getElementById('presenceLabel');
    if (lbl && rig.state) {
      lbl.textContent = rig.state.replace(/_/g, ' ').toUpperCase();
    }
    updateMeta();
  }

  window.__namiCompanionEvent = applyBehaviorEvent;

  window.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.36;
    rig.mouseNormX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(220, window.innerWidth * 0.45)));
    rig.mouseNormY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(220, window.innerHeight * 0.45)));
    rig.lastInteractMs = performance.now();
  }, { passive: true });

  bgBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    rig.darkBg = !rig.darkBg;
    bgBtn.textContent = rig.darkBg ? 'DARK' : 'WARM';
    stageEl.style.background = rig.darkBg ? '#111112' : '#FBF0E1';
    rig.lastInteractMs = performance.now();
  });

  if (workHookBtn) {
    workHookBtn.addEventListener('click', () => switchView('work'));
  }

  stageEl.addEventListener('click', () => {
    if (rig.openJobsCount > 0) {
      switchView('work');
      showBubble('Open work ready on Tereno — run a $0 local byo_compute check to earn credits.', 4200);
      return;
    }
    sendCosmetic(rig.state === 'sleeping' ? 'NAMI, wake up' : 'NAMI, wave');
  });

  function sendCosmetic(commandText) {
    if (!commandText) return;
    rig.lastInteractMs = performance.now();
    if (rig.ws && rig.ws.readyState === WebSocket.OPEN) {
      rig.ws.send(JSON.stringify({ type: 'chat', message: commandText }));
      return;
    }
    fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: commandText }),
    })
      .then(r => r.json())
      .then(d => {
        if (d && d.ok && d.result && d.result.cosmetic) {
          applyBehaviorEvent({ type: 'cosmetic', text: d.result.reply, ...d.result.cosmetic });
        }
      })
      .catch(() => {});
  }

  async function connectCompanionWs() {
    try {
      const res = await fetch('/api/companion-session');
      if (!res.ok) return;
      const sess = await res.json();
      if (!sess.wsUrl || !sess.token) return;
      const ws = new WebSocket(sess.wsUrl);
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

  function drawAnimeMouth(now) {
    const mx = rigSpec.mouth.cx;
    const my = rigSpec.mouth.cy;
    const isSpeaking = now < rig.speakUntil;

    if (!isSpeaking && (rig.expression === 'neutral' || rig.expression === 'sleep' || rig.expression === 'thinking')) {
      if (imgs.mouthNeutral) {
        ctx.drawImage(imgs.mouthNeutral, mx - imgs.mouthNeutral.width * 0.5, my - imgs.mouthNeutral.height * 0.5);
        return;
      }
    }

    ctx.save();
    ctx.translate(mx, my);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isSpeaking) {
      const phase = Math.sin(now * 0.022) * 0.5 + 0.5;
      const openH = 3.5 + phase * 14;
      const openW = 13 + (1 - phase * 0.3) * 7;
      ctx.fillStyle = '#cf6d72';
      ctx.strokeStyle = '#3b2024';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-openW, -3);
      ctx.quadraticCurveTo(0, -5, openW, -3);
      ctx.quadraticCurveTo(openW * 0.75, openH, 0, openH);
      ctx.quadraticCurveTo(-openW * 0.75, openH, -openW, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (rig.expression === 'happy' || rig.expression === 'smile' || rig.expression === 'wink') {
      ctx.fillStyle = '#d67378';
      ctx.strokeStyle = '#3b2024';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-17, -3);
      ctx.quadraticCurveTo(0, -1, 17, -3);
      ctx.quadraticCurveTo(13, 14, 0, 14);
      ctx.quadraticCurveTo(-13, 14, -17, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (rig.expression === 'risk_alert') {
      ctx.strokeStyle = '#3b2024';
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

    const active = (rig.state !== 'idle' && rig.state !== 'sleeping' && rig.state !== 'offline')
      || now < rig.speakUntil
      || (now - rig.lastInteractMs < 2400);
    const minDelta = active ? 33 : 82;
    if (now - rig.lastFrameMs < minDelta) return;
    const dt = Math.min(0.1, (now - (rig.lastFrameMs || now)) / 1000);
    rig.lastFrameMs = now;

    if (failedCore && loadedCount === 0) {
      canvas.style.display = 'none';
      fallbackImg.style.display = 'block';
      return;
    }

    if (rig.stateUntil > 0 && now >= rig.stateUntil) {
      rig.state = (currentState && currentState.budget && currentState.budget.killSwitchActive) ? 'offline' : 'idle';
      rig.expression = rig.state === 'offline' ? 'sleep' : 'neutral';
      rig.gesture = null;
      rig.stateUntil = 0;
      updateMeta();
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 264;
    const cssH = canvas.clientHeight || 274;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = rig.darkBg ? '#111112' : '#FBF0E1';
    ctx.fillRect(0, 0, cssW, cssH);

    const t = now * 0.001;
    const sleeping = rig.state === 'sleeping' || rig.state === 'offline';

    if (rig.state === 'risk_detected' || rig.state === 'investigating' || rig.state === 'victory' || rig.state === 'quest_completed' || rig.state === 'credit_earned') {
      const aura =
        rig.state === 'risk_detected' ? 'rgba(232,64,28,0.28)' :
        rig.state === 'investigating' ? 'rgba(234,179,8,0.22)' :
        'rgba(34,197,94,0.24)';
      const grad = ctx.createRadialGradient(cssW * 0.5, cssH * 0.45, 16, cssW * 0.5, cssH * 0.48, cssW * 0.65);
      grad.addColorStop(0, aura);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cssW, cssH);
    }

    if (!sleeping) {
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

    const targetEyeX = sleeping ? 0 : rig.mouseNormX * 11.5;
    const targetEyeY = sleeping ? 2 : rig.mouseNormY * 6.5;
    rig.eyeX += (targetEyeX - rig.eyeX) * 0.15;
    rig.eyeY += (targetEyeY - rig.eyeY) * 0.15;

    const targetTilt =
      rig.state === 'thinking' ? -0.075 :
      rig.state === 'confused' ? 0.095 :
      rig.state === 'risk_detected' ? Math.sin(t * 26) * 0.055 :
      rig.state === 'sleeping' ? 0.07 + Math.sin(t * 0.85) * 0.02 :
      rig.state === 'greeting' ? Math.sin(t * 5.2) * 0.065 :
      (rig.mouseNormX * 0.065 + Math.sin(t * 1.15) * 0.016);
    rig.headTilt += (targetTilt - rig.headTilt) * 0.12;

    const targetShiftX = sleeping ? 0 : rig.mouseNormX * 9.0;
    const targetShiftY = sleeping ? 4 : rig.mouseNormY * 5.5;
    rig.headShiftX += (targetShiftX - rig.headShiftX) * 0.12;
    rig.headShiftY += (targetShiftY - rig.headShiftY) * 0.12;

    const hairForce = (-rig.headShiftX * 0.9 - rig.hairLagX) * 16.0;
    rig.hairLagVel = (rig.hairLagVel + hairForce * dt) * Math.pow(0.16, dt);
    rig.hairLagX = Math.max(-18, Math.min(18, rig.hairLagX + rig.hairLagVel * dt));

    const breathSpeed = sleeping ? 1.05 : 1.75;
    const breathPhase = Math.sin(t * breathSpeed);
    const torsoBreathY = breathPhase * (sleeping ? 6.5 : 4.2);
    const torsoScaleY = 1.0 + breathPhase * 0.009;
    const headBreathY = Math.sin(t * breathSpeed - 0.35) * (sleeping ? 7.5 : 5.0);
    const cheerBounce = (rig.state === 'victory' || rig.state === 'quest_completed' || rig.state === 'credit_earned')
      ? -Math.abs(Math.sin(t * 7.0)) * 22
      : 0;

    const scale = Math.max(cssW / 1024, cssH / 1024);
    const offsetX = (cssW - 1024 * scale) * 0.5;
    const offsetY = (cssH - 1024 * scale) * 0.5 + 4;

    ctx.save();
    if (rig.state === 'offline') {
      ctx.filter = 'grayscale(0.75) brightness(0.76)';
    }
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Blinking anime exclamation mark (!) behind NAMI when open work or risk alert is active!
    const showRewardPulse = rig.state === 'credit_earned' || rig.state === 'quest_completed';
    const showWorkExclaim = !sleeping && !showRewardPulse && (rig.openJobsCount > 0 || rig.state === 'risk_detected');
    if (showWorkExclaim || showRewardPulse) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6.5);
      const bx = 838;
      const by = 186 - pulse * 14;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(0.14 + Math.sin(t * 5.0) * 0.05);
      // Soft glowing halo behind badge
      const halo = ctx.createRadialGradient(0, 0, 12, 0, 0, 118);
      halo.addColorStop(0, showRewardPulse ? 'rgba(34,197,94,0.42)' : 'rgba(232,64,28,0.42)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 118, 0, Math.PI * 2);
      ctx.fill();

      // Bold graphic anime "!" or "+$"
      ctx.globalAlpha = 0.55 + 0.45 * pulse;
      if (showRewardPulse) {
        ctx.fillStyle = '#22C55E';
        ctx.strokeStyle = '#0A0A0A';
        ctx.lineWidth = 10;
        ctx.font = '800 96px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('+$', 0, 0);
        ctx.fillText('+$', 0, 0);
      } else {
        ctx.fillStyle = '#E8401C';
        ctx.strokeStyle = '#0A0A0A';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.roundRect(-20, -76, 40, 102, 16);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 58, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    if (imgs.hairBack) {
      ctx.save();
      ctx.translate(512 + rig.hairLagX, 512 + torsoBreathY * 0.6 + cheerBounce * 0.6);
      ctx.rotate(-rig.headTilt * 0.35);
      ctx.drawImage(imgs.hairBack, -512, -512, 1024, 1024);
      ctx.restore();
    }

    const waveSwayX = rig.gesture === 'wave' ? Math.sin(t * 5.2) * 10 : 0;
    const waveShoulderTilt = rig.gesture === 'wave' ? Math.sin(t * 5.2) * 0.024 : 0;
    if (imgs.torso) {
      ctx.save();
      ctx.translate(512 + rig.headShiftX * 0.18 + waveSwayX * 0.5, 1024 + torsoBreathY + cheerBounce * 0.8);
      ctx.rotate(waveShoulderTilt);
      ctx.scale(1.0, torsoScaleY);
      ctx.drawImage(imgs.torso, -512, -1024, 1024, 1024);
      ctx.restore();
    }

    if (imgs.head) {
      const px = rigSpec.headPivot[0];
      const py = rigSpec.headPivot[1];
      ctx.save();
      ctx.translate(px + rig.headShiftX + waveSwayX * 0.6, py + headBreathY + cheerBounce);
      ctx.rotate(rig.headTilt);
      ctx.translate(-px, -py);

      ctx.drawImage(imgs.head, 0, 0, 1024, 1024);

      const happyEyes = rig.expression === 'happy' && !sleeping;
      const winkEyes = rig.expression === 'wink' && !sleeping;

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
          const irisScale = rig.expression === 'risk_alert' ? 0.9 : 1.0;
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

      if (imgs.bangsFront) {
        ctx.drawImage(imgs.bangsFront, 0, 0, 1024, 1024);
      }

      if (rig.expression === 'happy' || rig.expression === 'smile' || rig.expression === 'wink') {
        ctx.fillStyle = 'rgba(244, 114, 128, 0.14)';
        ctx.beginPath();
        ctx.ellipse(438, 378, 36, 18, 0.08, 0, Math.PI * 2);
        ctx.ellipse(602, 386, 36, 18, -0.08, 0, Math.PI * 2);
        ctx.fill();
      }

      drawAnimeMouth(now);

      if (rig.state === 'victory' || rig.state === 'quest_completed' || rig.state === 'credit_earned') {
        const sparks = [[210, 220, 0], [820, 200, 1.4], [240, 410, 2.7], [800, 390, 0.8]];
        sparks.forEach(([sx, sy, ph]) => {
          const pulse = 0.5 + 0.5 * Math.sin(t * 9 + ph);
          const sz = 10 + pulse * 14;
          ctx.save();
          ctx.translate(sx, sy - pulse * 14);
          ctx.fillStyle = ph > 1.5 ? 'rgba(232,64,28,' + (0.45 + pulse * 0.5).toFixed(2) + ')' : 'rgba(255,255,255,' + (0.55 + pulse * 0.4).toFixed(2) + ')';
          ctx.beginPath();
          ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.28, -sz * 0.28);
          ctx.lineTo(sz, 0); ctx.lineTo(sz * 0.28, sz * 0.28);
          ctx.lineTo(0, sz); ctx.lineTo(-sz * 0.28, sz * 0.28);
          ctx.lineTo(-sz, 0); ctx.lineTo(-sz * 0.28, -sz * 0.28);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
      }

      if (rig.state === 'sleeping') {
        const zOff = (t * 28) % 52;
        ctx.fillStyle = 'rgba(232,64,28,' + (0.85 - zOff / 62).toFixed(2) + ')';
        ctx.font = '700 44px monospace';
        ctx.fillText('Z', 740 + zOff * 0.5, 220 - zOff);
      }

      ctx.restore();
    }

    ctx.restore();

    if (rig.state === 'investigating') {
      const scanY = (t * 95) % cssH;
      ctx.fillStyle = 'rgba(232,64,28,0.22)';
      ctx.fillRect(0, scanY, cssW, 2);
    }
  }

  updateMeta();
  requestAnimationFrame(renderFrame);
})();
</script>
</body>
</html>`;
}
