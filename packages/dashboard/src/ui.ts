/**
 * Agent-Centric 7-View Product Experience for NAMI (Milestone 5).
 * Aesthetic: Tereno mineral black (#0A0A0A), warm bone/ivory (#F7F5F0),
 * vermilion (#E8401C) strictly for provenance/origin.
 *
 * Views: Home · Chat · Investigate · Watch · Work · Economy (Console) · Settings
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
    --bg-elev: #111111;
    --bg-card: #151514;
    --bone: #F7F5F0;
    --muted: #9A968E;
    --line: #252422;
    --origin: #E8401C;
    --ok: #22C55E;
    --warn: #EAB308;
    --bad: #EF4444;
    --mono: ui-monospace, SFMono-Regular, "IBM Plex Mono", Menlo, Monaco, Consolas, monospace;
    --sans: "Instrument Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; background: var(--bg); color: var(--bone); font-family: var(--sans); }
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
  .companion-card {
    border: 1px solid var(--line);
    background: var(--bg);
    overflow: hidden;
  }
  .portrait-wrap {
    position: relative;
    background: #FBF0E1;
    aspect-ratio: 1 / 1.04;
    overflow: hidden;
    cursor: pointer;
    user-select: none;
  }
  .portrait-wrap canvas {
    width: 100%;
    height: 100%;
    display: block;
  }
  .portrait-wrap img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: none;
  }
  .rig-mode-btn {
    position: absolute;
    top: 10px;
    right: 10px;
    background: rgba(10,10,10,0.84);
    color: var(--muted);
    border: 1px solid var(--line);
    font-family: var(--mono);
    font-size: 9px;
    letter-spacing: 0.08em;
    padding: 4px 7px;
    cursor: pointer;
    text-transform: uppercase;
  }
  .rig-mode-btn:hover { color: var(--bone); border-color: var(--bone); }
  .speech-bubble {
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 10px;
    background: rgba(10,10,10,0.92);
    border: 1px solid var(--line);
    border-left: 2px solid var(--origin);
    color: var(--bone);
    font-family: var(--mono);
    font-size: 10px;
    line-height: 1.45;
    padding: 7px 9px;
    opacity: 0;
    transform: translateY(6px);
    transition: opacity 0.2s ease, transform 0.2s ease;
    pointer-events: none;
  }
  .speech-bubble.visible { opacity: 1; transform: translateY(0); }
  .companion-actions {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    border-top: 1px solid var(--line);
    background: #0d0d0d;
  }
  .cosmetic-btn {
    background: transparent;
    border: none;
    border-right: 1px solid var(--line);
    color: var(--muted);
    font-family: var(--mono);
    font-size: 9px;
    letter-spacing: 0.05em;
    padding: 7px 2px;
    cursor: pointer;
    text-transform: uppercase;
  }
  .cosmetic-btn:last-child { border-right: none; }
  .cosmetic-btn:hover { color: var(--bone); background: #181817; }
  .cosmetic-btn.active { color: var(--origin); }
  .presence-tag {
    position: absolute;
    top: 10px;
    left: 10px;
    background: rgba(10,10,10,0.88);
    color: var(--bone);
    border: 1px solid var(--line);
    font-family: var(--mono);
    font-size: 10px;
    letter-spacing: 0.1em;
    padding: 4px 8px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    text-transform: uppercase;
  }
  .dot { width: 7px; height: 7px; background: var(--ok); display: inline-block; }
  .dot.halted { background: var(--origin); }
  .dot.watching { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
  .companion-meta { padding: 12px; border-top: 1px solid var(--line); }
  .companion-name { font-family: var(--mono); font-size: 15px; font-weight: 700; letter-spacing: 0.14em; display: flex; align-items: center; justify-content: space-between; }
  .companion-sub { font-size: 11px; color: var(--muted); margin-top: 4px; line-height: 1.4; }
  .powered { font-family: var(--mono); font-size: 10px; color: var(--origin); letter-spacing: 0.08em; margin-top: 6px; text-transform: uppercase; }

  nav { display: flex; flex-direction: column; gap: 4px; }
  .nav-btn {
    background: transparent;
    border: 1px solid transparent;
    color: var(--muted);
    text-align: left;
    padding: 10px 12px;
    font-family: var(--mono);
    font-size: 12px;
    letter-spacing: 0.06em;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: space-between;
    text-transform: uppercase;
  }
  .nav-btn:hover { color: var(--bone); border-color: var(--line); }
  .nav-btn.active { color: var(--bone); background: var(--bg-card); border-color: var(--line); border-left: 3px solid var(--origin); }
  .nav-badge { font-size: 10px; color: var(--muted); }

  .rail-footer { margin-top: auto; border-top: 1px solid var(--line); padding-top: 12px; font-family: var(--mono); font-size: 10px; color: var(--muted); line-height: 1.6; }

  /* Main Workspace */
  main { display: flex; flex-direction: column; min-width: 0; }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 10;
    background: rgba(10,10,10,0.92);
    backdrop-filter: blur(8px);
    border-bottom: 1px solid var(--line);
    padding: 12px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .topbar-status { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-family: var(--mono); font-size: 11px; }
  .pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid var(--line); background: var(--bg-card); font-family: var(--mono); font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
  .pill.origin { border-color: var(--origin); color: var(--origin); }
  .pill.ok { border-color: var(--ok); color: var(--ok); }
  .pill.warn { border-color: var(--warn); color: var(--warn); }
  .pill.bad { border-color: var(--bad); color: var(--bad); }

  .kill-btn {
    border: 1px solid var(--origin);
    background: transparent;
    color: var(--bone);
    padding: 8px 14px;
    font-family: var(--mono);
    font-size: 11px;
    letter-spacing: 0.08em;
    cursor: pointer;
    text-transform: uppercase;
  }
  .kill-btn.active { background: var(--origin); color: #0A0A0A; font-weight: 700; }

  .content { padding: 24px; max-width: 1120px; width: 100%; }
  .view { display: none; }
  .view.active { display: block; }

  h2 { font-family: var(--mono); font-size: 13px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); margin-bottom: 14px; display: flex; align-items: center; gap: 8px; }
  h2::before { content: ""; width: 7px; height: 7px; background: var(--origin); display: inline-block; }

  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; margin-bottom: 20px; }
  .card { background: var(--bg-card); border: 1px solid var(--line); padding: 16px; }
  .card-title { font-family: var(--mono); font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 8px; }
  .kpi-val { font-family: var(--mono); font-size: 24px; font-weight: 600; color: var(--bone); }
  .kpi-sub { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 6px; }

  .hero {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 20px;
    align-items: center;
    background: var(--bg-card);
    border: 1px solid var(--line);
    border-left: 3px solid var(--origin);
    padding: 20px;
    margin-bottom: 20px;
  }
  .hero h3 { font-size: 20px; font-weight: 600; margin-bottom: 8px; }
  .hero p { color: var(--muted); font-size: 13px; line-height: 1.55; max-width: 68ch; }
  .action-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }

  .btn {
    background: var(--bone);
    color: #0A0A0A;
    border: 1px solid var(--bone);
    padding: 8px 14px;
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    cursor: pointer;
  }
  .btn.secondary { background: transparent; color: var(--bone); border-color: var(--line); font-weight: 500; }
  .btn.secondary:hover { border-color: var(--bone); }
  .btn.accent { background: var(--origin); border-color: var(--origin); color: #0A0A0A; }
  .btn:disabled { opacity: 0.45; cursor: wait; }

  table { width: 100%; border-collapse: collapse; font-family: var(--mono); font-size: 12px; }
  th, td { text-align: left; padding: 9px 8px; border-top: 1px solid var(--line); vertical-align: top; }
  th { color: var(--muted); font-weight: 500; border-top: none; font-size: 11px; text-transform: uppercase; }
  a { color: var(--bone); }

  /* Chat */
  .chat-shell { display: flex; flex-direction: column; height: calc(100vh - 150px); min-height: 440px; border: 1px solid var(--line); background: var(--bg-card); }
  .chat-header { padding: 12px 16px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .chat-log { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; background: #0C0C0C; font-family: var(--mono); font-size: 12px; line-height: 1.55; }
  .msg { padding: 10px 12px; border-left: 2px solid var(--line); white-space: pre-wrap; word-break: break-word; }
  .msg.user { border-left-color: var(--muted); background: #161615; }
  .msg.nami { border-left-color: var(--origin); background: #111110; }
  .msg-meta { font-size: 10px; color: var(--muted); margin-bottom: 4px; letter-spacing: 0.06em; text-transform: uppercase; }
  .chat-controls { padding: 12px 16px; border-top: 1px solid var(--line); }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
  .chip { background: transparent; border: 1px solid var(--line); color: var(--muted); padding: 4px 9px; font-family: var(--mono); font-size: 11px; cursor: pointer; }
  .chip:hover { border-color: var(--bone); color: var(--bone); }
  .chat-form { display: flex; gap: 8px; }

  /* Forms */
  .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
  label { font-family: var(--mono); font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  input[type="text"], input[type="number"], select, textarea {
    background: #0B0B0B;
    border: 1px solid var(--line);
    color: var(--bone);
    padding: 9px 11px;
    font-family: var(--mono);
    font-size: 12px;
    width: 100%;
  }
  input:focus, select:focus, textarea:focus { outline: none; border-color: var(--origin); }
  .form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; }
  .verdict-box { margin-top: 16px; border: 1px solid var(--line); background: #0C0C0C; padding: 16px; font-family: var(--mono); font-size: 12px; line-height: 1.6; }
  .verdict-box.allow { border-left: 3px solid var(--ok); }
  .verdict-box.review { border-left: 3px solid var(--warn); }
  .verdict-box.block { border-left: 3px solid var(--origin); }
  .subtabs { display: flex; gap: 6px; margin-bottom: 16px; flex-wrap: wrap; }
  .subtab { background: transparent; border: 1px solid var(--line); color: var(--muted); padding: 7px 12px; font-family: var(--mono); font-size: 11px; text-transform: uppercase; cursor: pointer; }
  .subtab.active { background: var(--bone); color: #0A0A0A; border-color: var(--bone); font-weight: 700; }

  @media (max-width: 860px) {
    body { grid-template-columns: 1fr; }
    aside { position: static; height: auto; }
    .portrait-wrap { aspect-ratio: 16 / 9; }
  }
</style>
</head>
<body>
  <aside>
    <div class="companion-card">
      <div class="portrait-wrap" id="namiStage" title="Click NAMI to interact">
        <canvas id="namiRigCanvas" width="320" height="332"></canvas>
        <img id="namiFallbackImg" src="/assets/nami-avatar.png" alt="NAMI — Autonomous Economic Agent" />
        <div class="presence-tag" id="presenceTag"><span class="dot" id="presenceDot"></span><span id="presenceLabel">READY</span></div>
        <button type="button" class="rig-mode-btn" id="rigBgBtn" title="Toggle Warm / Dark Backdrop">WARM</button>
        <div class="speech-bubble" id="namiSpeechBubble"></div>
      </div>
      <div class="companion-actions" id="cosmeticBar">
        <button type="button" class="cosmetic-btn" data-cosmetic="NAMI, smile">Smile</button>
        <button type="button" class="cosmetic-btn" data-cosmetic="NAMI, wave">Wave</button>
        <button type="button" class="cosmetic-btn" data-cosmetic="NAMI, celebrate">Cheer</button>
        <button type="button" class="cosmetic-btn" data-cosmetic="NAMI, go to sleep" id="sleepToggleBtn">Sleep</button>
        <button type="button" class="cosmetic-btn" id="talkDemoBtn">Test Talk</button>
      </div>
      <div class="companion-meta">
        <div class="companion-name">
          <span>NAMI</span>
          <span id="verTag" style="font-size:10px;color:var(--muted);">v0.1.0</span>
        </div>
        <div class="companion-sub" id="companionOutfitLine">2D Anime Bust · Live Eye Track · IDLE</div>
        <div class="powered">Powered by Tereno</div>
      </div>
    </div>

    <nav id="mainNav">
      <button class="nav-btn active" data-view="home"><span>Home</span><span class="nav-badge" id="navHomeBadge"></span></button>
      <button class="nav-btn" data-view="chat"><span>Chat</span><span class="nav-badge" id="navChatBadge"></span></button>
      <button class="nav-btn" data-view="investigate"><span>Investigate</span><span class="nav-badge">Base·Poly·Kalshi</span></button>
      <button class="nav-btn" data-view="watch"><span>Watch</span><span class="nav-badge" id="navWatchBadge"></span></button>
      <button class="nav-btn" data-view="work"><span>Work</span><span class="nav-badge" id="navWorkBadge"></span></button>
      <button class="nav-btn" data-view="economy"><span>Economy</span><span class="nav-badge" id="navEconBadge"></span></button>
      <button class="nav-btn" data-view="settings"><span>Settings</span><span class="nav-badge">Caps·Keys</span></button>
    </nav>

    <div class="rail-footer">
      <div>Console bound strictly to <strong>127.0.0.1</strong></div>
      <div>No raw private keys ever leave <code>@nami/economics</code>.</div>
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
        <h2>Home // Operator Companion</h2>
        <div class="hero">
          <div>
            <h3 id="heroHeadline">NAMI is standing by on Base, Polymarket &amp; Kalshi.</h3>
            <p id="heroBrief">Checking live budget, recent deduplicated Base launch findings, and open Γρίφος quests...</p>
            <div class="action-row">
              <button class="btn accent" id="recBaseBtn">Run Free Base Audit</button>
              <button class="btn" id="recDiffBtn">Diff Kalshi vs Polymarket</button>
              <button class="btn secondary" data-jump="work">Inspect Open Quests</button>
              <button class="btn secondary" data-jump="chat">Open Chat</button>
            </div>
          </div>
          <div style="text-align:right;font-family:var(--mono);font-size:11px;color:var(--muted);" id="heroMeta"></div>
        </div>

        <div class="grid" id="homeKpis"></div>

        <div class="grid-2">
          <div class="card">
            <div class="card-title">Consolidated Discoveries (Deduplicated)</div>
            <table>
              <thead><tr><th>When</th><th>Signal</th><th>Finding</th><th>Action</th></tr></thead>
              <tbody id="homeDiscoveriesBody"><tr><td colspan="4">Waiting for discoveries...</td></tr></tbody>
            </table>
          </div>
          <div class="card">
            <div class="card-title">Recommended Next Actions</div>
            <div id="homeRecommendations" style="display:flex;flex-direction:column;gap:10px;font-size:13px;"></div>
          </div>
        </div>
      </section>

      <!-- 2. CHAT -->
      <section class="view" id="view-chat">
        <h2>Chat // Contextual Investigation &amp; Reasoning</h2>
        <div class="chat-shell">
          <div class="chat-header">
            <span style="font-family:var(--mono);font-size:12px;">Every paid check &amp; LLM turn passes <strong>PolicyGuard</strong> before execution.</span>
            <span class="pill" id="chatProviderPill">loading...</span>
          </div>
          <div class="chat-log" id="chatLog">
            <div class="msg nami">
              <div class="msg-meta">NAMI · ONLINE</div>
              Ready. Paste a Base 0x contract/token address, ask to audit a Polymarket or Kalshi market (add "compare" for cross-venue CFTC vs UMA diff), or ask for "budget" / "quests".
            </div>
          </div>
          <div class="chat-controls">
            <div class="chips">
              <button type="button" class="chip" data-prompt="show budget">budget</button>
              <button type="button" class="chip" data-prompt="list open quests">open quests</button>
              <button type="button" class="chip" data-prompt="check contract 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913">audit Base USDC</button>
              <button type="button" class="chip" data-prompt="compare KXFEDDECISION-26DEC vs polymarket">diff Kalshi vs Polymarket</button>
              <button type="button" class="chip" data-prompt="NAMI, wave">wave ($0)</button>
              <button type="button" class="chip" data-prompt="NAMI, change your outfit">outfit ($0)</button>
            </div>
            <form id="chatForm" class="chat-form">
              <input id="chatInput" type="text" placeholder="Ask NAMI anything about Base, Polymarket, Kalshi, quests, or budgets..." autocomplete="off" />
              <button id="chatSend" class="btn accent" type="submit">Send</button>
            </form>
          </div>
        </div>
      </section>

      <!-- 3. INVESTIGATE -->
      <section class="view" id="view-investigate">
        <h2>Investigate // Native Market Workflows</h2>
        <div class="subtabs" id="invTabs">
          <button class="subtab active" data-market="base">Base (DeFi &amp; Launches)</button>
          <button class="subtab" data-market="kalshi">Kalshi &amp; Cross-Venue Diff</button>
          <button class="subtab" data-market="polymarket">Polymarket (UMA Oracle)</button>
        </div>

        <div class="card">
          <form id="invForm">
            <div id="invBaseFields">
              <div class="form-row">
                <div class="field">
                  <label>Base Token or Contract Address</label>
                  <input type="text" id="invAddress" value="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" placeholder="0x..." />
                </div>
                <div class="field">
                  <label>Audit Depth</label>
                  <select id="invBaseMode">
                    <option value="contract">contract.guard ($0.01–$0.03 · bytecode/proxy/traps)</option>
                    <option value="launch">token.launch.guard ($0.02–$0.07 · V2/V4 exit sim)</option>
                    <option value="holders">token.holders.guard ($0.01–$0.04 · cabal clusters)</option>
                    <option value="full">Full Bundle (launch + holders + contract)</option>
                  </select>
                </div>
              </div>
            </div>

            <div id="invMarketFields" style="display:none;">
              <div class="field">
                <label>Proposition / Question</label>
                <input type="text" id="invQuestion" value="Will the Federal Reserve cut rates at the December 2026 FOMC meeting?" />
              </div>
              <div class="form-row">
                <div class="field" id="invTickerWrap">
                  <label>Kalshi Ticker (Optional, e.g. KXFEDDECISION-26DEC)</label>
                  <input type="text" id="invTicker" value="KXFEDDECISION-26DEC" placeholder="KX..." />
                </div>
                <div class="field">
                  <label>Market URL (Optional)</label>
                  <input type="text" id="invUrl" placeholder="https://kalshi.com/... or https://polymarket.com/..." />
                </div>
              </div>
              <div class="field" id="invCompareWrap">
                <label><input type="checkbox" id="invCompare" checked style="width:auto;margin-right:6px;" /> Compare Kalshi CFTC vs Polymarket UMA rules (cross-venue diff)</label>
              </div>
            </div>

            <div class="form-row">
              <div class="field">
                <label>Payment / Access Rail</label>
                <select id="invRail">
                  <option value="auto">Auto (Paid Rail if configured, else Free Daily MCP Trial)</option>
                  <option value="free_trial">Free Daily MCP Trial ($0 · 1/day per IP)</option>
                  <option value="credit">Tereno Earned Credits ($0 USDC · EIP-712)</option>
                  <option value="paid">Paid Rail Only (x402 Base USDC / Prepaid Key)</option>
                </select>
              </div>
              <div class="field" style="justify-content:flex-end;">
                <button class="btn accent" type="submit" id="invSubmit">Run Bounded Audit</button>
              </div>
            </div>
          </form>

          <div id="invResult"></div>
        </div>
      </section>

      <!-- 4. WATCH -->
      <section class="view" id="view-watch">
        <h2>Watch // Autonomous Monitoring ($0 LLM Polling)</h2>
        <div class="grid-2">
          <div class="card">
            <div class="card-title">Watcher Configuration</div>
            <div class="form-row">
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
            </div>
            <div class="action-row">
              <button class="btn" id="watchSaveBtn">Apply Config</button>
              <button class="btn secondary" id="watchPauseBtn">Pause / Resume</button>
              <button class="btn accent" id="watchTickBtn">Run Tick Now</button>
            </div>
            <div id="watchStatusNote" class="kpi-sub" style="margin-top:10px;"></div>
          </div>

          <div class="card">
            <div class="card-title">Watched Base Launches (/api/v1/launches · Free)</div>
            <table>
              <thead><tr><th>Token</th><th>Verdict</th><th>Inspect</th></tr></thead>
              <tbody id="watchLaunchesBody"><tr><td colspan="3">Syncing launches...</td></tr></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-title">Meaningful State Changes &amp; Discoveries (Deduplicated)</div>
          <table>
            <thead><tr><th>Time</th><th>Kind</th><th>Finding</th><th>Action</th></tr></thead>
            <tbody id="watchEventsBody"><tr><td colspan="4">No state changes recorded yet.</td></tr></tbody>
          </table>
        </div>
      </section>

      <!-- 5. WORK -->
      <section class="view" id="view-work">
        <h2>Work // Γρίφος Investigation Quests (Zero-USDC Credit Path)</h2>
        <div class="card" style="margin-bottom:16px;">
          <div class="card-title">How Cooperative Work Offsets Costs</div>
          <p style="font-size:13px;color:var(--muted);line-height:1.55;">
            NAMI inspects Base bytecode locally using your configured Base RPC (<code>byo_compute</code> — zero load on Tereno's RPC) and submits verified findings to Tereno. Your wallet's first verified quest earns <strong>$0.07 Day-Zero credit</strong> (spendable with $0 USDC); ongoing verified quests earn <strong>$0.005</strong> + <strong>20% reuse dividends</strong> on durable artifacts. Non-transferable consumption credits only — not yield.
          </p>
          <div class="action-row">
            <button class="btn secondary" id="workRefreshBtn">Refresh Open Quests</button>
            <button class="btn" id="workDryRunBtn">Dry-Run Local Solve (Zero Wallet)</button>
            <button class="btn accent" id="workSubmitBtn">Claim &amp; Submit Next Quest</button>
          </div>
          <div id="workSolveOutput"></div>
        </div>

        <div class="card">
          <div class="card-title">Open Γρίφος Quests on Tereno</div>
          <table>
            <thead><tr><th>Quest ID</th><th>Type</th><th>Target</th><th>Title</th><th>Action</th></tr></thead>
            <tbody id="workQuestsBody"><tr><td colspan="5">Loading open quests...</td></tr></tbody>
          </table>
        </div>
      </section>

      <!-- 6. ECONOMY (Preserved Economic Console) -->
      <section class="view" id="view-economy">
        <h2>Economy // Preserved Economic Console &amp; Audit Ledger</h2>
        <div class="grid" id="econKpis"></div>
        <div class="card" style="margin-bottom:16px;">
          <div class="card-title">$TERENO Optional Utility &amp; Settlement Rails</div>
          <div id="econRailsInfo" style="font-family:var(--mono);font-size:12px;line-height:1.7;color:var(--muted);"></div>
        </div>
        <div class="card">
          <div class="card-title">Economic Ledger (Last 30 Entries · Local JSONL)</div>
          <table>
            <thead><tr><th>Time</th><th>Rail / Type</th><th>Detail</th><th>Cost / Credit</th><th>Receipt</th></tr></thead>
            <tbody id="ledgerBody"><tr><td colspan="5">No ledger entries recorded yet.</td></tr></tbody>
          </table>
        </div>
      </section>

      <!-- 7. SETTINGS -->
      <section class="view" id="view-settings">
        <h2>Settings // Budgets, Providers, Identity &amp; Guardrails</h2>
        <div class="grid-2">
          <div class="card">
            <div class="card-title">Safe Operator Preferences (Clamped to Hard Code Ceilings)</div>
            <form id="settingsForm">
              <div class="field">
                <label>LLM Provider</label>
                <select id="setProvider">
                  <option value="none">Zero-LLM Deterministic Mode ($0)</option>
                  <option value="ollama">Ollama Local Inference ($0)</option>
                  <option value="gaib-kiosk">GAIB Token Kiosk (Direct Operator Base USDC Wallet)</option>
                  <option value="openai">OpenAI (BYOK)</option>
                  <option value="anthropic">Anthropic (BYOK)</option>
                  <option value="gemini">Google Gemini (BYOK)</option>
                </select>
              </div>
              <div class="field">
                <label>Base RPC URL (Operator byo_compute)</label>
                <input type="text" id="setBaseRpc" />
              </div>
              <div class="form-row">
                <div class="field">
                  <label>Max Per-Call USDC ($0.25 Hard Ceiling)</label>
                  <input type="number" step="0.01" min="0.01" max="0.25" id="setMaxPrice" />
                </div>
                <div class="field">
                  <label>Daily Intel Budget USDC ($25 Hard Ceiling)</label>
                  <input type="number" step="0.1" min="0.05" max="25" id="setDailyIntel" />
                </div>
                <div class="field">
                  <label>Daily LLM Budget USD ($50 Hard Ceiling)</label>
                  <input type="number" step="0.1" min="0" max="50" id="setDailyLlm" />
                </div>
              </div>
              <button class="btn accent" type="submit">Save to ~/.nami/config.json</button>
              <div id="settingsMsg" class="kpi-sub" style="margin-top:10px;"></div>
            </form>
          </div>

          <div class="card">
            <div class="card-title">Security Boundaries, Identity &amp; Privacy</div>
            <div id="settingsSecurityBox" style="font-family:var(--mono);font-size:12px;line-height:1.8;color:var(--muted);"></div>
          </div>
        </div>
      </section>
    </div>
  </main>

<script>
let currentState = null;
let currentInvMarket = 'base';

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function switchView(viewId) {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewId));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + viewId));
  if (viewId === 'work') loadOpenQuests();
}

document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.jump)));

function setInvestigateMarket(m) {
  currentInvMarket = m;
  document.querySelectorAll('#invTabs .subtab').forEach(t => t.classList.toggle('active', t.dataset.market === m));
  document.getElementById('invBaseFields').style.display = m === 'base' ? 'block' : 'none';
  document.getElementById('invMarketFields').style.display = m === 'base' ? 'none' : 'block';
  document.getElementById('invTickerWrap').style.display = m === 'kalshi' ? 'block' : 'none';
  document.getElementById('invCompareWrap').style.display = m === 'kalshi' ? 'block' : 'none';
}
document.querySelectorAll('#invTabs .subtab').forEach(t => t.addEventListener('click', () => setInvestigateMarket(t.dataset.market)));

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
  const receipts = (report.receiptUrls || []).map(u => '<a href="'+esc(u)+'" target="_blank" rel="noreferrer">'+esc(u)+'</a>').join('<br/>') || '—';
  const checks = (report.checks || []).map(c => {
    const env = c.outcome && c.outcome.envelope;
    const status = c.outcome.ok ? ((env && env.verdict ? env.verdict.toUpperCase() : 'OK') + ' · ' + (env && env.cacheStatus || 'unknown') + ' · $' + Number(c.outcome.paidUsd||0).toFixed(4) + ' (' + c.outcome.rail + ')') : ('FAILED: ' + (c.outcome.policyReasonCode || c.outcome.error));
    return '<div>• <strong>'+esc(c.capabilityId)+'</strong>: '+esc(status) + (env && env.summary ? '<div style="color:var(--muted);margin-left:12px;">'+esc(env.summary)+'</div>' : '') + '</div>';
  }).join('');
  return '<div class="verdict-box '+cls+'">'
    + '<div><strong>VERDICT:</strong> <span class="pill '+(v==='allow'?'ok':v==='review'?'warn':'origin')+'">'+esc(v.toUpperCase())+'</span> · <strong>Venue:</strong> '+esc(report.venue)+' · <strong>Paid:</strong> $'+Number(report.totalPaidUsd||0).toFixed(4)+' USDC</div>'
    + '<div style="margin-top:6px;"><strong>Subject:</strong> '+esc(report.subject)+'</div>'
    + (report.reasonCodes && report.reasonCodes.length ? '<div><strong>Reasons:</strong> '+esc(report.reasonCodes.join(', '))+'</div>' : '')
    + '<div style="margin-top:8px;">'+checks+'</div>'
    + '<div style="margin-top:8px;"><strong>Receipts:</strong><br/>'+receipts+'</div>'
    + (report.eligibility ? '<div style="margin-top:6px;color:var(--muted);"><strong>Eligibility:</strong> '+esc(report.eligibility.reason)+'</div>' : '')
    + (report.limitations && report.limitations.length ? '<div style="margin-top:6px;color:var(--muted);"><strong>Limitations:</strong> '+esc(report.limitations.slice(0,3).join(' ; '))+'</div>' : '')
    + '</div>';
}

