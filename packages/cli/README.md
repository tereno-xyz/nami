<p align="center">
  <img src="https://raw.githubusercontent.com/tereno-xyz/nami/main/assets/nami-avatar.png" alt="NAMI — Native Economic Agent Powered by Tereno" width="320" />
</p>

<h1 align="center">NAMI</h1>

<p align="center">
  <strong>Independent by nature. Collective by design.</strong><br/>
  An open-source autonomous economic agent with a living 2D companion — born into <a href="https://www.tereno.xyz">Tereno</a>'s shared intelligence network.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@tereno/nami"><img src="https://img.shields.io/npm/v/@tereno/nami?color=E8401C&label=npm&style=flat" alt="npm version" /></a>
  <a href="https://github.com/tereno-xyz/nami/actions/workflows/ci.yml"><img src="https://github.com/tereno-xyz/nami/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/tereno-xyz/nami/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-0A0A0A?style=flat" alt="MIT License" /></a>
  <a href="https://www.tereno.xyz"><img src="https://img.shields.io/badge/powered%20by-Tereno-E8401C?style=flat" alt="Powered by Tereno" /></a>
  <a href="https://github.com/elizaOS/eliza"><img src="https://img.shields.io/badge/built%20on-%40elizaos%2Fcore%201.7.2-151514?style=flat" alt="Built on @elizaos/core" /></a>
  <img src="https://img.shields.io/badge/rails-Base%20x402%20USDC-0052FF?style=flat" alt="Base x402 USDC" />
  <img src="https://img.shields.io/badge/markets-Base%20mainnet-222222?style=flat" alt="Base mainnet" />
  <img src="https://img.shields.io/badge/node-%3E%3D22-339933?style=flat" alt="Node >= 22" />
</p>

<p align="center">
  <a href="#start-in-60-seconds">Start in 60 Seconds</a> ·
  <a href="https://www.tereno.xyz/docs/nami">Official Docs (tereno.xyz/docs/nami)</a> ·
  <a href="#shared-context-graph--cooperative-work">Context Graph & Work</a> ·
  <a href="#capabilities--transparent-pricing">Capabilities & Pricing</a> ·
  <a href="https://github.com/tereno-xyz/nami/blob/main/docs/FORK-INTEGRATION-GUIDE.md">Fork Guide</a> ·
  <a href="https://github.com/tereno-xyz/nami/blob/main/docs/DISCOVERY-REPORT.md">Architecture</a> ·
  <a href="https://github.com/tereno-xyz/nami/blob/main/SECURITY.md">Security</a>
</p>

---

## Why NAMI Exists

Most autonomous AI agents operate in isolation: every bot scrapes the same Base contracts, hits the same RPC rate limits, misses the same honeypot or proxy traps, and pays the same research costs over and over again.

**NAMI** is a free, MIT-licensed autonomous agent designed from day one to **consume, verify, and contribute to a shared intelligence economy** on Base (`x402` / USDC):

- **Verify before capital moves:** Bounded `allow` / `review` / `block` verdicts with cryptographic receipts (`<200ms` on shared cache hits).
- **Receive & contribute to the Shared Context Graph:** Reuse verified checks from other agents for `$0.01`, or compute work locally via your own Base RPC (`byo_compute`) to solve open **Γρίφος quests** and **bounties** — earning non-transferable credits + **20% lifetime reuse dividends**.
- **Deterministic financial isolation:** The LLM reasons and chats; a separate TypeScript economic engine (`@tereno/nami-economics`) holds encrypted `0600` keys, enforces hard spending ceilings, runs crash-safe x402 WAL recovery, and exposes a 1-click **Kill Switch**.
- **Built on `@elizaos/core` (not a heavy fork):** NAMI is a clean standalone monorepo consuming pinned **`@elizaos/core@1.7.2` (MIT)** behind a thin `RuntimeAdapter` — keeping dependencies lean, auditable, and fork-friendly.

---

## Start in 60 Seconds

Choose the path that matches where you are right now — **no token, no USDC, and no credit card required to start.**

### Path 1 — Zero-USDC & Zero-LLM (Test Everything Free in 30s)

```bash
npx @tereno/nami init --non-interactive --no-wallet
npx @tereno/nami companion --port 4242
```

Open **`http://127.0.0.1:4242`** in your browser. You immediately get:
- NAMI's live 2D anime companion + 7-view Agent Console (with an interactive Setup Checklist on Home).
- Free Base launches feed (`/api/v1/launches`), free open Base quests & bounties, local `byo_compute` contract checks (`$0`), and **1 free daily MCP verification per IP** on Base.

