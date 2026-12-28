import { NAMI_NOTICE_ACKS, NAMI_NOTICE_VERSION } from "@tereno/nami-economics";

/**
 * The mission: NAMI's front door. One question per screen, plain words, no levels or points.
 * Every value from the server reaches the page through textContent, never as markup.
 */
export function renderMissionHtml(o: { hosted: boolean }): string {
  const boot = JSON.stringify({ hosted: o.hosted, version: NAMI_NOTICE_VERSION, acks: NAMI_NOTICE_ACKS }).replace(/</g, "\\u003c");
  return PAGE.replace("__BOOT__", boot);
}

const PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NAMI</title><meta name="robots" content="noindex">
<style>
@font-face{font-family:"Barlow Condensed";src:url(/assets/fonts/BarlowCondensed-ExtraBoldItalic.ttf);font-weight:800;font-style:italic;font-display:swap}
@font-face{font-family:Barlow;src:url(/assets/fonts/Barlow-Medium.ttf);font-weight:500;font-display:swap}
@font-face{font-family:Barlow;src:url(/assets/fonts/Barlow-SemiBold.ttf);font-weight:600;font-display:swap}
:root{color-scheme:dark;--ink:#0d0a0a;--raise:#2a1f1c;--line:#57463f;--edge:#7d6a61;--bone:#f6ede0;--soft:#d3c6b9;--red:#f0281e;--redtext:#ff6a5c;--gold:#f2b84b;--green:#7fd6a0}
*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
body{margin:0;background:var(--ink);color:var(--bone);font:500 17px/1.5 Barlow,system-ui,sans-serif}
h1,h2,h3,p,ul{margin:0}a{color:var(--bone)}
.d{font-family:"Barlow Condensed",Impact,sans-serif;font-weight:800;font-style:italic;line-height:.95}
h1,h2,h3{font:italic 800 34px/1 "Barlow Condensed",Impact,sans-serif}
button,.b{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border:1px solid var(--edge);background:none;color:var(--bone);font:600 16px Barlow,sans-serif;text-decoration:none;cursor:pointer}
button:hover,.b:hover{border-color:var(--bone)}button:disabled{opacity:.55;cursor:default}
.go{background:var(--red);border-color:var(--red);color:var(--ink);font-size:18px;min-height:52px}
:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
input[type=text],input[type=number]{width:100%;min-height:52px;padding:0 14px;background:#1d1513;border:1px solid var(--edge);color:var(--bone);font:500 18px Barlow,sans-serif}
input[type=checkbox]{width:24px;height:24px;margin:0;flex:none;accent-color:var(--red)}
header{display:flex;flex-wrap:wrap;gap:8px 28px;align-items:center;padding:14px 4vw}
header .logo{font-size:36px;text-decoration:none}
nav{display:flex;flex-wrap:wrap;gap:0 22px;flex:1}
nav a{display:inline-flex;align-items:center;min-height:44px;text-decoration:none;color:var(--soft);font-weight:600;border-bottom:3px solid transparent}
nav a[aria-current]{color:var(--bone);border-color:var(--red)}
.tools{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
.badge{font-weight:600;color:#1a1210;background:var(--gold);padding:5px 12px}.badge.real{background:var(--red);color:var(--ink)}
main:focus{outline:0}main{padding:8px 4vw 48px;display:flex;flex-direction:column;gap:28px;max-width:1500px}
.top{display:flex;flex-wrap:wrap;gap:4px 24px;align-items:baseline;justify-content:space-between}
.money{font-size:clamp(64px,9vw,116px);line-height:.9}
.bar{height:14px;background:#3a2c28;margin-top:14px}.bar i{display:block;height:100%;background:var(--red);transition:width .6s}
.cols{display:flex;flex-wrap:wrap;gap:20px;align-items:stretch}
.gate{flex:2 1 520px;background:var(--bone);color:#1a1210;padding:26px 30px;display:flex;flex-direction:column;gap:18px}
.gate .name{font-size:clamp(44px,6.4vw,88px);overflow-wrap:anywhere}.verdict{font-size:44px}
.head{display:flex;flex-wrap:wrap;gap:6px 24px;justify-content:space-between;align-items:flex-end}
.checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:14px;border-top:3px solid #1a1210;padding-top:16px}
.checks b{display:block;font:600 26px/1.3 Barlow,sans-serif}.bad{color:#c2150d}.ok{color:#14603a}.wait{color:#7a4b00}
.chips{display:flex;flex-wrap:wrap;gap:8px}.gate button{min-height:44px;padding:0 14px;border:2px solid #1a1210;color:#1a1210}.gate button[aria-pressed=true]{background:#1a1210;color:var(--bone)}
.side{flex:1 1 320px;background:var(--raise);padding:26px 28px;display:flex;flex-direction:column;gap:14px}
.acts{display:flex;flex-wrap:wrap;gap:10px;margin-top:auto}.acts .go{flex:1 1 150px}
.sum{display:flex;flex-wrap:wrap;gap:12px 48px;border-top:1px solid var(--line);padding-top:20px}.sum .d{font-size:44px;margin-right:8px}
.fine{font-size:15px;color:#bfb0a3}.soft{color:var(--soft)}.up{color:var(--green)}.down{color:var(--redtext)}
.rows{border-top:1px solid var(--line)}.row{display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center;border-bottom:1px solid var(--line);padding:14px 0}
.row .n{flex:1 1 180px;font-weight:600;font-size:19px;overflow-wrap:anywhere}.row .w{flex:3 1 320px;color:var(--soft)}.row .v{flex:0 1 auto;font-weight:600}
.empty{padding:28px 0;color:var(--soft);max-width:44em}
.pick{display:flex;flex-wrap:wrap;gap:10px}.pick button{flex:1 1 80px;padding:0 6px;min-height:80px;font:italic 800 32px "Barlow Condensed",Impact,sans-serif;border-width:2px}.pick button[aria-pressed=true]{background:var(--bone);color:#1a1210;border-color:var(--bone)}
.panel{background:var(--raise);padding:26px 28px;display:flex;flex-direction:column;gap:16px;flex:1 1 380px}
.panel ul{padding-left:20px}.panel li{margin:6px 0}
.agree{display:flex;gap:14px;align-items:flex-start;cursor:pointer;color:var(--soft);font-size:16px}
.alert{background:var(--red);color:var(--ink);padding:12px 4vw;font-weight:600}
details{position:relative}summary{list-style:none;cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600;color:var(--soft)}summary::-webkit-details-marker{display:none}
details div{position:absolute;z-index:5;background:var(--raise);border:1px solid var(--edge);padding:8px 18px;display:grid;width:max-content}details div a{border:0}
canvas{width:100%;height:auto;max-width:900px;display:block}
dialog{border:0;background:var(--ink);color:var(--bone);padding:0;max-width:680px;width:calc(100% - 32px);border-top:6px solid var(--red)}dialog::backdrop{background:rgba(13,10,10,.86)}
dialog form{padding:32px;display:flex;flex-direction:column;gap:20px}dialog h2{font-size:46px}
@media(max-width:600px){.gate,.side,.panel,dialog form{padding:22px 20px}.checks{grid-template-columns:1fr 1fr}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<div class="alert" id="alert" role="alert" hidden></div>
<header><a class="d logo" href="#today" aria-label="NAMI, today">NAMI</a>
<nav aria-label="Main"><a href="#today">Today</a><a href="#trades">Trades</a><a href="#gate">At the gate</a><a href="#rules">Rules</a><details id="more"><summary>More</summary><div id="moreList"></div></details></nav>
<div class="tools"><span class="badge" id="badge">Practice money</span><button id="stop" class="go" type="button">Stop everything</button></div></header>
<main id="main" tabindex="-1"><p class="empty">Reading today's launches…</p></main>
<dialog id="notice" aria-labelledby="nt"><form method="dialog"><h2 id="nt">Before she starts</h2>
<p>NAMI trades practice money by herself. Real money is off until you turn it on, and then your own wallet signs every trade.</p>
<label class="agree"><input type="checkbox" id="agree"><span>I'm 18 or older and this is legal where I live. NAMI is a tool, not advice: her checks can be wrong or out of date, and I'm responsible for what I approve and for any losses.</span></label>
<button class="go" id="accept" type="button" disabled>Start</button></form></dialog>
<script>
(() => {
'use strict';
const BOOT = __BOOT__;
const $ = (id) => document.getElementById(id);
const main = $('main');
let s = null, picked = null, cat = 'stopped', busy = '', payFor = null, shareUrl = null, timer = 0;

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') n.addEventListener('click', v);
    else if (k === 'cls') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c !== null && c !== undefined && c !== false) n.append(c);
  return n;
}
const btn = (label, on, cls) => el('button', { type: 'button', cls, on, text: label, disabled: Boolean(busy) });
const usd = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n) => (Math.abs(n) < 0.005 ? '$0.00' : (n > 0 ? '+' : '−') + usd(Math.abs(n)));
const tone = (n) => (n > 0.004 ? 'up' : n < -0.004 ? 'down' : '');
const time = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const say = (msg) => { $('alert').textContent = msg || ''; $('alert').hidden = !msg; };

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 402 && j.billingUrl) { location.assign(j.billingUrl); throw new Error('Your plan has ended.'); }
  if (r.status === 401 && BOOT.hosted) { location.assign('/_cloud/login'); throw new Error('Log in again.'); }
  if (!r.ok || j.ok === false) throw new Error(j.error || 'NAMI did not answer. Try again in a moment.');
  return j;
}
async function act(label, fn) {
  if (busy) return;
  busy = label; say(''); draw();
  try { const j = await fn(); if (j && j.gate) s = j; } catch (e) { say(e && e.code === 4001 ? 'You declined in your wallet. Nothing was sent.' : (e && e.message) || String(e)); }
  busy = ''; draw();
}
async function load() {
  clearTimeout(timer);
  try { const j = await api('/api/mission'); if (!busy) { s = j; draw.auto = true; draw(); draw.auto = false; } if ($('alert').dataset.net) { say(''); delete $('alert').dataset.net; } }
  catch (e) { say('Lost contact with NAMI. Trying again.'); $('alert').dataset.net = '1'; }
  timer = setTimeout(load, 15000);
}

/* ---------- wallet ---------- */
const wallet = () => { if (!window.ethereum || !window.ethereum.request) throw new Error('No wallet found. Install MetaMask, or open this page in your wallet\'s browser.'); return window.ethereum; };
async function account() { const a = await wallet().request({ method: 'eth_requestAccounts' }); if (!a || !a[0]) throw new Error('No account was shared.'); return a[0]; }
async function onBase() {
  try { await wallet().request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] }); }
  catch (e) { if (!e || e.code !== 4902) throw e; await wallet().request({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] }] }); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function mined(tx) {
  for (let i = 0; i < 90; i++) { const r = await wallet().request({ method: 'eth_getTransactionReceipt', params: [tx] }); if (r) { if (r.status !== '0x1') throw new Error('That transaction failed on Base. Only the network fee was spent.'); return; } await wait(2000); }
  throw new Error('Base is taking long to confirm. Check your wallet before trying again.');
}
async function settle(p) {
  for (let i = 0; i < 90; i++) {
    let j;
    try { j = await api('/api/mission/real/settle', p); } catch (e) { if (/failed on Base|not this trade|too long ago|already recorded|did not trade/.test(e.message)) localStorage.removeItem('nami-pending'); throw e; }
    if (!j.pending) { localStorage.removeItem('nami-pending'); return j; }
    await wait(2000);
  }
  throw new Error('Sent, but Base has not confirmed yet. Reload this page in a minute.');
}
async function trade(plan) {
  const acc = await account();
  if (acc.toLowerCase() !== plan.wallet.toLowerCase()) throw new Error('Switch your wallet to ' + plan.wallet.slice(0, 6) + '…' + plan.wallet.slice(-4) + '.');
  await onBase();
  const send = (t) => wallet().request({ method: 'eth_sendTransaction', params: [{ from: t.from, to: t.to, data: t.data, value: '0x0' }] });
  let tx = '';
  for (let i = 0; i < plan.txs.length; i++) {
    busy = 'Step ' + (i + 1) + ' of ' + plan.txs.length + ' in your wallet: ' + plan.txs[i].label; draw();
    tx = await send(plan.txs[i]);
    if (i < plan.txs.length - 1) await mined(tx);
  }
  const p = { planId: plan.planId, tx };
  localStorage.setItem('nami-pending', JSON.stringify(p));
  busy = 'Waiting for Base to confirm'; draw();
  return settle(p);
}
const buy = (address, pay) => act('Running a fresh check', async () => {
  const j = await api('/api/mission/real/buy', { address, pay: Boolean(pay) });
  if (j.needsPaid) { payFor = { kind: 'buy', id: address, ...j.needsPaid }; return null; }
  payFor = null; return trade(j);
});
const sell = (id) => act('Preparing the sale', async () => trade(await api('/api/mission/real/sell', { id })));

/* ---------- screens ---------- */
const verdictOf = (r) => ({ stopped: ['Stopped', 'bad'], held: ['Held', 'wait'], cleared: ['Cleared', 'ok'] })[r.decision.result];
function checksOf(r) {
  const cell = (q, a, bad) => el('div', {}, q, el('b', { cls: bad ? 'bad' : '', text: a }));
  const pool = r.liquidityUsd === null ? 'Unknown' : '$' + Math.round(r.liquidityUsd).toLocaleString('en-US');
  return [
    cell('Can it be sold?', r.canSell === null ? 'Unknown' : r.canSell ? 'Yes' : 'No', r.canSell === false),
    cell('Tax on selling', r.sellTaxBps === null ? 'Unknown' : Math.round(r.sellTaxBps / 100) + '%', r.sellTaxBps > 500),
    cell('Held by ten wallets', r.top10Pct === null ? 'Unknown' : r.top10Pct.toFixed(0) + '%', r.top10Pct > 40),
    cell('Money in the pool', r.decision.by === 'token' ? 'Not reached' : pool, r.decision.by === 'pool' && r.liquidityUsd !== null && r.liquidityUsd < 10000),
  ];
}
function gateCard() {
  const rows = s.gate.rows;
  if (!rows.length) return el('section', { cls: 'gate' }, el('h2', { text: s.gate.error ? 'The radar is not answering' : 'No launches yet' }), el('p', { text: s.gate.error ? 'She opens nothing without it, and tries again every minute.' : 'New Base tokens appear here as Tereno checks them.' }));
  // The default shows one of each outcome, so the rule is visible at a glance.
  const first = (f) => rows.find(f);
  const show = [first((r) => r.decision.result === 'cleared'), first((r) => r.canSell === false), first((r) => r.decision.result === 'stopped' && r.decision.by === 'pool'), first((r) => r.decision.result === 'stopped' && r.decision.by === 'token' && r.canSell !== false), first((r) => r.decision.result === 'held')].filter((x, i, a) => x && a.findIndex((y) => y && y.symbol === x.symbol) === i);
  const r = rows.find((x) => x.address === picked) || show[0] || rows[0];
  if (!show.includes(r)) show.unshift(r);
  const v = verdictOf(r);
  return el('section', { cls: 'gate', 'aria-label': 'At the gate' },
    el('div', { cls: 'head' }, el('h2', { cls: 'd name', text: r.symbol }), el('p', { cls: 'd verdict ' + v[1], text: v[0] })),
    el('div', { cls: 'checks' }, checksOf(r)),
    el('p', { text: r.decision.why, style: 'font-size:19px;min-height:56px' }),
    el('div', { cls: 'chips' }, show.map((x) => el('button', { type: 'button', 'aria-pressed': String(x === r), text: x.symbol, on: () => { picked = x.address; draw(); } }))));
}
function askCard() {
  const box = (...k) => el('section', { cls: 'side', 'aria-label': 'Needs you', 'aria-live': 'polite' }, ...k);
  if (busy) return box(el('h2', { text: 'One moment' }), el('p', { text: busy + '…' }));
  if (s.stopped) return box(el('h2', { text: 'Everything is stopped' }), el('p', { cls: 'soft', text: 'She keeps watching prices, but opens nothing until you resume.' }));
  const pay = (kind, id, run) => payFor && payFor.kind === kind && payFor.id === id
    ? [el('p', { text: 'The free check is used up for today. A paid one costs up to ' + usd(payFor.priceUsd) + ' in USDC.' }), payFor.canPay ? el('div', { cls: 'acts' }, btn('Pay ' + usd(payFor.priceUsd) + ' and check', run, 'go')) : el('p', { cls: 'soft' }, 'To pay for checks, set up the work wallet in the ', el('a', { href: '/console', text: 'full console' }), '.')] : null;
  if (s.mode === 'mainnet') {
    const out = s.positions.find((p) => p.exitWhy);
    if (out) return box(el('h2', { text: 'Time to sell ' + out.symbol }), el('p', { text: out.exitWhy }), el('p', { cls: 'soft', text: 'Now worth about ' + usd(out.valueUsd) + '. You paid ' + usd(out.costUsd) + '.' }), el('div', { cls: 'acts' }, btn('Sell with my wallet', () => sell(out.id), 'go')));
    if (s.entryBlock) return box(el('h2', { text: 'No new trades' }), el('p', { cls: 'soft', text: s.entryBlock }));
    const c = s.candidate;
    if (!c) return box(el('h2', { text: 'Nothing worth it yet' }), el('p', { cls: 'soft', text: s.noRoute ? plural(s.noRoute, 'token') + ' passed both gates, but cannot be bought and sold back at a fair price right now. She keeps looking.' : 'No new token has passed both gates. Waiting costs nothing.' }));
    const amount = Math.min(s.maxTradeUsd, s.cashUsd);
    return box(el('h2', { text: 'She would buy ' + c.symbol }), el('p', { text: c.decision.why }), el('p', { cls: 'soft', text: 'This is ' + usd(amount) + ' of your real money. A fresh Tereno check runs first, then your wallet asks you to sign.' }), pay('buy', c.address, () => buy(c.address, true)) || el('div', { cls: 'acts' }, btn('Buy ' + usd(amount), () => buy(c.address), 'go')));
  }
  const p = s.prediction;
  if (p && !s.entryBlock) {
    const post = (path, b) => () => act('Asking Tereno', async () => { const j = await api('/api/mission/prediction/' + path, { id: p.id, ...b }); payFor = j.needsPaid ? { kind: 'pm', id: p.id, ...j.needsPaid } : null; return j; });
    const skip = btn('Skip', post('skip', {}));
    const odds = 'The market says yes at ' + Math.round(p.yesPrice * 100) + '%.';
    if (p.verdict === 'allow') return box(el('h2', { text: 'Your call' }), el('p', { text: p.title }), el('p', { cls: 'soft', text: 'Tereno found no problem with how it resolves. ' + odds + ' Pick a side and she puts in ' + usd(Math.min(s.maxTradeUsd, s.cashUsd)) + ' of practice money.' }), el('div', { cls: 'acts' }, btn('Yes', post('pick', { side: 'yes' }), 'go'), btn('No', post('pick', { side: 'no' }), 'go'), skip));
    if (p.verdict !== 'unchecked') return box(el('h2', { text: 'Not this one' }), el('p', { text: p.title }), el('p', { cls: 'soft', text: 'Tereno sees a risk in how this question resolves, so she will not trade it.' }), el('div', { cls: 'acts' }, btn('Next question', post('skip', {}), 'go')));
    return box(el('h2', { text: 'She needs a yes' }), el('p', { text: p.title }), el('p', { cls: 'soft', text: 'Before anyone trades this Polymarket question, Tereno reads how it resolves: disputes, vague wording, 50-50 clauses.' }), pay('pm', p.id, post('check', { pay: true })) || el('div', { cls: 'acts' }, btn('Check it free', post('check', {}), 'go'), skip));
  }
  return box(el('h2', { text: s.entryBlock ? 'No new trades' : 'Nothing needs you' }), el('p', { cls: 'soft', text: s.entryBlock || 'She checks new launches every few minutes and buys only what passes both gates.' }),
    s.predictionsDown && el('p', { cls: 'fine', text: 'Polymarket cannot be reached from this server right now, so she is only working on Base.' }),
    ...s.positions.map((p) => el('div', { cls: 'top', style: 'border-top:1px solid var(--line);padding-top:12px' }, el('b', { style: 'overflow-wrap:anywhere', text: p.symbol }), el('span', {}, usd(p.valueUsd) + ' ', el('b', { cls: tone(p.valueUsd - p.costUsd), text: signed(p.valueUsd - p.costUsd) })))), s.paused && el('div', { cls: 'acts' }, btn('Resume', () => act('Resuming', () => api('/api/mission/pause', { paused: false })), 'go')));
}
function today() {
  const g = s.gate, open = s.positions.reduce((a, p) => a + p.valueUsd, 0);
  const num = (n, w) => el('p', {}, el('span', { cls: 'd', text: String(n) }), w);
  return [
    el('section', { 'aria-label': 'Goal' }, el('div', { cls: 'top' }, el('h1', { cls: 'd money', text: usd(s.equityUsd) }), el('p', { style: 'font-size:20px' }, 'Day ' + s.day + '. ' + usd(s.cashUsd) + ' in cash, ' + (s.positions.length ? usd(open) + ' in ' + plural(s.positions.length, 'trade') : 'nothing open') + '. Today ', el('b', { cls: tone(s.todayUsd), text: signed(s.todayUsd) })), el('p', { cls: 'd soft', style: 'font-size:44px', text: usd(s.goalUsd).replace('.00', '') })),
      el('div', { cls: 'bar', role: 'img', 'aria-label': usd(s.equityUsd) + ' of a ' + usd(s.goalUsd) + ' goal' }, el('i', { style: 'width:' + Math.max(0, Math.min(100, s.equityUsd / s.goalUsd * 100)) + '%' }))),
    el('div', { cls: 'cols' }, gateCard(), askCard()),
    el('section', { cls: 'sum', 'aria-label': 'Last 24 hours' }, num(g.checked, 'checked'), num(g.stoppedByToken, 'stopped by Tereno'), num(g.stoppedByPool, 'stopped for a thin pool'), num(g.held, 'held'), num(g.cleared, 'cleared'),
      el('p', { cls: 'fine', style: 'flex:1 1 100%', text: 'New Base tokens in the last 24 hours. Tereno samples launches every 30 minutes, so not every token is seen, and a check can miss things. Not financial advice. 18+' })),
    el('section', {}, el('h2', { text: 'What she did' }), el('div', { cls: 'rows', style: 'margin-top:14px' }, s.events.slice(0, 12).map((e) => el('div', { cls: 'row' }, el('span', { cls: 'n', text: e.symbol }), el('span', { cls: 'w', text: e.why }), el('span', { cls: 'fine', text: time(e.at) }))))),
  ];
}
function trades() {
  const real = s.mode === 'mainnet';
  const link = (tx) => tx && el('a', { href: 'https://basescan.org/tx/' + tx, target: '_blank', rel: 'noopener noreferrer', text: 'BaseScan' });
  const side = (p) => (p.side === 'long' ? '' : ' (' + p.side + ')');
  const old = (p) => (Date.now() - Date.parse(p.markedAt) > 10 * 60000 ? ' Last price read ' + time(p.markedAt) + '.' : '');
  return [
    el('h1', { style: 'font-size:clamp(44px,6vw,72px)', text: 'Trades' }),
    el('section', {}, el('h2', { text: 'Open now' }), s.positions.length ? el('div', { cls: 'rows', style: 'margin-top:14px' }, s.positions.map((p) => el('div', { cls: 'row' }, el('span', { cls: 'n', text: p.symbol + side(p) }), el('span', { cls: 'w', text: 'Put in ' + usd(p.costUsd) + ', worth ' + usd(p.valueUsd) + ' if sold now.' + old(p) }), el('span', { cls: 'v ' + tone(p.valueUsd - p.costUsd), text: signed(p.valueUsd - p.costUsd) }), link(p.buyTx), btn(real ? 'Sell with my wallet' : 'Close', () => (real ? sell(p.id) : act('Closing', () => api('/api/mission/close', { id: p.id }))))))) : el('p', { cls: 'empty', text: busy ? busy + '…' : 'Nothing open. Most days most tokens fail, and that is the point.' })),
    el('section', {}, el('h2', { text: 'Closed' }), s.history.length ? el('div', { cls: 'rows', style: 'margin-top:14px' }, s.history.map((t) => el('div', { cls: 'row' }, el('span', { cls: 'n', text: t.symbol + side(t) }), el('span', { cls: 'w', text: t.closeWhy + ' ' + usd(t.costUsd) + ' in, ' + usd(t.proceedsUsd) + ' out.' }), el('span', { cls: 'v ' + tone(t.pnlUsd), text: signed(t.pnlUsd) }), link(t.sellTx), el('span', { cls: 'fine', text: time(t.closedAt) })))) : el('p', { cls: 'empty', text: 'Closed trades stay here, wins and losses alike.' })),
    el('p', { cls: 'fine', text: real ? 'Amounts come from the transactions on Base. Network fees are not included.' : 'Practice fills include the token\'s tax and at least 1% lost on each side. A real trade can still do worse.' }),
  ];
}
function gateList() {
  const names = { stopped: 'Stopped', held: 'Held', cleared: 'Cleared' };
  const of = (k) => s.gate.rows.filter((r) => r.decision.result === k);
  return [
    el('h1', { style: 'font-size:clamp(44px,6vw,72px)', text: 'At the gate' }),
    el('p', { cls: 'soft', style: 'max-width:46em', text: 'Every new Base token goes through two gates. Tereno checks whether it can be sold. Then she checks that there is money in the pool to sell into.' }),
    el('div', { cls: 'tools', role: 'group', 'aria-label': 'Show' }, Object.keys(names).map((k) => el('button', { type: 'button', cls: k === cat ? 'go' : '', 'aria-pressed': String(k === cat), text: names[k] + ', ' + of(k).length, on: () => { cat = k; draw(); } }))),
    of(cat).length ? el('div', { cls: 'rows' }, of(cat).map((r) => el('div', { cls: 'row' }, el('span', { cls: 'n', text: r.symbol }), el('span', { cls: 'w', text: r.decision.why }), el('a', { cls: 'fine', href: 'https://basescan.org/token/' + r.address, target: '_blank', rel: 'noopener noreferrer', text: r.address.slice(0, 6) + '…' + r.address.slice(-4) })))) : el('p', { cls: 'empty', text: cat === 'cleared' ? 'Nothing has passed both gates in the last 24 hours. She waits.' : 'None right now.' }),
  ];
}
let draft = { start: null, budget: 10, typed: '' };
function rules() {
  const R = s.rules, real = s.mode === 'mainnet';
  const start = draft.start || (real ? 10 : s.startUsd);
  const practice = el('section', { cls: 'panel' }, el('h2', { text: 'Practice money' }), el('p', { cls: 'soft', text: 'She buys and sells by herself. Nothing real moves.' }),
    real ? btn('Go back to practice', () => act('Switching', () => api('/api/mission/mode', { mode: 'practice' }))) : [
      el('div', { cls: 'pick', role: 'group', 'aria-label': 'Starting amount' }, [10, 50, 100].map((n) => el('button', { type: 'button', 'aria-pressed': String(n === start), text: '$' + n, on: () => { draft.start = n; draw(); } }))),
      btn('Start again from $' + start, () => { if (draft.sure !== start) { draft.sure = start; draw(); return; } draft.sure = 0; act('Starting again', () => api('/api/mission/restart', { startUsd: start })); }),
      draft.sure === start && el('p', { text: 'This clears your practice trades. Press again to confirm.' })]);
  const input = el('input', { type: 'text', id: 'ack', autocomplete: 'off', value: draft.typed });
  const on = btn('Connect wallet and turn on', () => act('Connecting your wallet', async () => { const a = await account(); await onBase(); const j = await api('/api/mission/mode', { mode: 'mainnet', wallet: a, budgetUsd: draft.budget, ack: draft.typed }); draft.typed = ''; location.hash = '#today'; return j; }), 'go');
  on.disabled = Boolean(busy) || draft.typed !== s.real.ack;
  input.addEventListener('input', () => { draft.typed = input.value.trim(); on.disabled = draft.typed !== s.real.ack; });
  const money = el('section', { cls: 'panel' }, el('h2', { text: 'Real money' }),
    !s.real.enabled ? el('p', { cls: 'soft', text: 'Real money is not available on this server.' }) : real ? [
      el('p', { text: 'On, with wallet ' + s.wallet.slice(0, 6) + '…' + s.wallet.slice(-4) + '. She suggests. Your wallet signs every buy and every sale.' }),
      el('p', { cls: 'soft', text: 'She cannot sell for you. If you are away when a price falls, the trade stays open.' })] : [
      el('p', { cls: 'soft', text: 'She suggests, and your own wallet signs every buy and every sale. NAMI never holds your key. New tokens can go to zero in minutes, even after every check. Base only, through Uniswap. Each trade takes two or three confirmations in your wallet.' }),
      el('div', { cls: 'pick', role: 'group', 'aria-label': 'Real money amount' }, [10, 50, 100].map((n) => el('button', { type: 'button', 'aria-pressed': String(n === draft.budget), text: '$' + n, on: () => { draft.budget = n; draw(); } }))),
      el('label', { for: 'ack', text: 'Type "' + s.real.ack + '"' }), input, on]);
  return [
    el('h1', { style: 'font-size:clamp(44px,6vw,72px)', text: 'Rules' }),
    el('section', { cls: 'cols' }, practice, money),
    el('section', { cls: 'panel' }, el('h2', { text: 'What she always follows' }), el('ul', {}, [
      'Both gates must say yes, and a test trade on Base must find a way out. A missing answer counts as no.',
      'At most ' + usd(s.maxTradeUsd) + ' on any trade, and ' + R.maxOpen + ' trades open at once.',
      'No new trades for the day once she is down ' + usd(s.dailyStopUsd) + '.',
      'She leaves at +' + R.takeProfitPct + '%, at −' + R.cutLossPct + '%, after ' + R.maxHours + ' hours, or when money leaves the pool. A pool can empty faster than she can react.',
      'She never buys the same token twice.'].map((t) => el('li', { text: t }))),
      !real && el('div', {}, btn(s.paused ? 'Resume' : 'Pause new trades', () => act('Saving', () => api('/api/mission/pause', { paused: !s.paused }))))),
    BOOT.hosted && el('p', { cls: 'fine', text: 'NAMI may sleep while this page is closed. She does not trade while asleep, and picks up where she left off when you come back.' }),
  ];
}
function share() {
  const c = el('canvas', { width: 1200, height: 675, role: 'img', 'aria-label': 'Card for today' });
  const g = s.gate, stopped = g.stoppedByToken + g.stoppedByPool;
  const text = 'Day ' + s.day + ' of my NAMI run: ' + usd(s.equityUsd) + (s.mode === 'mainnet' ? '' : ' (practice money)') + '.\n\n' + g.checked + ' new Base tokens checked in 24h. She said no to ' + stopped + (g.cannotSell ? ', and ' + g.cannotSell + ' of those could not even be sold' : '') + '.';
  const dl = el('a', { cls: 'b go', download: 'nami-day-' + s.day + '.png', text: 'Download the card' });
  card(c, stopped).then(() => c.toBlob((b) => { if (!b) return; if (shareUrl) URL.revokeObjectURL(shareUrl); shareUrl = URL.createObjectURL(b); dl.href = shareUrl; }));
  return [el('h1', { style: 'font-size:clamp(44px,6vw,72px)', text: 'Share day ' + s.day }), c, el('div', { cls: 'tools' }, dl, el('a', { cls: 'b', target: '_blank', rel: 'noopener noreferrer', href: 'https://x.com/intent/tweet?text=' + encodeURIComponent(text), text: 'Write the post on X' })), el('p', { cls: 'fine', text: 'Download the card first, then attach it to the post. Your wallet address is not on it.' })];
}
const pic = new Image();
async function card(c, stopped) {
  await Promise.all([document.fonts.load('italic 800 60px "Barlow Condensed"'), document.fonts.load('600 26px Barlow'), pic.src ? 0 : new Promise((r) => { pic.onload = pic.onerror = r; pic.src = '/assets/nami-bust.webp'; })]);
  const x = c.getContext('2d'), F = (n) => 'italic 800 ' + n + 'px "Barlow Condensed", Impact, sans-serif';
  x.fillStyle = '#f0281e'; x.fillRect(0, 0, 1200, 675);
  if (pic.naturalWidth) { const h = 610, w = h * pic.naturalWidth / pic.naturalHeight; x.drawImage(pic, 1220 - w, 675 - h, w, h); }
  x.fillStyle = '#0d0a0a'; x.textBaseline = 'alphabetic';
  x.font = F(112); x.fillText('Day ' + s.day + '. She said', 56, 138); x.fillText('no ' + plural(stopped, 'time') + '.', 56, 236);
  x.font = '600 28px Barlow, sans-serif'; x.fillText(plural(s.gate.checked, 'new Base token') + ' checked. ' + s.gate.cannotSell + ' couldn\'t be sold.', 56, 292);
  x.font = F(38); let px = 56, py = 350;
  for (const r of s.gate.rows.filter((r) => r.decision.result === 'stopped')) {
    const w = x.measureText(r.symbol).width; if (w > 560) continue;
    if (px + w > 640) { px = 56; py += 44; } if (py > 580) break;
    x.fillText(r.symbol, px, py); x.fillRect(px, py - 14, w, 2); px += w + 16;
  }
  x.fillStyle = '#0d0a0a'; x.fillRect(0, 614, 1200, 61); x.fillStyle = '#f6ede0'; x.font = '600 22px Barlow, sans-serif';
  x.fillText(usd(s.equityUsd) + ' of ' + usd(s.goalUsd) + (s.mode === 'mainnet' ? '' : ', practice money'), 56, 652);
  x.textAlign = 'right'; x.fillText('NAMI, checks by Tereno', 1144, 652); x.textAlign = 'left';
}

const VIEWS = { today, trades, gate: gateList, rules, share };
let last = '';
function draw() {
  if (!s) return;
  const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'today';
  const focus = document.activeElement && document.activeElement.id;
  // Redrawing while someone types or reads the card would throw their work away.
  if (last === name && !busy && (focus === 'ack' || name === 'share') && draw.auto) return;
  main.replaceChildren(...VIEWS[name]().flat().filter(Boolean));
  document.querySelectorAll('nav a').forEach((a) => (a.getAttribute('href') === '#' + name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const real = s.mode === 'mainnet';
  $('badge').textContent = real ? 'Real money' : 'Practice money'; $('badge').className = 'badge' + (real ? ' real' : '');
  $('stop').textContent = s.stopped ? 'Resume' : 'Stop everything'; $('stop').disabled = Boolean(busy);
  if (!s.consent && !$('notice').open) $('notice').showModal();
  if (last !== name && last) { window.scrollTo(0, 0); $('more').open = false; }
  last = name;
}
$('moreList').append(...[['#share', 'Share today'], ['/console', 'Full console'], ['/play', 'Game']].concat(BOOT.hosted ? [['/_cloud/agents', 'Agent'], ['/_cloud/billing', 'Plan'], ['/_cloud/account', 'Account']] : []).map(([h, t]) => el('a', { href: h, text: t })));
$('stop').addEventListener('click', () => act('Saving', async () => { await api('/api/kill-switch', { active: !s.stopped, reason: 'mission_stop' }); return api('/api/mission'); }));
$('agree').addEventListener('change', () => { $('accept').disabled = !$('agree').checked; });
$('notice').addEventListener('cancel', (e) => e.preventDefault());
$('accept').addEventListener('click', () => act('Starting', async () => { await api('/api/consent', { version: BOOT.version, acks: BOOT.acks }); $('notice').close(); return api('/api/mission'); }));
addEventListener('hashchange', () => { draw.auto = false; draw(); main.focus({ preventScroll: true }); });
(async () => {
  await load();
  try { const p = JSON.parse(localStorage.getItem('nami-pending') || 'null'); if (p) act('Finishing your last trade', () => settle(p)); } catch { localStorage.removeItem('nami-pending'); }
})();
})();
</script></body></html>`;