document.getElementById('invForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('invSubmit');
  const out = document.getElementById('invResult');
  btn.disabled = true;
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
      out.innerHTML = '<div class="verdict-box block">Error: ' + esc(data.error || ('HTTP ' + res.status)) + '</div>';
    } else {
      out.innerHTML = renderVerdictCard(data.report);
      refreshState();
    }
  } catch (err) {
    out.innerHTML = '<div class="verdict-box block">Error: ' + esc(err) + '</div>';
  } finally {
    btn.disabled = false;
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
document.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => sendChat(c.dataset.prompt)));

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

// Work / Quests controls
async function loadOpenQuests() {
  const body = document.getElementById('workQuestsBody');
  try {
    const res = await fetch('/api/quests');
    const data = await res.json();
    const quests = data.quests || [];
    if (!quests.length) {
      body.innerHTML = '<tr><td colspan="5">No open Γρίφος quests right now.</td></tr>';
      return;
    }
    body.innerHTML = quests.map(q =>
      '<tr><td>'+esc(q.questId)+'</td><td><span class="pill">'+esc(q.type)+'</span></td><td>'+esc(q.target)+'</td><td>'+esc(q.title)+'</td>'
      + '<td><button class="btn secondary" data-solve-quest="'+esc(q.questId)+'">Dry-Run</button></td></tr>'
    ).join('');
  } catch (err) {
    body.innerHTML = '<tr><td colspan="5">Failed to load quests: '+esc(err)+'</td></tr>';
  }
}