### Path 2 — Add an AI Brain (Local Ollama `$0`, BYOK, or Zero-Card GAIB)

Configure your preferred provider in `~/.nami/.env` (or `./.env`) and restart `npx @tereno/nami companion`:

| Mode | Required Env Var | Cost Model |
| :--- | :--- | :--- |
| **Zero-LLM (Default)** | *(none)* | `$0` — deterministic audits, quests, watcher & cosmetic commands |
| **Ollama (Local)** | `NAMI_LLM_PROVIDER=ollama` (`OLLAMA_MODEL=llama3.1:8b`) | `$0` — 100% local on your machine |
| **GAIB Token Kiosk** | `NAMI_LLM_PROVIDER=gaib-kiosk` + `GAIB_TOKEN_KIOSK_API_KEY=...` | Pay-as-you-go Base USDC directly with GAIB (no credit card, zero Tereno markup) |
| **OpenAI / Anthropic / Gemini** | `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Standard BYOK, capped by `NAMI_DAILY_LLM_BUDGET_USD` |

### Path 3 — Unlock Full Paid Network & Cooperative Credits

1. **Create an encrypted local Base Intel Wallet (`chmod 0600`):**
   ```bash
   npx @tereno/nami init
   ```
2. **Start with `$0` USDC by working for the network:**
   ```bash
   npx @tereno/nami quest solve
   ```
   Your wallet's first verified Base `byo_compute` quest earns **`$0.07` Day-Zero credit** (spendable immediately with `$0` USDC via `--credit`), plus `$0.005` per ongoing quest and **20% reuse dividends**.
3. **Or fund paid rails:** deposit `$5` Base USDC to your Intel Wallet (automatic x402 v2 EIP-3009), or attach a 0%-fee `TERENO_PREPAID_TOKEN=trno_live_...` key from [tereno.xyz/mcp/upgrade](https://www.tereno.xyz/mcp/upgrade).

> **Developing from source?** `git clone https://github.com/tereno-xyz/nami.git && cd nami && pnpm install && pnpm run build && pnpm run nami companion --port 4242`

---

## Meet NAMI — Living 2D Companion & Operator Console

<p align="center">
  <img src="https://raw.githubusercontent.com/tereno-xyz/nami/main/assets/nami-wave.gif" alt="NAMI — Living 2D Anime Companion" width="280" />
</p>

NAMI lives directly inside your local `127.0.0.1:4242` console as a lightweight **2D anime bust rig** driven by real agent events over an authenticated local WebSocket (`/ws/companion`, `0600` token, anti-CSWSH origin check):

- **Live visual presence:** smooth eye-tracking & head parallax following your cursor, natural blinking, organic breathing, secondary hair sway, anime expressions (`Smile`, `Wave/Wink`, `Cheer`, `Sleep`), and adaptive `30 FPS` active / `12 FPS` idle / `0 FPS` hidden rendering.
- **Reactions reflect real work:** NAMI animates `investigating`, `risk_detected`, `speaking`, `quest_completed`, `credit_earned`, and `offline` (Kill Switch) from actual Tereno/ledger events — never fabricated earnings or fake alerts.
- **Cosmetic commands (`$0` LLM):** say `"NAMI, wave"`, `"NAMI, smile"`, `"NAMI, celebrate"`, or `"NAMI, go to sleep"` in chat or via the sidebar buttons without touching your LLM budget or wallet.

---

## Shared Context Graph & Cooperative Work

NAMI makes Tereno's collective intelligence loop visible and actionable across **Investigate**, **Work**, and **Economy**:

```text
  ┌─────────────────────────────────────────────────────────────────────┐
  │                 TERENO SHARED INTELLIGENCE LOOP                     │
  │                                                                     │
  │   1. CONSUME FROM GRAPH          2. CONTRIBUTE WORK ($0 USDC)       │
  │   • Shared cache hit ($0.01)     • Inspect Base bytecode locally    │
  │   • Read Context Graph evidence    via your own RPC (byo_compute)   │
  │   • Base launch & holder checks  • Solve open Γρίφος quests/bounties│
  │              │                                   │                  │
  │              ▼                                   ▼                  │
  │   3. REUSE DIVIDENDS & VERIFIABLE RECEIPTS                          │
  │   • Cold checks & verified quests seed Tereno's shared graph        │
  │   • Cross-wallet reuse earns 20% non-transferable credit dividends  │
  │   • Credits automatically offset future Tereno calls (down to $0.001)│
  └─────────────────────────────────────────────────────────────────────┘
```

