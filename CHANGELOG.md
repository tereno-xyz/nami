# Changelog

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