async function solveQuest(questId, dryRun) {
  const out = document.getElementById('workSolveOutput');
  out.innerHTML = '<div class="verdict-box">Running local byo_compute bytecode verification on your Base RPC...</div>';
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
  } catch (err) {
    out.innerHTML = '<div class="verdict-box block">'+esc(err)+'</div>';
  }
}
  // Delegated handlers for dynamic table buttons (zero inline quote escaping)
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const auditAddr = target.getAttribute('data-audit-address');
    if (auditAddr) {
      jumpInvestigateBase(auditAddr);
      return;
    }
    const questId = target.getAttribute('data-solve-quest');
    if (questId) {
      solveQuest(questId, true);
    }
  });

document.getElementById('workRefreshBtn').addEventListener('click', loadOpenQuests);
document.getElementById('workDryRunBtn').addEventListener('click', () => solveQuest(null, true));
document.getElementById('workSubmitBtn').addEventListener('click', () => solveQuest(null, false));

// Settings save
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
  msg.textContent = data.ok ? ('Saved to ' + data.path + '. Restart daemon if changing LLM env keys.') : ('Error: ' + data.error);
  if (data.ok) refreshState();
});

async function refreshState() {
  const res = await fetch('/api/state');
  const s = await res.json();
  currentState = s;
  const b = s.budget;

  // Presence & Kill Switch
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
    '<span class="pill ' + (s.safety.dryRun ? 'ok' : 'origin') + '">' + (s.safety.dryRun ? 'DRY_RUN' : 'LIVE_EXEC') + '</span>',
    '<span class="pill">Intel Left: $' + b.intelRemainingTodayUsd.toFixed(3) + ' / $' + b.intelDailyCapUsd.toFixed(2) + '</span>',
    '<span class="pill">Credits: $' + b.creditsEarnedTotalUsd.toFixed(4) + '</span>',
  ].join('');

  // Home Hero
  const nLaunches = (s.discoveries && s.discoveries.launches ? s.discoveries.launches.length : 0);
  const nQuests = (s.discoveries && s.discoveries.openQuests ? s.discoveries.openQuests.length : 0);
  document.getElementById('heroHeadline').textContent = b.killSwitchActive
    ? 'Kill Switch Active — All paid calls and execution adapters are halted.'
    : ('NAMI is active on Base, Polymarket & Kalshi · ' + nLaunches + ' launches tracked · ' + nQuests + ' open quests.');
  document.getElementById('heroBrief').textContent =
    s.intelWalletAddress || s.prepaidKeyConfigured
      ? 'Paid Tereno rail ready with deterministic PolicyGuard caps ($' + b.intelDailyCapUsd.toFixed(2) + '/day). All checks return verifiable receipts and feed Tereno\\'s shared Context Graph.'
      : 'Running in Zero-USDC mode. You can run 1 free daily MCP verification per IP, inspect checked Base launches for free, and run local byo_compute Γρίφος quests before funding any wallet.';
  document.getElementById('heroMeta').innerHTML =
    '<div>WALLET: ' + esc(s.intelWalletAddress ? (s.intelWalletAddress.slice(0,8)+'…'+s.intelWalletAddress.slice(-4)) : 'none (zero-usdc)') + '</div>'
    + '<div>CHAT: ' + esc(s.chat.provider === 'none' ? 'zero-llm deterministic' : (s.chat.provider + ' · ' + s.chat.model)) + '</div>'
    + '<div>RPC: ' + esc(s.baseRpcUrl) + '</div>';

  // KPI cards (Home + Economy)
  const kpiCardsHtml = [
    ['Intel USDC Today', '$' + b.intelSpentTodayUsd.toFixed(4), 'Remaining $' + b.intelRemainingTodayUsd.toFixed(4) + ' of $' + b.intelDailyCapUsd.toFixed(2)],
    ['LLM Spend Today', '$' + b.llmSpentTodayUsd.toFixed(4), 'Cap $' + b.llmDailyCapUsd.toFixed(2) + ' · ' + s.chat.provider],
    ['Tereno Credits', '$' + b.creditsEarnedTotalUsd.toFixed(4), 'Redeemed $' + b.creditsRedeemedTotalUsd.toFixed(4) + ' (non-transferable)'],
    ['Shared Cache Reuse', b.cacheHitsTotal + ' hits', 'Partial: ' + b.partialHitsTotal + ' · Miss: ' + b.coldMissesTotal],
  ].map(([l,v,sub]) => '<div class="card"><div class="card-title">'+l+'</div><div class="kpi-val">'+v+'</div><div class="kpi-sub">'+sub+'</div></div>').join('');
  document.getElementById('homeKpis').innerHTML = kpiCardsHtml;
  document.getElementById('econKpis').innerHTML = kpiCardsHtml;

  // Deduplicated discoveries (Home + Watch)
  const evHtml = (s.watchEvents || []).slice(0, 12).map(e => {
    const act = e.subject && e.subject.startsWith('0x')
      ? '<button class="chip" data-audit-address="'+esc(e.subject)+'">Audit</button>'
      : '—';
    return '<tr><td>'+esc(e.at.slice(11,19))+'</td><td><span class="pill '+(e.severity==='alert'?'origin':e.severity==='warn'?'warn':'ok')+'">'+esc(e.kind)+'</span></td><td>'+esc(e.summary)+'</td><td>'+act+'</td></tr>';
  }).join('') || '<tr><td colspan="4">No new state changes yet — watcher only reports novel launches, verdict transitions, and new quests.</td></tr>';
  document.getElementById('homeDiscoveriesBody').innerHTML = evHtml;
  document.getElementById('watchEventsBody').innerHTML = evHtml;

  // Recommendations
  document.getElementById('homeRecommendations').innerHTML = (s.recommendations || []).map(r =>
    '<div style="border-left:2px solid var(--origin);padding-left:10px;"><strong>'+esc(r.title)+'</strong><div style="color:var(--muted);font-size:12px;margin-top:2px;">'+esc(r.detail)+'</div></div>'
  ).join('');

  // Chat pill
  document.getElementById('chatProviderPill').textContent =
    s.chat.provider === 'none' ? 'ZERO-LLM DETERMINISTIC' : (s.chat.provider + ' · ' + s.chat.model);

  // Watch launches & status
  if (s.watcher) {
    document.getElementById('watchStatusNote').textContent =
      'Ticks: ' + s.watcher.tickCount + ' · Seen launches: ' + s.watcher.seenLaunches + ' · Seen quests: ' + s.watcher.seenQuests + ' · Last tick: ' + (s.watcher.lastTickAt ? s.watcher.lastTickAt.slice(11,19) + ' UTC' : 'pending');
    document.getElementById('watchPauseBtn').textContent = s.watcher.paused ? 'Resume Watcher' : 'Pause Watcher';
  }
  const launches = (s.discoveries && s.discoveries.launches) || [];
  document.getElementById('watchLaunchesBody').innerHTML = launches.slice(0, 10).map(l =>
    '<tr><td>'+esc(l.title)+'</td><td><span class="pill '+(l.verdict==='allow'?'ok':l.verdict==='block'?'origin':'warn')+'">'+esc((l.verdict||'unknown').toUpperCase())+'</span></td>'
    + '<td><button class="chip" data-audit-address="'+esc(l.subject)+'">Audit</button></td></tr>'
  ).join('') || '<tr><td colspan="3">Click "Run Tick Now" to pull checked Base launches.</td></tr>';

  // Economy rails & ledger
  document.getElementById('econRailsInfo').innerHTML =
    '<div><strong>Primary Settlement Asset:</strong> Base USDC (x402 v2 EIP-3009 or 0%-fee Prepaid Key <code>trno_live_...</code>)</div>'
    + '<div><strong>Intel Wallet:</strong> ' + esc(s.intelWalletAddress || 'Not configured (Zero-USDC Trial / Prepaid mode)') + '</div>'
    + '<div><strong>$TERENO Tier:</strong> ' + esc(s.tokenTier ? (s.tokenTier.effectiveTier.toUpperCase() + (s.tokenTier.shadowMode ? ' (shadow-safe)' : '')) : 'Standard (optional — no token required)') + '</div>'
    + '<div><strong>Upgrade Path:</strong> Solve 1 Day-Zero quest (+$0.07 credit) -> Fund $5 Base USDC for x402 / prepaid key -> Optional direct GAIB Token Kiosk inference.</div>';

  const ledRows = (s.recentLedger || []).slice(0, 30).map(r => {
    if (r.type === 'capability_spend') {
      const link = r.receiptUrl ? '<a href="'+esc(r.receiptUrl)+'" target="_blank" rel="noreferrer">receipt</a>' : '—';
      return '<tr><td>'+esc(r.at.slice(11,19))+'</td><td>'+esc(r.rail)+'</td><td>'+esc(r.capabilityId)+' ('+esc(r.cacheStatus)+')</td><td>-$'+Number(r.netPaidUsd).toFixed(4)+'</td><td>'+link+'</td></tr>';
    }
    if (r.type === 'credit_earned') {
      return '<tr><td>'+esc(r.at.slice(11,19))+'</td><td>credit</td><td>'+esc(r.source)+'</td><td style="color:var(--ok);">+$'+Number(r.amountUsd).toFixed(4)+'</td><td>—</td></tr>';
    }
    return '<tr><td>'+esc(r.at.slice(11,19))+'</td><td>llm</td><td>'+esc(r.provider+'/'+r.model)+'</td><td>-$'+Number(r.estimatedCostUsd).toFixed(4)+'</td><td>—</td></tr>';
  }).join('');
  document.getElementById('ledgerBody').innerHTML = ledRows || '<tr><td colspan="5">No ledger entries recorded yet.</td></tr>';

  // Settings hydrate once
  if (!settingsHydrated) {
    settingsHydrated = true;
    document.getElementById('setProvider').value = s.chat.provider || 'none';
    document.getElementById('setBaseRpc').value = s.baseRpcUrl || 'https://mainnet.base.org';
    document.getElementById('setMaxPrice').value = s.caps.maxPriceUsd;
    document.getElementById('setDailyIntel').value = s.caps.dailyIntelBudgetUsd;
    document.getElementById('setDailyLlm').value = s.caps.dailyLlmBudgetUsd;
  }
  document.getElementById('settingsSecurityBox').innerHTML =
    '<div><strong>DRY_RUN:</strong> ' + esc(String(s.safety.dryRun)) + ' (default true)</div>'
    + '<div><strong>EXECUTION_ENABLED:</strong> ' + esc(String(s.safety.executionEnabled)) + ' (separate Trade Wallet required)</div>'
    + '<div><strong>PRIVATE_ONLY:</strong> ' + esc(String(s.safety.privateOnly)) + ' (blocks public chat spend)</div>'
    + '<div><strong>FAIL_MODE:</strong> ' + esc(s.safety.failMode) + '</div>'
    + '<div><strong>INTEL WALLET:</strong> ' + esc(s.intelWalletAddress || 'none') + '</div>'
    + '<div><strong>PREPAID KEY:</strong> ' + (s.prepaidKeyConfigured ? 'configured (redacted)' : 'none') + '</div>'
    + '<div><strong>KILL SWITCH PATH:</strong> <code>' + esc(s.killSwitchPath) + '</code></div>'
    + '<div><strong>PRIVACY:</strong> Local-only 127.0.0.1 console. Zero hidden telemetry; keys never sent over HTTP or into prompts.</div>';
}

