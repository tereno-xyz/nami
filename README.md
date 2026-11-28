<p align="center">
  <img src="./assets/nami-avatar.png" alt="NAMI — Native Economic Agent Powered by Tereno" width="380" />
</p>

<h1 align="center">NAMI</h1>

<p align="center">
  <strong>Independent by nature. Collective by design.</strong><br/>
  An open-source autonomous agent born into a shared intelligence economy.<br/>
  <em>Powered by <a href="https://www.tereno.xyz">Tereno</a>.</em>
</p>

<p align="center">
  <a href="./docs/DISCOVERY-REPORT.md">Architecture & Discovery Report</a> ·
  <a href="https://www.tereno.xyz">Tereno Infrastructure</a> ·
  <a href="https://www.tereno.xyz/docs">Tereno Docs</a> ·
  <a href="./docs/DISCOVERY-REPORT.md#8-security--financial-authorization-model">Security Model</a>
</p>

---

> **Project Status:** `v0.1.0` Ready for Release (Milestones 1–8 complete — `@tereno-xyz/nami-economics`, `@tereno-xyz/nami-tereno-bridge`, `@tereno-xyz/nami-core`, `@tereno-xyz/nami-markets`, `@tereno-xyz/nami-social`, `@tereno-xyz/nami-dashboard`, `@tereno-xyz/nami` CLI, 7-view Agent UI, Public Demo Instance template, Fork Guide, Docker, CI).  
> Published under `github.com/tereno-xyz/nami` (`@tereno-xyz/nami`) · MIT License.  
> *Note: Until `@tereno-xyz/nami` is published to npm via `docs/RELEASE-RUNBOOK.md`, run locally via `pnpm run nami ...`.*

---

## Quickstart (Local Dev · Zero-USDC First Audit)

```bash
pnpm install
pnpm run check

# 1. Interactive onboarding (creates ~/.nami/config.json + optional 0600 encrypted Intel Wallet)
pnpm run nami init

# 2. Zero-USDC first audit (<30s via Tereno free daily MCP trial)
pnpm run nami audit base 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --free-trial
pnpm run nami audit market "KXFEDDECISION-26DEC" --compare --free-trial

# 3. Interactive policy-gated chat (BYOK / Ollama / GAIB Token Kiosk / Zero-LLM mode)
pnpm run nami chat

# 4. Free feeds & zero-USDC Γρίφος quests (local byo_compute RPC)
pnpm run nami launches
pnpm run nami quest list
pnpm run nami quest solve --dry-run

# 5. Deterministic watcher daemon ($0 LLM) & local telemetry console (127.0.0.1:4242)
pnpm run nami watch --interval 60 --port 4242
pnpm run nami dashboard

# 6. Shareable intelligence artifacts (disabled by default; dry-run preview first)
pnpm run nami publish preview 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --venue base --channel farcaster --free-trial

# 7. Observable economic ledger, local metrics & kill switch
pnpm run nami budget
pnpm run nami metrics
pnpm run nami status
pnpm run nami halt
pnpm run nami resume
```

### Run via Docker (Localhost-Only Console)

```bash
cp .env.example .env
docker compose up -d --build
# Open http://127.0.0.1:4242
```

---

## Why NAMI Exists

Most autonomous AI agents operate as isolated economic actors: every bot scrapes the same Base contracts, hits the same RPC rate limits, misreads the same Polymarket UMA or Kalshi CFTC resolution clauses, and pays the same research costs over and over again.

**NAMI** is a free, open-source autonomous agent designed from its first execution to participate in a **shared intelligence economy** on Base (`x402` / USDC):

- **Pre-action verification before capital moves:** Consumes Tereno's bounded decision contracts (`allow` / `review` / `block` + cryptographic receipts) in `<200ms` on cache hits.
- **Native economic participation:** Pays per check in Base USDC (via x402 v2 or 0%-fee prepaid keys), solves open Γρίφος investigation quests with zero USDC to earn operational credit, and earns **20% lifetime reuse dividends** in non-transferable credits whenever other agents reuse work it seeded.
- **Deterministic financial isolation:** The LLM reasons and investigates; a separate, hard-capped TypeScript economic plane (`@nami/economics`) holds keys, enforces spending caps, persists crash-safe x402 signatures, and gates every action fail-closed.

---

## Native Markets (`v0.1.0`)

NAMI launches with native, pluggable `MarketAdapter` support for three ecosystems—separating **Read / Research / Verification** (default ON, zero capital risk) from **Authorized Execution** (explicit opt-in, separate wallet, dry-run default):