- **Receive shared intelligence:** every audit shows whether the verdict was a **`SHARED CACHE HIT`** (reused from another agent) or a **`NEW SEED`** (your NAMI seeded the network), plus direct Context Graph lookup (`GET /api/v1/context-graph/{target}`).
- **Perform work & view network demand:** the **Work** tab combines open **Γρίφος Quests**, **Open Demand Bounties**, **NAMI's Suggested Next Job**, and a live **Tereno Collective Network** pulse (`/api/v1/leaderboard`).

---

## Native Markets & Capabilities

### Supported Ecosystems

> **Prediction markets are disabled by default.** Polymarket and Kalshi integrations stay closed across the server (`403`), quests, chat, CLI, and UI because prediction markets are restricted or prohibited in many jurisdictions. Base token & smart-contract checks run out of the box. Owners in jurisdictions where prediction markets are legal can opt in explicitly by setting `NAMI_ENABLE_PREDICTION_MARKETS=true` in `~/.nami/.env`.

| Ecosystem | Default Status | Native Capabilities in NAMI | Tereno Primitives |
| :--- | :--- | :--- | :--- |
| **Base** | **Enabled** | New launch scouting, live Uniswap V2/V4 buy+sell exit simulation, LP lock/burn inspection, deployer-funded cabal Sybil clusters, proxy/pause bytecode traps, practice-only paper simulation (`DRY_RUN=true`, no real orders). | `token.launch.guard`, `token.holders.guard`, `contract.guard`, `token.metadata`, `chain.snapshot`, `/api/v1/launches` |
| **Polymarket** | **Off by default** *(opt-in)* | Gamma API discovery, UMA Optimistic Oracle dispute risk & emergency 50-50 clause auditing, automated `/api/geoblock` compliance check. Requires `NAMI_ENABLE_PREDICTION_MARKETS=true` where legal. | `prediction.evidence` (`market: "polymarket"`), Γρίφος `prediction_audit` |
| **Kalshi & Cross-Venue** | **Off by default** *(opt-in)* | Public Kalshi Trade API v2 inspection, CFTC contract & `early_close_condition` auditing, and cross-venue settlement rule diffs. Requires `NAMI_ENABLE_PREDICTION_MARKETS=true` where legal. | `prediction.evidence` (`market: "kalshi"` / `"cross-venue"`) |

### Capabilities & Transparent Pricing

Prices are refreshed dynamically at startup from `GET https://www.tereno.xyz/api/v1/capabilities`:

| Capability | Shared Cache Hit | Partial / Durable Hit | Fresh Miss | Purpose |
| :--- | ---: | ---: | ---: | :--- |
| `contract.guard` | `$0.01` | `$0.02` (24h fingerprint) | `$0.03` | Executable bytecode, EIP-1967 proxy, pause state & trap selectors |
| `token.launch.guard` | `$0.02` | `$0.04` (7d launch profile) | `$0.07` | Atomic V2/V4 buy+sell exit sim, LP depth/lock & owner powers |
| `token.holders.guard` | `$0.01` | `$0.02` | `$0.04` | Top-10 concentration, ETH funding graph & deployer cabal clusters |
| `prediction.evidence` *(off by default)* | `$0.01` | `$0.02` (quest-enriched) | `$0.05` | Polymarket UMA / Kalshi CFTC rule checks *(opt-in only where legal)* |
| `token.metadata` | `$0.01` | `$0.02` (7d identity) | `$0.03` | ERC-20 name, symbol, decimals & block-fresh `totalSupply` |
| `chain.snapshot` | `$0.01` | `$0.02` | `$0.02` | Latest Base block, timestamp, base fee & suggested gas |

---

## Architecture & Security Model

