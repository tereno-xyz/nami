# Changelog

## 0.4.0 (unreleased)

- **The mission is the front page.** `/` shows one goal (start amount x5), the last launch at the gate, and the one thing that needs you. The full console moved to `/console`; the game stays at `/play`.
- **NAMI trades practice money by herself.** Every token passes two gates first: Tereno's launch check, then a pool check ($10k liquidity, $1k daily volume). Then a buy and an immediate sale are quoted on Base itself, because listed pool sizes can be hours out of date. Anything unknown is held. Practice fills include the sell tax and at least 1% per side.
- **Real money on Base, opt-in.** Off until the owner types the acknowledgment. NAMI never holds a trading key: she prepares exact, short-lived approvals and one swap after a fresh `allow`, and the owner's browser wallet signs each one. Any token with a Uniswap V2, V3 or V4 pool against ETH, WETH or USDC can be traded. Trades are booked from their on-chain receipt. Up to $100 per mission and $20 per trade. `NAMI_MAINNET_ENABLED=false` removes it.
- **Polymarket stays practice-only**, and only after Tereno clears how the question resolves.
- **Fixed:** the watcher read the launches feed at the wrong level, so blocked launches were never flagged. A practice order can no longer hide a verdict Tereno already gave.
- The owner notice changed, so everyone is asked to accept it again.

## 0.3.0 (2026-12-22)

### Console
- **The full console now looks like the game.** Six menu entries (Markets, Work, Record, Wallet, Style, Settings), NAMI large on the side, and her speech box as the place to talk to her.
- **Approvals sit in her speech box**, with what is being asked and what it costs next to Approve and Not now, on every screen.
- **Markets**: a map of Asia, one featured market and a short list; Call, Live, Replay and Pro terminal are tabs of the same place.
- The price chart retries once by itself when it fails to load.

### Game
- **Play** opens NAMI as a Godot RPG in the browser: Scout, Check, Call and Seal, contracts for Tereno, the wardrobe and NAMI Zero looks.

### Unchanged guarantees
- Practice mode by default, approvals for anything paid, hard caps, kill switch, keys never in prompts.

## 0.2.1 — 2026-12-04

### Security Hardening (Web3, x402, Local & Hosted Console)
- **Hardened x402 payment signing (`@tereno/nami-tereno-bridge`):** strictly enforces canonical Base/Base Sepolia USDC, EIP-3009 only (rejecting Permit2 and `erc20ApprovalGasSponsoring`/`maxUint256` auto-approvals), bounded `maxTimeoutSeconds` (≤ 300s), non-zero `payTo` (with optional `TERENO_ALLOWED_PAY_TO` allowlist), `redirect: "error"`, real `PAYMENT-SIGNATURE` persistence in the crash-safe WAL before transmission, and ledger debiting by the exact signed EIP-3009 USDC amount.
- **Catalog, Policy & Ledger invariants (`@tereno/nami-economics`):** rejects negative/`NaN`/out-of-bounds catalog prices and ledger values, adds atomic synchronous `reserve()`/`commitReservation()`/`releaseReservation()` against concurrent TOCTOU budget races, cross-process ledger refresh, fail-closed Kill Switch checks across all EIP-712/SIWE signing methods, dual-wallet isolation checks on runtime `attachIntelSigner()`, and AES-256-GCM AAD + `scrypt N=2^17` (12+ char passphrase) in v2 keystores (backwards-compatible with v1).
- **Web3 execution & inspection (`@tereno/nami-markets`):** wraps `SwapRouter02` swaps in `multicall(deadline, [exactInputSingle])`, enforces `minAmountOutUnits > 0n` against MEV sandwiching, binds `auditReport.subject`/venue/freshness to `tokenOut`, upgrades local `byo_compute` bytecode scanner with block pinning + proper `PUSH` skipping + proxy/`DELEGATECALL`/`SELFDESTRUCT` detection, and bounds watcher/market-data caches & tick re-entrancy.
- **Dashboard, Core, CLI & Social hardening:** adds per-boot local session token auth (`HttpOnly; SameSite=Strict` + Bearer) on `/api/*` and `/api/companion-session`, global `try/catch` and symlink protection on `/character/*`, SSRF blocking (`baseRpcUrl`, `ollama` disabled in hosted mode, strict Discord webhook host check), CSP & full escaping in UI, indirect prompt-injection boundary for external watcher telemetry, paid-check approval gate in `NAMI_AUDIT_MARKET`, `x-goog-api-key` header for Gemini, stops auto-loading untrusted `cwd/.env`, adds `--passphrase-file` + masked TTY prompts, and strips ANSI/OSC sequences in CLI output.

## 0.2.0 — 2026-12-04

### Console
- New navigation: **Today · Missions · Investigate · Wallet · Settings**. Chat is no longer a tab: you talk to NAMI from an input inside her always-open window, with quick asks and a History drawer.
- **Missions**: the watcher, $0 quest work and on-demand checks are shown as three missions (Sentinel, Worker, Bodyguard), each with cadence, budget, approval rule and last run, and a one-click toggle.
- **Create your agent**: a 4-step first-run setup (first job → spending limits → brain → free first check) after the owner notice.
- **Weekly report card** in Wallet: last 7 days from the local ledger (checks, reuse, quests, credits, spend). *Copy text* and *Download card* (1200×1200 PNG) for sharing.

### Server & CLI
- `GET /api/report/weekly` and `nami report [--json]`.
- **Hosted mode** (`NAMI_HOSTED_PROXY_SECRET`, `NAMI_PUBLIC_ORIGIN`, `NAMI_HOSTED_LABEL`) so an authenticated gateway such as NAMI Cloud can serve the console. The server still binds to 127.0.0.1; in hosted mode every API call and the companion socket require the gateway secret, and only the configured public origin is accepted.
- `/api/companion-session` now also returns `wsPath`, and the console builds the socket URL from its own origin when hosted.

### Unchanged guarantees
- Practice mode by default, approvals for anything paid, hard caps, kill switch, keys never in prompts, prediction markets off by default.