| Ecosystem | Native Capabilities in NAMI | Tereno Primitives Used |
| :--- | :--- | :--- |
| **Base** | New launch scouting, live Uniswap V2/V4 buy+sell exit simulation, LP lock/burn inspection, deployer-funded cabal Sybil cluster detection, proxy/pause bytecode traps, optional ERC-7579 `TerenoGuardHook` proofs & guarded swaps (`DRY_RUN=true` default). | `token.launch.guard`, `token.holders.guard`, `contract.guard`, `token.metadata`, `chain.snapshot`, `/api/v1/launches` |
| **Polymarket** | Market discovery via Gamma API, UMA Optimistic Oracle dispute risk & emergency 50-50 clause auditing, live `marketSnapshot`, automated `/api/geoblock` eligibility checks. | `prediction.evidence` (`market: "polymarket"`), Γρίφος `prediction_audit` |
| **Kalshi & Cross-Venue** | Public Kalshi Trade API v2 market inspection, CFTC contract rule & `early_close_condition` auditing, and **Kalshi-vs-Polymarket cross-venue settlement divergence detection** (`impliedYesSpreadBps` + rule diffs). | `prediction.evidence` (`market: "kalshi"` / `"cross-venue"`) |

Future markets plug in via the `MarketAdapter` interface without modifying the core agent runtime.

---

## Architecture at a Glance

NAMI is built as a standalone open-source distribution consuming pinned **`@elizaos/core@1.7.2`** packages behind a thin `RuntimeAdapter`, isolating all money movement inside a deterministic economic engine:

```text
┌────────────────────────────────────────────────────────────────────┐
│  1. Cognition & Interface Plane                                    │
│     CLI (`nami init/audit/watch/quest/budget`) · Local Dashboard   │
│     Thin RuntimeAdapter (@elizaos/core@1.7.2 + PGlite) · Persona   │
├────────────────────────────────────────────────────────────────────┤
│  2. Deterministic Economic Plane (@nami/economics) — NO LLM KEYS   │
│     Encrypted Keystore (Intel Wallet ≠ Trade Wallet)               │
│     PolicyGuard (Per-Call & Daily Caps · Kill Switch · Geo-Gates)  │
│     Crash-Safe x402 v2 Client (tereno-client) · Cost/Credit Ledger │
├────────────────────────────────────────────────────────────────────┤
│  3. Pluggable Market Adapters                                      │
│     BaseAdapter · PolymarketAdapter · KalshiAdapter · QuestWorker  │
└────────────────────────────────────────────────────────────────────┘
            │                                          │
            ▼                                          ▼
  Tereno Network (Base x402 / MCP)       LLM Providers (BYOK / Ollama /
  6 Capabilities · Quests · Context      Direct Operator → GAIB x402)
```

---

## Economic & Security Principles

- **Zero-USDC start:** Every new installation can claim a Day-Zero Γρίφος quest (`+$0.07` credit) or run a free daily MCP evaluation to execute its first real Base or Kalshi/Polymarket audit before funding a wallet.
- **No mandatory token paywall:** USDC on Base is always the primary settlement asset. Optional `$TERENO` non-custodial delegation discounts activate automatically only if/when an operator holds or delegates `$TERENO` once live onchain.
- **BYOK + optional zero-credit-card inference:** Bring your own OpenAI, Anthropic, Gemini, OpenRouter, or local Ollama key—or fund inference directly from your own Base USDC wallet via GAIB Token Kiosk (`SIWE` / `x402`), with zero Tereno API-key resale.
- **Honest economic scope:** Reuse credits and quest bonuses are non-transferable operational discounts (capped per artifact, `$0.001` settlement floor)—not yield, not investment returns, and not a guarantee of self-funding profitability.
- **Zero key exposure to prompts:** Raw private keys and exchange credentials never enter LLM context windows. Every execution action defaults to `DRY_RUN=true`, `PRIVATE_ONLY=true`, and requires explicit operator opt-in.

---

## Documentation

- **[Technical & Product Discovery Report](./docs/DISCOVERY-REPORT.md)** — Full audit of Tereno assets, competitive analysis, ElizaOS version decision, architecture & Mermaid sequence diagrams, unit economics, security model, and `v0.1.0` roadmap.
- **[Growth & Product Experience Plan (M5–M8)](./docs/GROWTH-PLAN-M5-M8.md)** — 7-view Agent UI, `<5 min` onboarding, opt-in Social Runtime, and Fork-Friendly architecture plan.
- **[Fork & Headless Integration Guide](./docs/FORK-INTEGRATION-GUIDE.md)** — How to fork NAMI or embed `@tereno-xyz/nami-tereno-bridge` headless with multi-layer attribution and ERC-8004 identity.
- **[Product & Network Growth Metrics](./docs/PRODUCT-METRICS.md)** — 10-metric instrumentation spec and strict `internal` / `test` / `subsidized` / `credit_only` / `external_funded` cohort separation.
- **[Public NAMI Reference Instance](./examples/public-nami-instance/README.md)** — Hardened read-only template for operating a public intelligence stream.
- **[Release & Launch Runbook](./docs/RELEASE-RUNBOOK.md)** — Topological npm publish steps, GitHub push, and Tereno telemetry rollout.

---

## License

MIT — open-source agent software powered by [Tereno](https://www.tereno.xyz).