refreshState();
setInterval(refreshState, 6000);

// =========================================================================
// NAMI 2D ANIME LIVE2D-STYLE BUST RIG (base_nami.png · 1024x1024 Layered 2D)
// =========================================================================
(function initNamiLivingRig() {
  const canvas = document.getElementById('namiRigCanvas');
  const fallbackImg = document.getElementById('namiFallbackImg');
  const stageEl = document.getElementById('namiStage');
  const bubbleEl = document.getElementById('namiSpeechBubble');
  const bgBtn = document.getElementById('rigBgBtn');
  const sleepBtn = document.getElementById('sleepToggleBtn');
  const talkDemoBtn = document.getElementById('talkDemoBtn');
  const outfitLine = document.getElementById('companionOutfitLine');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  // Default geometry matches assets/characters/nami-bust-v1/rig.json (overridden live when fetched)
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
    outfitLine.textContent = '2D Anime Bust · Eye Track · ' + rig.state.replace(/_/g, ' ').toUpperCase();
    sleepBtn.textContent = rig.state === 'sleeping' ? 'Wake' : 'Sleep';
    sleepBtn.dataset.cosmetic = rig.state === 'sleeping' ? 'NAMI, wake up' : 'NAMI, go to sleep';
    sleepBtn.classList.toggle('active', rig.state === 'sleeping');
  }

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

  talkDemoBtn.addEventListener('click', () => {
    applyBehaviorEvent({
      type: 'cosmetic',
      state: 'speaking',
      expression: 'smile',
      text: 'NAMI online on Base, Polymarket & Kalshi. Powered by Tereno.',
    });
  });

  stageEl.addEventListener('click', () => {
    sendCosmetic(rig.state === 'sleeping' ? 'NAMI, wake up' : 'NAMI, smile');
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

  document.querySelectorAll('#cosmeticBar .cosmetic-btn[data-cosmetic]').forEach(btn => {
    btn.addEventListener('click', () => sendCosmetic(btn.dataset.cosmetic));
  });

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

    // Adaptive FPS: 30 FPS active/interacting, 12 FPS idle/sleeping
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

    // Backdrop: warm bone (#FBF0E1) matching base_nami.png or mineral dark
    ctx.fillStyle = rig.darkBg ? '#111112' : '#FBF0E1';
    ctx.fillRect(0, 0, cssW, cssH);

    const t = now * 0.001;
    const sleeping = rig.state === 'sleeping' || rig.state === 'offline';

    // Subtle reactive state aura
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

    // Natural blinking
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

    // Smooth Live2D eye + head tracking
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

    // Secondary hair parallax spring-damper (moves gently opposite to head shift)
    const hairForce = (-rig.headShiftX * 0.9 - rig.hairLagX) * 16.0;
    rig.hairLagVel = (rig.hairLagVel + hairForce * dt) * Math.pow(0.16, dt);
    rig.hairLagX = Math.max(-18, Math.min(18, rig.hairLagX + rig.hairLagVel * dt));

    // Organic breathing + happy bounce
    const breathSpeed = sleeping ? 1.05 : 1.75;
    const breathPhase = Math.sin(t * breathSpeed);
    const torsoBreathY = breathPhase * (sleeping ? 6.5 : 4.2);
    const torsoScaleY = 1.0 + breathPhase * 0.009;
    const headBreathY = Math.sin(t * breathSpeed - 0.35) * (sleeping ? 7.5 : 5.0);
    const cheerBounce = (rig.state === 'victory' || rig.state === 'quest_completed' || rig.state === 'credit_earned')
      ? -Math.abs(Math.sin(t * 7.0)) * 22
      : 0;

    // Map 1024x1024 bust directly into sidebar stage (cover-fit anchored bottom-center)
    const scale = Math.max(cssW / 1024, cssH / 1024);
    const offsetX = (cssW - 1024 * scale) * 0.5;
    const offsetY = (cssH - 1024 * scale) * 0.5 + 4;

    ctx.save();
    if (rig.state === 'offline') {
      ctx.filter = 'grayscale(0.75) brightness(0.76)';
    }
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1. Rear flowing hair (subtle opposite Live2D parallax sway)
    if (imgs.hairBack) {
      ctx.save();
      ctx.translate(512 + rig.hairLagX, 512 + torsoBreathY * 0.6 + cheerBounce * 0.6);
      ctx.rotate(-rig.headTilt * 0.35);
      ctx.drawImage(imgs.hairBack, -512, -512, 1024, 1024);
      ctx.restore();
    }

    // 2. Torso / Hoodie (breathing expansion + subtle wave sway anchored at bottom edge)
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

    // 3. Head + Live Eyes + Natural Pre-baked Anime Eye Overlays + Bangs in Front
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

      // Draw live tracking irises behind bangs (skip closed eye(s))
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

      // Composite authentic pre-rendered anime eye overlays (real skin + tapered ink lashes + bangs!)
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

      // Always keep front bangs cleanly OVER eyes & irises (authentic Live2D depth!)
      if (imgs.bangsFront) {
        ctx.drawImage(imgs.bangsFront, 0, 0, 1024, 1024);
      }

      // Subtle warm blush boost when smiling/winking/cheering
      if (rig.expression === 'happy' || rig.expression === 'smile' || rig.expression === 'wink') {
        ctx.fillStyle = 'rgba(244, 114, 128, 0.14)';
        ctx.beginPath();
        ctx.ellipse(438, 378, 36, 18, 0.08, 0, Math.PI * 2);
        ctx.ellipse(602, 386, 36, 18, -0.08, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2D Anime mouth (original delicate smile or smooth lip-sync)
      drawAnimeMouth(now);

      // Minimalist anime sparkles during Cheer / Victory / Quest Completed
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

      // Subtle floating Zzz in sleeping state
      if (rig.state === 'sleeping') {
        const zOff = (t * 28) % 52;
        ctx.fillStyle = 'rgba(232,64,28,' + (0.85 - zOff / 62).toFixed(2) + ')';
        ctx.font = '700 44px monospace';
        ctx.fillText('Z', 740 + zOff * 0.5, 220 - zOff);
      }

      ctx.restore();
    }

    ctx.restore();

    // Subtle scanline overlay during real Tereno investigation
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
