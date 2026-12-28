/**
 * The console's look, shared with the game (apps/companion/GAME.md): ink ground,
 * vermilion sun, bone text, slanted controls. Loaded after the structural CSS in ui.ts.
 * Colour roles: cyan = yes, pink = no, gold = earned, green = clear, red = act here.
 */
const SLANT = "polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%)";
const BAR = "polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%)";

const face = (family: string, file: string, weight: number, style = "normal"): string =>
  `@font-face { font-family: "${family}"; src: url("/assets/fonts/${file}.ttf") format("truetype"); font-weight: ${weight}; font-style: ${style}; font-display: swap; }`;

export const CONSOLE_SKIN_CSS = `
  ${face("Barlow Condensed", "BarlowCondensed-ExtraBoldItalic", 800, "italic")}
  ${face("Barlow", "Barlow-Medium", 500)}
  ${face("Barlow", "Barlow-SemiBold", 600)}
  ${face("Chakra Petch", "ChakraPetch-SemiBold", 600)}

  :root { --top: 72px; --col: 356px; --pad: clamp(18px, 2.6vw, 40px); }
  html, body { background: var(--bg); font-weight: 500; }
  html { scroll-padding-top: calc(var(--top) + 12px); scrollbar-color: #57463f var(--bg); }
  strong, b { font-weight: 600; }
  :focus-visible { outline: 3px solid var(--money) !important; outline-offset: 2px; }
  [hidden] { display: none !important; }
  .mono, .kv, code { font-weight: 600; }
  code { border: 0; background: var(--surface-2); font-size: 15px; }
  .eyebrow, .label, label { font: 500 var(--fs-meta)/1.35 var(--sans); color: var(--muted); }

  /* ---- top bar ---- */
  .top { position: sticky; top: 0; z-index: 60; display: flex; align-items: center; gap: 10px 24px; min-height: var(--top); padding: 8px var(--pad) 8px 24px; background: var(--bg); border-bottom: 4px solid var(--red); }
  .top-logo { font: italic 800 40px/1 var(--disp); }
  .top-nav { display: flex; gap: 2px; flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .top-nav::-webkit-scrollbar { display: none; }
  .top-right { display: flex; align-items: center; gap: 12px; flex: none; }
  .top-lv { border: 0; background: none; color: var(--bone); min-height: 44px; font: 600 16px/1 var(--mono); text-align: left; cursor: pointer; }
  .top-lv .bar { display: block; width: 72px; height: 8px; margin-top: 7px; }

  .btn, .top-btn, .nav-btn, .chip, .subtab, .rpg-choice, .hold-seal-btn, .quick button, .conf-seg button, .mchip {
    border: 0; color: var(--bone); cursor: pointer; clip-path: ${SLANT};
    background: #33241f linear-gradient(var(--bone), var(--bone)) 0 0 / 0 100% no-repeat;
    transition: background-size .2s ease-out, transform .16s cubic-bezier(.2, 1.7, .4, 1), color .1s;
  }
  .btn, .top-btn, .nav-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; width: auto; padding: 0 26px; font: italic 800 20px/1 var(--disp); white-space: nowrap; text-decoration: none; text-align: center; flex: none; }
  .btn:hover, .top-btn:hover, .nav-btn:hover, .chip:hover, .subtab:hover, .rpg-choice:hover, .quick button:hover, .conf-seg button:hover,
  .btn:focus-visible, .top-btn:focus-visible, .nav-btn:focus-visible, .chip:focus-visible, .subtab:focus-visible { background-size: 100% 100%; color: var(--bg); transform: translateX(3px); filter: none; }
  .btn:active, .top-btn:active, .nav-btn:active, .chip:active, .subtab:active, .rpg-choice:active { transform: scale(.95); }
  .btn.accent, .top-btn[aria-current="page"], .nav-btn.active, .chip.active, .subtab.active, .quick button.on, .conf-seg button.on, .live-scenes .btn.on { background-color: var(--red); color: var(--bone); }
  .btn.accent:hover, .top-btn[aria-current="page"]:hover, .nav-btn.active:hover, .chip.active:hover, .subtab.active:hover, .quick button.on:hover, .conf-seg button.on:hover { color: var(--bg); }
  .btn.secondary { background-color: #33241f; color: var(--bone); border: 0; font-weight: 800; }
  .btn.secondary:hover { background-color: #33241f; color: var(--bg); }
  .btn.lg { min-height: 58px; padding: 0 34px; font-size: 26px; }
  .btn.sm { min-height: 44px; padding: 0 20px; font-size: 19px; }
  .btn.glow { box-shadow: none; }
  .btn:disabled, .switch:disabled { opacity: 1; background: #241816; color: var(--dim); transform: none; }
  .kill-btn { color: var(--bone); }
  .kill-btn.active { background-color: var(--red); color: var(--bone); }
  .nav-badge { font: 600 15px/1 var(--mono); color: inherit; }
  .nav-btn.active .nav-badge { color: inherit; } .nav-badge:empty { display: none; }
  .nav-badge.hot { background: var(--bone); color: var(--bg); padding: 4px 7px; }

  .sub-nav { display: flex; }
  .sub-nav > div { display: flex; gap: 22px; overflow-x: auto; scrollbar-width: none; width: 100%; border-bottom: 1px solid var(--line-2); }
  .sub-nav > div:empty, .sub-nav:not(:has(> div:not([hidden]))) { display: none; }
  .sub-nav .nav-btn { clip-path: none; background: none; min-height: 44px; padding: 0 2px; font: 600 17px/1 var(--sans); color: var(--muted); border-bottom: 4px solid transparent; }
  .sub-nav .nav-btn:hover { color: var(--bone); transform: none; border-color: var(--line-2); }
  .sub-nav .nav-btn.active { color: var(--bone); background: none; border-color: var(--vermilion); }

  /* ---- frame ---- */
  .app { display: flex; gap: 0; padding: 0; max-width: none; align-items: stretch; }
  main { padding: 18px var(--pad) 40px; gap: 24px; min-height: calc(100vh - var(--top)); }
  main > .topbar { display: none; }
  .view { gap: 28px; }
  .view.active { animation: viewIn .3s cubic-bezier(.2, 1.2, .3, 1); }
  @keyframes viewIn { from { transform: translateX(28px); } }
  .view-title { font: italic 800 50px/1 var(--disp); margin: 0; text-wrap: balance; }
  .view-sub { font-size: 18px; color: var(--muted); max-width: 64ch; margin-top: 8px; }
  .view-head { align-items: center; }
  .legal-bar { margin-top: auto; padding: 18px 0 0; border-top: 1px solid var(--line-2); font-size: var(--fs-micro); color: var(--muted); display: flex; flex-wrap: wrap; gap: 8px 28px; justify-content: space-between; }
  .legal-bar p { max-width: 90ch; margin: 0; }
  .legal-bar .tlockup { height: 16px; margin-top: 3px; }
  .legal-bar strong { color: var(--bone); }
  .legal-link { font-size: inherit; padding: 0; color: var(--bone); }
  .docs-link { color: var(--bone); }

  /* ---- NAMI's column ---- */
  .companion-col { flex: 0 0 var(--col); position: sticky; top: calc(var(--top) + 4px); height: calc(100vh - var(--top) - 4px); max-height: none; overflow: hidden; display: block; background: #4a100d; }
  .companion-col::before { content: ""; position: absolute; left: 50%; top: 32%; width: 2000px; height: 2000px; margin: -1000px 0 0 -1000px; background: repeating-conic-gradient(#6d1712 0 9deg, transparent 9deg 30deg); animation: rays 90s linear infinite; }
  @keyframes rays { to { transform: rotate(360deg); } }
  .nami-window, .nami-window[data-mood] { position: absolute; inset: 0 0 auto 0; height: calc(100% - 330px); min-height: 280px; background: none; border: 0; box-shadow: none; overflow: visible; --sun: var(--vermilion); }
  .nami-window::before { content: ""; position: absolute; left: 50%; top: 52%; width: min(300px, 74%); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; background: var(--sun); transition: background .4s; }
  .nami-window[data-mood="earned"] { --sun: #f2b84b; }
  .nami-window[data-mood="sleep"] { --sun: #7c211a; }
  .nw-bar, .nw-ask, .nw-quick, .nw-xp, .nw-bubble, .nw-badge { display: none !important; }
  .nw-stage, .nami-window[data-mood] .nw-stage { position: absolute; inset: 26px 0 -60px 0; height: auto; background: none; border: 0; }
  .nw-stage canvas { object-fit: contain; object-position: 50% 100%; }
  .nw-foot { display: none; }
  .nami-window[data-mood="found"] .fx-bang { display: none; } .fx-bang { font: italic 800 150px/1 var(--disp); color: var(--bone); right: 6%; top: 4%; }
  .nami-window[data-mood="risk"] .fx-bang { color: var(--bone); }
  .fx-coin { background: var(--bone); color: #0b5d2c; font: italic 800 26px/1 var(--disp); padding: 8px 18px; box-shadow: none; clip-path: ${SLANT}; }
  .fx-zzz { color: var(--bone); font: italic 800 40px/1 var(--disp); }

  .nami-low { position: absolute; z-index: 5; left: 0; right: 0; bottom: 0; padding-top: 1px; }
  .nami-low::before { content: ""; position: absolute; inset: 70px 0 0; background: var(--bg); clip-path: polygon(0 34px, 100% 0, 100% 100%, 0 100%); }
  .say { position: relative; margin: 0 18px 0 14px; }
  .say-name { display: inline-block; font: italic 800 22px/1 var(--disp); background: var(--red); padding: 7px 24px 7px 18px; clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%); }
  .say-box { background: var(--bone); color: var(--bg); padding: 14px 22px 16px 18px; clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%); }
  .rpg-text { font: 600 18px/1.35 var(--sans); color: var(--bg); min-height: 49px; max-height: 122px; overflow-y: auto; scrollbar-width: thin; overflow-wrap: anywhere; }
  body.streamer-mode .rpg-text { font-size: 22px; max-height: 150px; }
  .rpg-form { display: flex; margin-top: 12px; padding: 0; }
  .say .rpg-form input[type="text"] { flex: 1; width: auto; min-width: 0; min-height: 46px; background: #ddd0c0; color: var(--bg); border: 0; border-bottom: 3px solid #7d6a5f; font: 500 17px var(--sans); padding: 0 12px; }
  .say .rpg-form input::placeholder { color: #5b4b43; opacity: 1; }
  .rpg-form button { border: 0; background: var(--bg); color: var(--bone); font: italic 800 19px/1 var(--disp); padding: 0 16px; cursor: pointer; }
  .rpg-form button:hover { background: var(--red); }
  .say-box .nw-actions.visible { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; padding-top: 10px; border-top: 2px solid #b9a898; } .ask-what { flex: 1 1 100%; font-size: 17px; line-height: 1.3; overflow-wrap: anywhere; }
  .rpg-actions { display: none; gap: 4px; margin-top: 6px; }
  body[data-view="investigate"] .rpg-actions { display: flex; }
  .rpg-choice { flex: 1 1 0; min-width: 0; min-height: 44px; padding: 0 14px; font: 600 16px/1.1 var(--sans); }
  .day { position: relative; padding: 18px 20px 18px 18px; display: grid; gap: 7px; }
  .day h2 { font: italic 800 26px/1 var(--disp); margin-bottom: 2px; }
  .day-row { display: flex; justify-content: space-between; gap: 12px; }
  .day-row b { font: 600 17px/1.4 var(--mono); }
  .day .bar { margin-bottom: 4px; }
  .day-limits { display: flex; justify-content: space-between; gap: 12px; border: 0; background: none; color: var(--muted); font: 500 16px/1.3 var(--sans); padding: 8px 0 0; min-height: 36px; text-align: left; cursor: pointer; }
  .day-change { color: var(--bone); text-decoration: underline; text-underline-offset: 3px; }
  body.streamer-mode #daySpend, body.streamer-mode #sideGoalRisk, body.streamer-mode #acctCash, body.streamer-mode #acctEq, body.streamer-mode #acctPnl, body.streamer-mode #acctPill { filter: blur(7px); user-select: none; }

  /* ---- shared parts ---- */
  .bar, .xp-bar, .goal-bar-wrap, .meter, .party-card .life { display: block; height: 12px; background: var(--line); border: 0; overflow: hidden; clip-path: ${BAR}; margin: 0; }
  .bar i, .xp-bar > div, .goal-bar-fill, .meter-fill, .party-card .life > div { display: block; height: 100%; width: 0; background: var(--bone); box-shadow: none; transition: width .5s cubic-bezier(.2, 1.2, .3, 1); }
  .bar.red i, .goal-bar-fill { background: var(--vermilion); }
  .bar.gold i, .xp-bar > div, .meter-fill.money { background: var(--money); }
  .goal-presets { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 20px; } .form-grid-2, .form-grid-3 { gap: 4px 20px; }
  .goal-bar-wrap { margin: 14px 0; } .meter { margin-top: 8px; }

  .card, .tpanel, .need, .verdict-box { background: none; border: 0; box-shadow: none; padding: 0; overflow: visible; }
  .tpanel::after { display: none; }
  .card { min-width: 0; }
  .card-head { margin-bottom: 14px; gap: 8px 16px; }
  .card-title { font: italic 800 30px/1.05 var(--disp); }
  .card-sub, .stat-sub, .report-note { font: 500 var(--fs-meta)/1.45 var(--sans); color: var(--muted); }
  .stat-val, .stat-value, .hunt-pool { font: 600 34px/1.1 var(--mono); margin: 0; }
  .stat-val small { font: 500 17px var(--sans); color: var(--muted); }
  .stat-top { font-size: var(--fs-meta); color: var(--muted); }
  .stat { gap: 6px; }
  .row { gap: 36px 44px; } .grid-3, .grid-4 { gap: 26px 36px; }
  .pill { background: none; border: 0; padding: 0; font: 600 16px/1.3 var(--sans); color: var(--muted); }
  .pill.ok { color: var(--gain); } .pill.warn { color: var(--warn); } .pill.bad, .pill.origin { color: var(--risk); }
  .pill.info, .pill.you { color: var(--bone); }
  .pill:empty { display: none; }
  .pill.ok, .pill.warn, .pill.bad, .pill.info, .pill.you, .pill.origin { background: none; border: 0; }
  .seg { background: none; border: 0; padding: 0; gap: 2px; }
  .subtab, .chip { min-height: 44px; padding: 0 20px; font: 600 16px/1 var(--sans); }
  .chips { gap: 4px; }
  input[type="text"], input[type="number"], input[type="password"], input[type="search"], input:not([type]), select, textarea {
    min-height: 48px; width: 100%; padding: 0 14px; background: #2b1f1c; color: var(--bone); border: 0; border-bottom: 3px solid #8a7266; font: 500 17px var(--sans);
  }
  input::placeholder { color: var(--dim); opacity: 1; }
  input[type="checkbox"] { accent-color: var(--red); }
  .field label { font-weight: 600; color: var(--bone); }
  .switch { width: 76px; height: 44px; padding: 8px; background: none; border: 0; }
  .switch::before { content: ""; position: absolute; }
  .switch, .sw { display: block; position: relative; flex: none; }
  .sw { width: 60px; height: 28px; }
  .switch span { display: block; width: 60px; height: 28px; }
  .switch span, .sw { background: #57463f; clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); position: relative; }
  .switch span::after, .sw::after { content: ""; position: absolute; top: 4px; bottom: 4px; left: 8px; width: 20px; background: var(--bone); transition: transform .2s cubic-bezier(.2, 1.6, .4, 1); }
  .switch[aria-checked="true"] { background: none; }
  .switch[aria-checked="true"] span, body.streamer-mode .stream-row .sw { background: var(--red); }
  .switch[aria-checked="true"] span::after, body.streamer-mode .stream-row .sw::after { transform: translateX(24px); }
  .stream-row { display: flex; align-items: center; justify-content: space-between; gap: 14px; min-height: 48px; border: 0; background: none; color: var(--bone); font: 600 17px/1.25 var(--sans); text-align: left; padding: 0; cursor: pointer; }

  table { font-size: 17px; border-collapse: separate; border-spacing: 0; }
  th { font: 500 var(--fs-micro)/1.3 var(--sans); color: var(--muted); padding: 6px 20px 8px 0; }
  td { padding: 13px 20px 13px 0; border-top: 1px solid var(--line-2); }
  tbody tr:hover { background: none; }
  td:first-child { font-weight: 600; }
  .mini-row, .xp-row, .feed-row, .goal-cand { border: 0; border-top: 1px solid var(--line-2); padding: 13px 0; font-size: 17px; }
  .xp-row .x { color: var(--money); }
  .goal-cand { display: flex; align-items: center; justify-content: space-between; gap: 18px; }
  .goal-cand strong { line-height: 1.3; }
  .kind { background: none; padding: 0; font: 600 16px var(--sans); color: var(--muted); }
  .kv { font: 500 17px/1.5 var(--sans); }
  .kv > div { padding: 11px 0; border-top: 1px solid var(--line-2); }
  .kvline { font-size: 17px; padding: 8px 0; border-top: 1px solid var(--line); }
  .kvline span:first-child { color: var(--muted); }
  .kvline span:last-child { font-weight: 600; text-align: right; }
  .empty { font-size: 17px; color: var(--muted); }
  .status-line, .chip-compliance { font: 500 16px/1.4 var(--sans); color: var(--muted); }
  .need { background: var(--surface); padding: 18px 22px; clip-path: polygon(0 0, 100% 0, calc(100% - 14px) 100%, 0 100%); }
  .need.approval { background: #4a1310; box-shadow: none; }
  .need.optional { border: 0; background: none; padding: 14px 0; border-top: 1px solid var(--line-2); clip-path: none; }
  .need-title { font: italic 800 24px/1.1 var(--disp); }
  .feed-icon { display: none; } .feed-row { grid-template-columns: minmax(0, 1fr) auto; }
  .feed-amt, .feed-time { font-size: 16px; color: var(--muted); }
  .verdict-box, .cost-preview, .saved-key, .graph-note, .graph-banner, .checklist, .code-block { background: var(--surface); padding: 16px 20px; font-size: 17px; border: 0; box-shadow: none; }
  .graph-banner.hit, .graph-banner.seed { color: var(--bone); background: var(--surface); }
  .toast { position: fixed; left: 50%; bottom: 28px; z-index: 90; width: max-content; max-width: min(560px, 90vw); background: var(--bone); color: var(--bg); border: 0; font: 600 18px/1.3 var(--sans); padding: 14px 30px; clip-path: ${SLANT}; box-shadow: none; }

  /* ---- markets: map ---- */
  #view-investigate[data-play-mode="gameplay"] .pro-only, #view-investigate[data-play-mode="pro"] .gp-only { display: none !important; }
  #view-investigate[data-play-mode="gameplay"]:not([data-stage="1"]) #gpBriefing, #view-investigate[data-play-mode="gameplay"]:not([data-stage="2"]) .terminal { display: none; }
  #view-investigate:not([data-play-mode="gameplay"][data-stage="3"]) #gpLiveStage, #gpReceiptPanel { display: none !important; }
  .gp-hub { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(350px, 1fr); gap: 26px 40px; align-items: start; }
  .map-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; margin-bottom: 14px; }
  .map-tools { display: flex; gap: 4px; align-items: center; }
  .map-tools input { width: 150px; min-height: 44px; margin-left: 10px; }
  .asia-map-stage { position: relative; width: 100%; aspect-ratio: 800 / 460; }
  .asia-map-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .asia-map-svg path[data-country] { fill: #4a120f; stroke: #a3231b; stroke-width: 1; }
  .map-node { position: absolute; transform: translate(-50%, -50%); min-height: 44px; padding: 0 12px; border: 0; background: var(--bg); color: var(--bone); font: 600 16px/1 var(--sans); white-space: nowrap; cursor: pointer; transition: background .15s, transform .18s cubic-bezier(.2, 1.6, .4, 1); }
  .map-node em { font: 600 16px var(--mono); color: var(--vermilion); margin-left: 5px; }
  .map-node em { color: #ff8a7d; }
  .map-node.hot { font: italic 800 25px/1 var(--disp); padding: 0 18px; background: var(--red); clip-path: ${SLANT}; }
  .map-node.hot em { color: var(--bone); font-size: 20px; }
  .map-node:hover, .map-node.active { background: var(--bone); color: var(--bg); transform: translate(-50%, -50%) scale(1.06); }
  .map-node:hover em, .map-node.active em { color: #a51711; }
  .map-node.empty:not(:hover):not(.active) { color: var(--dim); } .map-node.empty:not(:hover):not(.active) em { color: var(--dim); }
  .map-pick:not(:empty) { margin-top: 18px; } .map-pick .term-title { font-size: 34px; }
  .list-head { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; margin: 8px 0 14px; color: var(--muted); font-size: var(--fs-meta); }
  .list-head .card-title { color: var(--bone); }
  .gp-radar-grid { display: flex; flex-direction: column; gap: 6px; }
  .mk { display: block; width: 100%; border: 0; text-align: left; padding: 14px 18px; background: var(--surface); color: var(--bone); cursor: pointer; transition: transform .18s cubic-bezier(.2, 1.5, .4, 1), background .15s; }
  .mk:hover { transform: translateX(8px); background: #2b1a18; } .mk:active { transform: scale(.98); }
  .mk.selected { background: #4a1310; }
  .mk-q { display: block; font: 600 18px/1.3 var(--sans); text-wrap: pretty; }
  .mk-odds { display: flex; align-items: center; gap: 12px; margin-top: 9px; font: 600 16px/1 var(--mono); }
  .mk-odds .y { color: var(--yes-t); min-width: 72px; } .mk-odds .n { color: var(--no-t); min-width: 68px; text-align: right; }
  .mk-odds .tug { flex: 1; height: 9px; background: var(--no); } .mk-odds .tug i { display: block; height: 100%; background: var(--yes); border-right: 3px solid var(--bone); }
  .mk-foot { display: block; margin-top: 8px; font-size: var(--fs-micro); color: var(--muted); }

  /* ---- markets: call ---- */
  #view-investigate[data-play-mode="gameplay"] .terminal { grid-template-columns: minmax(0, 1fr) 340px; gap: 26px 40px; align-items: start; }
  #view-investigate[data-play-mode="gameplay"] :is(#termListPanel, .term-main-head .term-stat, .term-check, .ticket > label, .amount, #ticketChecks, .acct, .tpanel-head, #gpOrderTimeline, #termSub) { display: none; }
  .steps { display: flex; gap: 4px; margin: 0 0 18px; padding: 0; list-style: none; }
  .steps li { flex: 1 1 0; display: flex; align-items: center; justify-content: center; min-height: 36px; font: italic 800 20px/1 var(--disp); background: #33241f; color: var(--muted); clip-path: ${SLANT}; }
  .steps li.done { background: var(--red); color: var(--bone); } .steps li.now { background: var(--bone); color: var(--bg); }
  .or-kicker { color: var(--muted); margin-bottom: 6px; } .or-kicker:empty { display: none; }
  .term-main-head { padding: 0; border: 0; }
  .term-title { font: italic 800 38px/1.05 var(--disp); text-wrap: balance; white-space: normal; }
  .tug-bar { position: relative; display: flex; height: 30px; background: var(--no); border: 0; overflow: hidden; clip-path: ${BAR}; }
  .tug-yes-fill { background: var(--yes); height: 100%; border-right: 5px solid var(--bone); transition: width .45s cubic-bezier(.2, 1.3, .4, 1); }
  .tug-no-fill { flex: 1; background: var(--no); } .tug-spark { display: none; }
  .tug-labels { position: absolute; inset: 0; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; color: var(--bg); font: 600 16px/1 var(--mono); }
  .tug-bar.lg { height: 58px; margin: 18px 0; clip-path: polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%); }
  .tug-bar.lg .tug-yes-fill { min-width: 138px; } .tug-bar.lg .tug-labels { font: italic 800 28px/1 var(--disp); padding: 0 26px; }
  .call-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-bottom: 18px; }
  .buff-row { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 0; }
  .buff-chip { font: 600 17px/1.3 var(--sans); color: var(--muted); background: none; border: 0; padding: 0; }
  .buff-chip.allow { color: var(--gain); } .buff-chip.warn { color: var(--warn); } .buff-chip.block { color: var(--risk); } .buff-chip.info { color: var(--bone); }
  .chart-wrap { height: 280px; margin: 0; background: var(--surface); border: 0; }
  .chart-tip { background: var(--bone); color: var(--bg); border: 0; font: 600 16px/1.4 var(--mono); }
  .chart-empty { font-size: 17px; color: var(--muted); }
  .chart-wrap { margin-bottom: 30px !important; } .or-chart-meta { position: absolute; left: 0; bottom: -27px; font-size: var(--fs-micro); color: var(--muted); }
  #paxDetailPanel { margin-top: 16px; }
  .pax-ob-grid { padding: 0 0 14px; border: 0; font-size: 16px; gap: 28px; }
  .term-ticket { background: var(--surface); padding: 22px 26px 24px 22px; clip-path: polygon(0 0, 100% 0, calc(100% - 20px) 100%, 0 100%); }
  .or-commit-head { font: italic 800 30px/1 var(--disp); }
  #view-investigate[data-play-mode="pro"] .or-commit-head { display: none; }
  .ticket { padding: 16px 0 0; gap: 16px; }
  .side-seg { background: none; border: 0; padding: 0; gap: 6px; }
  .side-btn { min-height: 66px; border: 0; color: var(--bone); font: italic 800 26px/1 var(--disp); background: #16414a; clip-path: ${SLANT}; cursor: pointer; transition: transform .16s cubic-bezier(.2, 1.7, .4, 1), background .15s; }
  .side-btn.no { background: #56203a; } .side-btn:hover { transform: translateY(-3px); } .side-btn:active { transform: scale(.95); }
  .side-btn.active, .side-btn[data-side="yes"].active, .side-btn[data-side="long"].active { background: var(--yes); color: var(--bg); box-shadow: none; }
  .side-btn.no.active { background: var(--no); color: var(--bg); }
  .quick { gap: 4px; } .quick button, .conf-seg button { min-height: 44px; padding: 0 8px; font: 600 18px/1 var(--mono); }
  .quick button.locked { opacity: 1; color: var(--dim); background: #241816; text-decoration: line-through; }
  .conf-seg { display: flex; gap: 4px; margin: 0; } .conf-seg .label { flex: 1 1 100%; } .conf-seg button { flex: 1; }
  .kvline:first-child { border-top: 0; }
  .hold-seal-btn { position: relative; width: 100%; min-height: 66px; overflow: hidden; background: var(--red); font: italic 800 27px/1.05 var(--disp); user-select: none; touch-action: manipulation; }
  .hold-seal-btn span { position: relative; z-index: 1; padding: 0 20px; }
  .hold-seal-fill { position: absolute; inset: 0 auto 0 0; width: 0; background: #7c120c; }
  .hold-seal-btn:disabled { background: #33241f; color: var(--muted); font-size: 22px; cursor: not-allowed; }
  .hold-seal-btn.sealed { background: var(--bone); color: var(--bg); } .hold-seal-btn.sealed .hold-seal-fill { background: var(--bone); }

  /* ---- markets: live and loot ---- */
  .gp-live-stage { display: grid; grid-template-columns: 230px minmax(0, 1fr) 300px; gap: 28px 36px; align-items: start; }
  .or-live-head { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 24px; }
  .or-live-kicker { font: italic 800 50px/1 var(--disp); } .or-live-clock { font: 600 26px/1 var(--mono); color: var(--money); }
  .vt-panel, .crowd-panel { display: flex; flex-direction: column; gap: 12px; }
  .vt-step { display: flex; align-items: center; gap: 12px; padding: 9px 0; font: 600 17px/1.25 var(--sans); color: var(--dim); border: 0; background: none; }
  .vt-step b { width: 26px; height: 26px; display: grid; place-items: center; font: 600 15px/1 var(--mono); background: #33241f; color: var(--muted); flex: none; }
  .vt-step.done { color: var(--bone); } .vt-step.done b { background: var(--bone); color: var(--bg); }
  .vt-step.now { color: var(--bone); } .vt-step.now b { background: var(--red); color: var(--bone); } .vt-step.fail { color: var(--risk); }
  .loot-panel { position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 14px; min-height: 440px; padding: 36px 30px; background: #4a100d; clip-path: polygon(0 0, 100% 0, calc(100% - 26px) 100%, 0 100%); }
  .loot-rays { position: absolute; left: 50%; top: 50%; width: 1600px; height: 1600px; margin: -800px; background: repeating-conic-gradient(#6d1712 0 9deg, transparent 9deg 30deg); animation: rays 60s linear infinite; }
  .loot-panel > :not(.loot-rays) { position: relative; }
  #gpLootEyebrow { font: 600 18px var(--sans); color: var(--bone) !important; } #gpLootHeadline { display: none; }
  #gpLiveStage[data-or-state="resolved"] #gpLootHeadline { display: block; font: italic 800 30px/1 var(--disp); }
  #gpLootTitle { font: italic 800 32px/1.1 var(--disp) !important; text-wrap: balance; }
  .loot-badge, .loot-outcome, .replay-outcome { font: italic 800 clamp(48px, 6vw, 84px)/.95 var(--disp); color: var(--bone); border: 0; }
  .loot-badge { font-size: clamp(38px, 4vw, 58px); white-space: nowrap; padding: 10px 34px; background: var(--red); clip-path: ${SLANT}; }
  .loot-outcome.won, .replay-reveal.won .replay-outcome { color: var(--money); animation: stamp .35s cubic-bezier(.2, 1.6, .4, 1); }
  @keyframes stamp { from { transform: rotate(-10deg) scale(1.9); } }
  .loot-pnl { font: 600 26px/1.3 var(--mono); }
  .loot-rcpt { font: 500 16px/1.4 var(--sans); color: var(--text-2); border: 0; }
  .crowd-chat { font-size: 17px; } .crowd-chat p { margin: 0 0 6px; } .crowd-chat p b { color: var(--yes-t); margin-right: 6px; } .crowd-chat p.no b { color: var(--no-t); }
  .live-pill { display: inline-flex; align-items: center; gap: 8px; font: 600 16px var(--sans); color: var(--muted); }
  .live-pill i { width: 10px; height: 10px; border-radius: 50%; background: #57463f; } .live-pill.on { color: var(--bone); } .live-pill.on i { background: var(--gain); }
  .live-scenes { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; } .live-url { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .live-url code { flex: 1 1 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 8px 10px; }
  .loot-stage { max-width: 760px; border: 0; padding: 0; margin: 0; } .loot-title, .replay-title { font: italic 800 42px/1.05 var(--disp); text-wrap: balance; }
  .loot-lines { font: 600 17px/1.5 var(--sans); color: var(--money); }

  /* ---- replay, open calls ---- */
  .replay-grid { gap: 28px 44px; } .replay-sides { gap: 6px; }
  .replay-side { min-height: 92px; border: 0; background: #16414a; clip-path: ${SLANT}; padding: 14px 30px; justify-content: center; transition: transform .16s cubic-bezier(.2, 1.7, .4, 1); }
  .replay-side:hover { transform: translateY(-3px); } .replay-side.no { background: #56203a; }
  .replay-side b { font: italic 800 30px/1 var(--disp); } .replay-side span { color: inherit; font: 600 17px var(--mono); }
  .replay-side.yes.on { background: var(--yes); color: var(--bg); box-shadow: none; } .replay-side.no.on { background: var(--no); color: var(--bg); box-shadow: none; }
  #replayCard .conf-seg { margin: 16px 0; max-width: 460px; } #replayCard .hold-seal-btn { max-width: 460px; }
  .replay-reveal { border: 0; padding: 18px 22px; background: var(--surface); }
  .party-grid { gap: 30px 40px; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); }
  .party-card { border: 0; background: none; padding: 0; gap: 8px; } .party-card h3 { font: 600 19px/1.3 var(--sans); }
  .side-tag { font: italic 800 26px/1 var(--disp); color: var(--yes-t); } .side-tag.n { color: var(--no-t); }
  .party-row { border: 0; border-top: 1px solid var(--line-2); padding: 13px 0; font-size: 17px; }
  .up { color: var(--gain); } .down { color: var(--risk); }

  /* ---- pro terminal ---- */
  #view-investigate[data-play-mode="pro"] { gap: 24px; }
  #view-investigate[data-play-mode="pro"] .terminal { grid-template-columns: 270px minmax(0, 1fr) 300px; gap: 28px; }
  .pax-strip { background: none; border: 0; padding: 0; } .pax-attr, .checked-by { font: 500 16px/1.4 var(--sans); color: var(--muted); }
  .term-search { background: none; border: 0; padding: 0; color: var(--muted); } .term-search input { width: 260px; min-height: 44px; }
  .tpanel-head { padding: 0 0 10px; border: 0; } .term-list { max-height: 620px; }
  .trow { padding: 12px 14px; border: 0; border-top: 1px solid var(--line); } .trow:hover { background: var(--surface); } .trow.active { background: #4a1310; }
  .trust-links { font-size: 16px; } .trow-title { font-size: 17px; white-space: normal; line-height: 1.25; } .trow-price, .trow-meta, .trow-chg, .venue-tag { font-size: 15px; color: var(--muted); } .trow-price { color: var(--bone); }
  .venue-tag { background: none; padding: 0; } .venue-tag[class] { color: var(--muted); }
  .term-stat .v { font: 600 21px/1.2 var(--mono); } .term-price { font-size: 30px !important; color: var(--bone); text-shadow: none; }
  #view-investigate[data-play-mode="pro"] .term-main-head { padding-bottom: 16px; } #view-investigate[data-play-mode="pro"] .term-main-head > div:first-child { flex: 1 1 100% !important; } #view-investigate[data-play-mode="pro"] #termSub { display: none; } #view-investigate[data-play-mode="pro"] .term-title { font-size: 32px; }
  .term-check { padding: 16px 0; border: 0; } .acct { padding: 14px 0 0; border: 0; } .acct .label { font: 500 15px var(--sans); }
  .amount { border: 0; background: #2b1f1c; border-bottom: 3px solid #8a7266; } .amount input { border: 0; font: 600 24px var(--mono); }
  .checklist { padding: 0; background: none; } .ck { font-size: 16px; }
  .market-strip { gap: 6px; } .mchip { min-width: 210px; padding: 12px 24px; clip-path: ${SLANT}; background: var(--surface); } .mchip:hover { background: #2b1a18; }
  .mchip-top { font: 500 15px var(--sans); color: var(--muted); } .mchip-name { font: 600 18px/1.4 var(--sans); }

  /* ---- work ---- */
  .hero { padding: 0; } .hero::before, .hero::after { display: none; } .hero h1 { font: italic 800 50px/1.02 var(--disp); text-wrap: balance; } .hero p { font-size: 18px; }
  .hero .powered { display: none; } #heroEyebrow { display: none; }
  .loop { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 26px 36px; } .loop-arrow { display: none; }
  .mission-grid { gap: 28px 40px; } .mission { background: none; border: 0; border-top: 4px solid var(--line-2); padding: 16px 0 0; } .mission.on { border-color: var(--vermilion); }
  .mission-tag { font: 500 16px var(--sans); color: var(--muted); } .mission-title { font: italic 800 28px/1.05 var(--disp); }
  .mission-meta { font-size: 16px; } .mission-meta span { font: 500 15px var(--sans); color: var(--muted); } .mission-foot { justify-content: flex-start; } .mission-foot > span { display: none; }
  .upnext { background: #4a1310; padding: 24px 40px 24px 28px; clip-path: polygon(0 0, 100% 0, calc(100% - 26px) 100%, 0 100%); } .upnext-title { font: italic 800 32px/1.05 var(--disp); text-wrap: balance; }
  .upnext .pill, .upnext .card-sub { color: var(--text-2); }
  .work-hook { display: none !important; }

  /* ---- record ---- */
  .prof-level, .trust-dial { width: 116px; height: 116px; background: conic-gradient(var(--money) calc(var(--pct, 0) * 1%), var(--line) 0); } .trust-dial { background: conic-gradient(var(--bone) calc(var(--pct, 0) * 1%), var(--line) 0); }
  .prof-level::before, .trust-dial::before { background: var(--bg); } .prof-level .num, .trust-dial .num { font: italic 800 50px/1 var(--disp); } .trust-dial .num { font-size: 38px; }
  .prof-level .lbl, .trust-dial .lbl { font: 500 15px var(--sans); } #profHeadline { font: italic 800 34px/1.05 var(--disp) !important; }
  .prof-stats { gap: 6px 26px; } .class-card .lv { font: 600 18px var(--mono); color: var(--bone); } .class-card { gap: 8px; } .nw-xp-num { font: 600 16px var(--mono); }

  /* ---- style ---- */
  .wd-grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 14px; }
  .wd-card { background: var(--surface); padding: 0 16px 16px; gap: 8px; transition: transform .2s cubic-bezier(.2, 1.6, .4, 1); } .wd-card:hover { transform: translateY(-5px); }
  .wd-card.worn { background: #4a1310; } .wd-card.locked { opacity: 1; } .wd-card.locked .wd-swatch canvas { filter: brightness(.6); }
  .wd-swatch { height: 150px; margin: 0 -16px 6px; background: #4a100d; } .wd-swatch canvas { width: 130px; height: 130px; } .wd-card.worn .wd-swatch { background: var(--vermilion); }
  .wd-card .card-title { font-size: 25px; } .wd-card > :last-child { margin-top: auto; } .rar { font: 500 15px var(--sans); } .rar[class] { color: var(--muted); }
  .shop-price { font: 600 18px var(--mono); } .shop-confirm { border: 0; background: var(--surface); padding: 20px 24px; }

  /* ---- settings ---- */
  .prov-grid { gap: 6px; } .prov { border: 0; background: var(--surface); padding: 14px 20px; clip-path: ${SLANT}; } .prov:hover { background: #2b1a18; } .prov.on { border: 0; padding: 14px 20px; background: var(--red); } .prov.on .prov-o, .prov.on * { color: var(--bone); }
  .prov-n { font: 600 18px/1.3 var(--sans); }

  /* ---- dialogs ---- */
  .notice-scrim { background: rgba(20, 4, 3, .84); backdrop-filter: none; } .notice-card { background: var(--bg); border: 0; border-top: 6px solid var(--red); padding: 30px 34px; }
  .notice-title { font: italic 800 38px/1.02 var(--disp); } .notice-lead { font-size: 17px; }
  .notice-item { background: none; padding: 12px 0; border-top: 1px solid var(--line-2); font: 500 17px/1.4 var(--sans); } .notice-item input { width: 24px; height: 24px; }
  .wiz-steps span { height: 10px; clip-path: ${BAR}; background: var(--line); } .wiz-steps span.done { background: var(--vermilion); }
  .wiz-choice button { border: 0; background: var(--surface); padding: 16px 20px; } .wiz-choice button[aria-pressed="true"] { background: #4a1310; } .wiz-choice strong { font: italic 800 25px/1.1 var(--disp); } .wiz-choice small { font-size: 16px; }
  .chat-drawer { top: 0; right: 0; bottom: 0; z-index: 80; background: var(--bg); border: 0; border-left: 4px solid var(--red); } .scrim { z-index: 75; background: rgba(20, 4, 3, .6); }
  .chat-header { border: 0; } .chat-header > div:first-child > span:first-child { font: italic 800 28px/1 var(--disp) !important; } .chat-header .card-sub { font: 500 16px/1.4 var(--sans) !important; }
  .msg { font-size: 17px; padding: 12px 18px; } .msg.user { background: var(--red); color: var(--bone); } .msg.user .msg-meta { color: var(--bone); } .msg.nami { background: var(--bone); color: var(--bg); } .msg-meta { font: 600 15px var(--sans); } .msg.nami .msg-meta { color: #5b4b43; }
  .chat-controls { border-top: 1px solid var(--line-2); } .icon-btn { width: 44px; height: 44px; color: var(--bone); }

  @media (max-height: 820px) and (min-width: 981px) { .nami-window, .nami-window[data-mood] { height: calc(100% - 300px); } .day .bar, .day > .day-row:nth-of-type(3) { display: none; } }
  @media (max-width: 1360px) {
    :root { --col: 310px; } .top { gap: 10px 14px; } .top-btn { padding: 0 18px; } .top-right .btn { padding: 0 18px; } .top-lv .bar { width: 52px; }
    .gp-live-stage { grid-template-columns: 200px minmax(0, 1fr); } .crowd-panel { grid-column: 1 / -1; }
    #view-investigate[data-play-mode="pro"] .terminal { grid-template-columns: 230px minmax(0, 1fr); }
    #view-investigate[data-play-mode="pro"] .term-ticket { grid-column: 1 / -1; }
  }
  @media (max-width: 1240px) { .gp-hub { grid-template-columns: minmax(0, 1fr); } #view-investigate[data-play-mode="gameplay"] .terminal { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 980px) {
    .app { flex-direction: column; padding: 0; } .loop, .grid-3, .grid-4 { grid-template-columns: minmax(0, 1fr); }
    .top { flex-wrap: wrap; padding: 8px 16px 0; gap: 6px 12px; } .top-logo { flex: 1; font-size: 34px; } .top-nav { order: 9; flex: 1 1 100%; margin: 0 -16px; padding: 0 16px 8px; } .top-btn { min-height: 44px; }
    .companion-col { position: relative; top: 0; width: 100%; height: auto; min-height: 232px; flex: none; } .companion-col::before { top: 45%; left: 24%; }
    .nami-window, .nami-window[data-mood] { inset: 0 auto 0 0; width: 44%; height: 100%; min-height: 0; } .nw-stage, .nami-window[data-mood] .nw-stage { inset: 0; } 
    .nami-low { position: relative; margin-left: 38%; padding: 16px 0 14px; min-height: 232px; display: flex; flex-direction: column; justify-content: flex-end; } .nami-low::before, .day, .rpg-actions, body[data-view="investigate"] .rpg-actions { display: none; }
    .say { margin: 0 12px 0 0; } .say-box { padding: 12px 18px 12px 14px; } .rpg-text { font-size: 16px; max-height: 66px; min-height: 0; } .rpg-form button { display: none; }
    main { min-height: 0; padding: 12px 16px 90px; } .view-title, .hero h1, .or-live-kicker { font-size: 40px; } .term-title { font-size: 30px; }
    .map-tools { width: 100%; } .map-tools input { flex: 1; width: auto; min-width: 0; } .map-node { font-size: 15px; padding: 0 9px; } .map-node.hot { font-size: 20px; }
    .asia-map-stage { width: calc(100% + 32px); margin: 0 -16px; aspect-ratio: 800 / 560; }
    .gp-live-stage, #view-investigate[data-play-mode="pro"] .terminal, .prov-grid { grid-template-columns: minmax(0, 1fr); }
    .form-grid-2, .form-grid-3 { grid-template-columns: minmax(0, 1fr); } .steps li { font-size: 17px; } .notice-card { padding: 22px 20px; } .upnext { padding: 20px 28px 20px 18px; }
    .grow-1, .grow-2 { flex-basis: 100%; } .term-search, .term-search input { width: 100%; }
  }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;