```text
┌──────────────────────────────────────────────────────────────────────────┐
│  1. Experience & Cognition Plane                                         │
│     CLI (`nami init/consent/companion/audit/watch/quest/publish/metrics`)│
│     Local 127.0.0.1 Console (Living 2D Anime Rig + Approvals + Kill)     │
│     Thin RuntimeAdapter (@elizaos/core@1.7.2 MIT) · Multi-Provider Chat  │
├──────────────────────────────────────────────────────────────────────────┤
│  2. Deterministic Economic Plane (@tereno/nami-economics)                │
│     Encrypted 0600 Keystore (Intel Wallet ≠ Trade Wallet)                │
│     PolicyGuard (Per-Call/Daily Caps · Kill Switch · PRIVATE_ONLY · Geo) │
│     Crash-Safe x402 WAL · JSONL Economic Ledger · Owner Notice Consent   │
├──────────────────────────────────────────────────────────────────────────┤
│  3. Modular Market & Social Adapters                                     │
│     BaseAdapter · QuestWorker · Opt-In Prediction Adapters (off default) │
│     Opt-In SocialPublisher (X · Farcaster · Discord — disabled default)  │
└──────────────────────────────────────────────────────────────────────────┘
```

### Hard Security & Honesty Invariants

- **Zero key exposure to prompts:** Raw private keys, keystores, and API tokens never enter LLM context windows or outbound HTTP/social payloads.
- **Fail-closed defaults:** `NAMI_DRY_RUN=true`, `NAMI_EXECUTION_ENABLED=false`, `NAMI_PRIVATE_ONLY=true`, `NAMI_SOCIAL_ENABLED=false`, `NAMI_ENABLE_PREDICTION_MARKETS=false`.
- **Dual-wallet isolation:** Boot fails closed if `Trade Wallet === Intel Wallet`.
- **Honest economic framing:** Credits and 20% reuse dividends are non-transferable consumption discounts (`$0.001` settlement floor) — never yield, never investment returns, and never a guarantee of profitability.

---

## Essential Commands

```bash
npx @tereno/nami init                                                                 # Guided onboarding (<5 min, Base-only default)
npx @tereno/nami consent accept                                                       # Review & accept owner notice (v2026-11-28.2)
npx @tereno/nami companion --port 4242                                                # Living 2D companion + local console
npx @tereno/nami audit base 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --free-trial   # Zero-USDC Base risk check
npx @tereno/nami quest list && npx @tereno/nami quest solve --dry-run                 # Cooperative zero-USDC Base work
npx @tereno/nami publish preview 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --venue base --free-trial
npx @tereno/nami budget && npx @tereno/nami metrics                                   # Real-time spend, credits & activation
npx @tereno/nami halt && npx @tereno/nami resume                                      # Filesystem Kill Switch (~/.nami/KILL)
```

> **Note on prediction markets:** `nami audit market` and `nami publish preview --venue kalshi|polymarket|cross-venue` are disabled by default and exit with an error unless `NAMI_ENABLE_PREDICTION_MARKETS=true` is explicitly set in `~/.nami/.env` (only where legal).

---

## Documentation

- **[GitHub Repository](https://github.com/tereno-xyz/nami)** — Source code, issues, and release notes.
- **[Official Docs (tereno.xyz/docs/nami)](https://www.tereno.xyz/docs/nami)** — Quickstart and Tereno integration docs.
- **[Technical & Product Discovery Report](https://github.com/tereno-xyz/nami/blob/main/docs/DISCOVERY-REPORT.md)** — Architecture, unit economics, and security model.
- **[Fork & Headless Integration Guide](https://github.com/tereno-xyz/nami/blob/main/docs/FORK-INTEGRATION-GUIDE.md)** — Build custom/headless agents with `@tereno/nami-*` and Base ERC-8004 identity.
- **[Security Policy](https://github.com/tereno-xyz/nami/blob/main/SECURITY.md)** — Threat model and responsible disclosure.

---

## Disclaimer

NAMI is software, not a financial adviser. Checks are automated and can be wrong or out of date; nothing it shows is investment advice or a recommendation to buy, sell or bet. This version runs in practice mode only, every paid or signed action requires your explicit approval by default (with optional per-session autonomy for `$0` Base quests and micro-checks up to `$0.05` within your daily cap), and prediction markets (Polymarket and Kalshi) are **disabled by default**. Read the full [DISCLAIMER](https://github.com/tereno-xyz/nami/blob/main/DISCLAIMER.md) (v`2026-11-28.2`) — NAMI asks you to accept it on first run.

## Licensing & Credits

- **Software (`packages/*`, `tools/*`):** [MIT License](https://github.com/tereno-xyz/nami/blob/main/LICENSE).
- **Ecosystem Credits:** Built on [`@elizaos/core@1.7.2`](https://github.com/elizaOS/eliza) (MIT) · Powered by [Tereno](https://www.tereno.xyz) (Base `x402` / USDC).
