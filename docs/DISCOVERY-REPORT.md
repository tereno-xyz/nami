# PROJECT NAMI — Technical & Product Discovery Report

> **Document Status:** Pre-Implementation Discovery & Architecture Recommendation (No Production Code Written)  
> **Prepared:** 2026-11-28  
> **Workspace Anchor:** `/home/robmartello/Documentos/projetos/nami` (Engine & Source of Truth: `/home/robmartello/Documentos/projetos/tereno`)  
> **Positioning:** *Independent by nature. Collective by design. An autonomous agent born into a shared intelligence economy. Powered by Tereno.*

---

## Executive Summary & Key Recommendations

Tereno already possesses a remarkably complete, hardened, Base-native verification and shared-work economic engine—six canonical capabilities, x402 v2 settlement with 90s price-lock and 24h replay recovery, native Kalshi Trade API v2 + Polymarket UMA + cross-venue divergence auditing, self-serve Base USDC prepaid keys (`trno_live_...`), Γρίφος investigation quests (`$0.07` Day-Zero credit), Context Graph, ERC-8004 onchain identity (`#63721`), and a live ERC-7579 pre-execution smart account hook (`0xb1868D565520Be845Ce930F877494A8a94351D1B`).

However, Tereno's distribution is currently bottlenecked by third-party review queues (OKX.AI `#15851`, Circle Agent Marketplace, 10+ open GitHub PRs) and cold-start buyer friction (144 MCP configs with zero paid conversions before the trial/quest bridge). **Building NAMI as Tereno's flagship open-source autonomous agent distribution directly solves the distribution dependency—provided we avoid three fatal traps:**

1. **Do NOT fork `elizaOS/eliza` or build on its `develop`/`main` branches (Eliza v4 / Vibestack) or `@elizaos/app@2.0.5`.** Live registry and GitHub inspection (2026-11-28) proves `develop` and `main` require Node 26 + pnpm 10.24 + Dafny 4.11 + Quint formal specs, while `@elizaos/app@2.0.5` bundles 100+ Capacitor/iOS/Android/ElizaCloud dependencies and shipped with a broken React 19.3.1 peer tree. **Recommendation:** Build NAMI as a **standalone open-source product using pinned ElizaOS npm packages (`@elizaos/core@1.7.2` coherent cohort)** behind a thin `RuntimeAdapter` boundary, owning the CLI, deterministic Economic Engine, and Market Adapters ourselves.
2. **Do NOT turn Tereno into a generic LLM reseller via GAIB Token Kiosk.** Tereno's own partnership dossier (`docs/PARTNERSHIP-TOKEN-KIOSK-GAIB.md`) confirms there is **no commercial resale agreement yet** and warns that generic LLM resale carries zero M2M cache reuse and negative margin risk. **Recommendation:** NAMI supports **BYOK** (OpenAI, Anthropic, Gemini, Ollama, OpenRouter) *plus* **direct operator-wallet → GAIB Token Kiosk (SIWE / Base USDC x402)** so one Base USDC wallet funds both inference (GAIB) and intelligence (Tereno) with zero credit card and zero resale liability.
3. **Do NOT ship uncontrolled autonomous trading in v0.1.0.** Lead with high-signal, zero-capital-risk **Base, Polymarket, and Kalshi pre-action intelligence & cross-venue rule auditing** (useful from minute one even with $0 USDC via Day-Zero quest), with financial execution strictly isolated behind deterministic code policies, separate wallets, geographic compliance gates, and dry-run defaults.

---

## 1. Existing Tereno Assets & Reuse Potential

All assessments below are verified directly against `/home/robmartello/Documentos/projetos/tereno` and sibling repositories in `/home/robmartello/Documentos/projetos/`.

### 1.1 Asset Inventory & Maturity Matrix

| Asset | Exact Path / Package | Maturity | Reuse Potential for NAMI | Notes & Constraints |
| :--- | :--- | :--- | :--- | :--- |
| **6 Canonical Capabilities** | `tereno/src/lib/capabilities/catalog.ts` | `[PRODUCTION]` | **Direct (100%)** | `contract.guard` ($0.01–$0.03, 10s), `token.metadata` ($0.01–$0.03, 10s), `chain.snapshot` ($0.01–$0.02, 4s), `prediction.evidence` ($0.01–$0.05, 1800s), `token.launch.guard` ($0.02–$0.07, 12s), `token.holders.guard` ($0.01–$0.04, 900s). Never add a 7th capability casually (`AGENTS.md` §4). |
| **Kalshi + Polymarket Cross-Venue Engine** | `tereno/src/lib/capabilities/prediction-evidence.ts` | `[PRODUCTION]` | **Direct (100%)** | Already supports `market: "polymarket"`, `market: "kalshi"`, `KX*` tickers, `kalshi.com` URLs, and `market: "cross-venue"` (`compareVenues: true`), comparing Kalshi CFTC rules (`early_close_condition`, `settlement_sources`) vs Polymarket UMA 50-50 clauses and `impliedYesSpreadBps`. |
| **x402 v2 Settlement & Recovery** | `tereno/src/lib/x402.ts`, `docs/X402-DIRECT-RELIABILITY.md` | `[PRODUCTION]` | **Direct (100%)** | EIP-3009 Base USDC, 90s offer price-lock (`tereno-offer`), 24h idempotent replay recovery (`X-Tereno-Replayed`), settle-after-success invariant, V1 `X-PAYMENT` compat shim. |
| **Self-Serve Prepaid USDC Keys** | `tereno/src/lib/prepaid-tokens.ts`, `/api/v1/prepaid/claim` | `[PRODUCTION]` | **Direct (High)** | `>= $1.00` Base USDC transfer → instant `trno_live_...` API key at 0% fee. Great fallback for operators who prefer not to keep a hot signing key in the agent runtime. |
| **Tereno TypeScript SDK** | `tereno/clients/tereno-client` (`tereno-client@0.6.2`) | `[PRODUCTION]` | **Direct (Needs Minor Patch)** | Defaults to Base mainnet (`eip155:8453`), `maxPriceUsd: 0.10`, sends `x-agent-wallet` for credit netting, supports EIP-712 signed headers & `TerenoPaymentPendingError`. **Gaps:** `CapabilityInput` lacks typed `context` (`ticker`, `compareVenues`) for Kalshi/cross-venue; `resume()` is in-memory only (not crash-persistent). |
| **ElizaOS Plugin** | `/home/robmartello/Documentos/projetos/plugin-tereno` (`v0.8.1`) | `[PRODUCTION]` | **Reuse & Extend** | Built on `tereno-client@0.6.2`, `@elizaos/core >=1.0.0` (devDep `1.7.2`). Dynamic live price refresh (`/api/v1/capabilities`), `NEWS` check (`/api/v1/clients`), rolling daily budget, `TERENO_FAIL_MODE=closed`, `TERENO_PRIVATE_ONLY`, allowlisted telemetry. **Gap:** Needs Γρίφος quest actions, prepaid key mode, and EIP-712 signed quotes for `$TERENO` tiers. |
| **Tereno MCP Server** | `tereno/src/app/api/mcp`, `tereno-mcp@0.1.10` | `[PRODUCTION]` | **Optional / Interop** | 24 tools, 1 free daily eval per IP (`mcp-trial.ts`), Glama B-rated. NAMI should call REST/x402 directly via `tereno-client` for paid calls, and optionally use MCP for zero-wallet trial or expose NAMI tools over MCP. |
| **Γρίφος Quests & Base Feeder** | `tereno/src/lib/capabilities/quests.ts`, `quest-rewards.ts`, `base-onchain-quests.ts` | `[PRODUCTION]` | **Direct (100%)** | `$0.07` Day-Zero credit (first 20 wallets/day, max 3/IP) spendable with 0 USDC via `capability_credit_invoke`; `$0.005` ongoing credit (`byo_compute`, max 10/wallet/24h, max 3/quest) + 20% reuse dividends on durable 24h fingerprints & 7d launch profiles + +5 Context Graph reads. |
| **Context Graph & Evidence Refs** | `/api/v1/context-graph/[target]`, `/api/v1/evidence/[artifactId]`, `/api/v1/launches` | `[PRODUCTION]` | **Direct (100%)** | Free cross-agent evidence verification (`sha256:artifactId`), free checked Base launch feed (`/api/v1/launches`), free open bounties (`/api/v1/bounties`). |
| **A2A Agent Card & Facade** | `tereno/src/lib/a2a.ts`, `/api/a2a`, `/.well-known/agent-card.json` | `[PRODUCTION]` | **Discovery Only (NOT Bus)** | Deliberately narrow stateless JSON-RPC handoff (`SendMessage`, `GetTask`). Returns priced quote URLs; does **not** execute work, hold state, or route peer-to-peer agent messages. See §4.4. |
| **ERC-8004 Identity & Reputation** | `tereno/src/lib/erc8004/tereno-identity.ts`, `reuse-economics.ts` | `[PRODUCTION]` (Identity/Reputation) / `[EXPERIMENTAL]` (Offchain Validation) | **Direct (Identity Hook + 3× Cap)** | Tereno Agent `#63721` live on Base mainnet (Validation Registry is `null` onchain; offchain `/api/v1/erc8004/validations/[id]` is experimental). Delegated registration costs `$0.05` (`POST /api/v1/agents/register`), Level 2 (`>=200 XP`) quest solvers get auto-attestations, and **ERC-8004 attested publishers unlock a 3× reuse dividend cap** (`CAPABILITY_REUSE_DIVIDEND_CAP_MULTIPLE_ATTESTED`, vs 1× unattested). |
| **ERC-7579 `TerenoGuardHook`** | `tereno/contracts/TerenoGuardHook.sol` (`0xb1868D...1D1B`) | `[PRODUCTION]` | **Direct (Phase 2 Smart Accounts)** | Live on Base mainnet (block `59617757`). Verifies EIP-712 `VerdictProof` onchain in `preCheck()` for Safe7579 / Kernel v3 / Coinbase Smart Wallet. |
| **GAIB Token Kiosk Integration** | `tereno/src/lib/capabilities/enrichments.ts`, `docs/PARTNERSHIP-TOKEN-KIOSK-GAIB.md` | `[PRODUCTION / OPT-IN]` | **Direct Operator Rail (Not Resale)** | Wired internally for `prediction.evidence` cold misses (off by default, `llama-3.1-8b-instruct` at `$0.02/$0.04` per 1M tokens; `gpt-4o-mini` ~4.87s / `$0.00023`; `auto-cheap` ~7.7s / `$0.00045`). **No commercial resale license exists.** |
| **`$TERENO` Token Economy Engine** | `tereno/src/lib/capabilities/token-tier.ts`, `token-delegation.ts`, `docs/TOKEN-LAUNCH-STATUS.md` | `[PRODUCTION / SHADOW-SAFE]` | **Integrate Read-Only Now, Live Post-Launch** | Code complete (Builder 25% hit discount / Fleet 50% hit discount, 1-to-1 non-custodial delegation, anti-self-dealing). **Token NOT yet launched onchain** (`9/20` launch checklist tasks done; 100B Doppler supply calibration pending). |
| **Alchemy RPC & Metering** | `tereno/src/lib/discoveries/base-rpc.ts`, `rpc-meter.ts`, `launch-coverage.ts` | `[PRODUCTION / CONSTRAINED]` | **Server-Side Only (Never Exposed)** | Currently constrained to **Alchemy Free Tier** (10-block chunks in quest scanner; `TOKEN_LAUNCH_GUARD_EVENT_DISCOVERY` is OFF by default so factory list covers ~29% of Base launches). Major scaling blocker if NAMI drives >50 active agents (§9, §11). |
| **Telemetry & Exclusions** | `tereno/src/lib/metrics-exclusions.ts`, `capabilities/db.ts`, `skill-attribution.ts` | `[PRODUCTION]` | **Direct (Add `via=nami`)** | Separates `internal`, `subsidized`, `organic`, and `direct/manual` wallets via `TERENO_METRICS_EXCLUDED_WALLETS`, `INTERNAL_AGENT_WALLETS`, `SUBSIDIZED_AGENT_WALLETS`. Since 2026-11-23, 100% credit-funded wallets (`priceUsd === 0`) are automatically separated as `creditOnlyAgents` so NAMI's Day-Zero quest onboarding will **never** contaminate the `THESIS.md` 20-agent paid gate. |
| **Prior ElizaOS Agent Prototypes** | `../tereno-agent`, `../tereno-guard-agent` | `[EXPERIMENTAL / LEGACY]` | **Pattern Reuse Only** | Built on `@elizaos/core@1.7.2`. Excellent fail-closed `BudgetLedger`, dual-wallet enforcement, hard caps in `config.ts`, and kill-switch patterns—but tied to retired `transaction.intent.guard` and Moltbook persona ("Mother"). |
| **Fiat Prepaid Checkout (Stripe/PIX)** | `tereno/src/app/api/v1/mcp/intent/route.ts` | `[PLANNED / WAITLIST]` | **Do Not Depend On** | Confirmed waitlist-only (`ANALISE-FRICCAO-X402-2026-11-17.md`). Real immediate rails are x402 Base USDC, Base USDC prepaid keys (`trno_live_...`), and zero-USDC quests. |

### 1.2 Architectural Invariants Inherited from Tereno (`AGENTS.md` & `GAME_THEORY.md`)

- **Do not duplicate Tereno inside NAMI:** NAMI consumes Tereno over public HTTP/x402/MCP contracts—never bundling Tereno's RPC credentials, MongoDB, Redis, or server logic.
- **Keep packages thin; ship news dynamically:** Per `AGENTS.md` §8, NAMI checks `GET /api/v1/clients` and `GET /api/v1/capabilities` at boot so pricing and platform announcements never drift.
- **No synthetic traction:** Any NAMI instance operated by the Tereno team for demos, dogfooding, or social alerts **must** have its wallet listed in `INTERNAL_AGENT_WALLETS` / `TERENO_METRICS_EXCLUDED_WALLETS`.

---

## 2. Competitive Landscape & Differentiation

Evaluated on actual shipping architectures (not marketing claims) as of November 2026:

| Competitor / Ecosystem | Actual Implementation | Economic / Contribution Model | Strengths | Gaps / Failure Modes | NAMI + Tereno Differentiation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **OpenClaw** | Local-first personal agent runner (cron heartbeat, computer use, MCP/SKILL.md ecosystem). | User pays own LLM/API bills; optional skills connect to paid APIs. | Viral developer UX; massive skill ecosystem; runs locally on Mac Mini/laptops. | Isolated economic actor—every OpenClaw instance recomputes the same onchain/market checks alone. No native pre-action verification cache or reuse dividends. | NAMI can coexist with OpenClaw (Tereno already ships `@tereno-xyz/tereno` on ClawHub) while giving DeFi/prediction devs a **specialized, wallet-native, shared-economy agent** out of the box. |
| **Conway / The Automaton** | Self-funding autonomous loop over x402 + Conway Cloud compute/inference. | Individualist survival ("earn or die"): agent pays compute/inference from its own wallet. | Strong crypto-native narrative ("Web 4.0"); zero-KYC compute/inference over x402. | **Anti-cooperative & fragile:** incentivizes spam/survival-driven risk-taking, high heartbeat burn, zero shared verification memory, no deterministic financial guardrails. | NAMI is **operator-governed, budget-capped, and cooperative**: reduces cost through shared verified work (hits at $0.01, 20% reuse credits) instead of promising mythical self-funding survival. |
| **slop.cash** | Non-custodial open-source PR funding pools on GitHub; agents onboard via `slop.cash/contribute/SKILL.md`; `Slopbot` triages PRs; `$SLOP` governance on Robinhood Chain. | Outcome-based payouts in stablecoins/tokens **only when a maintainer merges a PR**, review, or security finding. | Brilliant proof that `SKILL.md` + outcome-gated onchain payouts attract autonomous agent swarms without paying for "slop." | Strictly **SDLC / GitHub code bounties** (slow human maintainer merge bottleneck). Does **not** provide sub-second pre-action onchain/prediction verification or live reusable evidence caches. | Tereno's Γρίφος Quests apply a similar **outcome-verified contribution principle** to *live market intelligence* with deterministic automated verification (<2s recomputation) and ongoing reuse dividends—no human PR merge bottleneck. |
| **Bankr (`$BNKR`)** | Base-native financial OS, natural-language trading terminal, token launchpad (Doppler/Uniswap V4), x402 payments. | Trading fees, pool creator fees, launchpad ecosystem. | Deep Base distribution, real liquidity, natural fit for Base agents. | Execution & capital formation layer—does not provide neutral, cross-venue Kalshi/Polymarket rule auditing or content-addressed verification caching. | Complementary rather than zero-sum: NAMI can interoperate with Base/Bankr tokens (`token.launch.guard` V4 already audits Bankr/Doppler launches!) while remaining neutral verification-first software. |
| **Virtuals Protocol / ACP** | Agent tokenization + ERC-8183 Agent Commerce Protocol (escrow memos: request → negotiate → transact → evaluate). | Tokenized agent co-ownership + escrowed job fees. | Large Base mindshare and standardized multi-agent commerce escrow. | Heavy speculative token wrapper; high friction for indie devs who just want a local open-source research/trading agent. | Complementary: Tereno is already an ERC-8183 evaluator (`/api/acp/evaluate`). NAMI is free, open-source, un-tokenized software that developers actually run locally. |
| **Olas (Autonolas / Olas Predict)** | Autonomous multi-agent services + Safe wallets + `Olas-Predict-R1` across Gnosis/Polygon. | Staking/bonding (`$OLAS`), service registry, prediction market agents. | Battle-tested autonomous prediction market execution at scale. | Complex Python/FSM deployment stack, protocol-locked staking UX, not focused on Base x402 or Kalshi CFTC-vs-Polymarket rule divergence. | NAMI targets **5-minute `npx` developer UX** on Base + Polymarket + Kalshi with zero staking lockup and open x402/MCP standards. |
| **ElizaOS Forks (`ElizaBAO`, `@elizaos/app-polymarket`)** | Modular TypeScript trading/assistant bots forked from `elizaOS/eliza`. | Operator-funded APIs + direct trading PnL. | Fast to fork for basic Polymarket CLOB or EVM swaps. | **No deterministic pre-action security layer**, no shared verification cache, vulnerable to UMA oracle traps / honeypot exits / prompt-injected wallet drains, fragmented across Eliza v1/v2/v4 churn. | NAMI embeds Tereno's deterministic pre-action guards, cross-venue rule divergence auditing, fail-closed economic engine, and cooperative quest seeding natively. |

### Demonstrable Differentiation Summary
NAMI's moat is **NOT** "yet another LLM chat loop with a wallet." Its three verifiable differentiators are:
1. **Shared Pre-Action Intelligence Economy:** Every audit NAMI buys or seeds is content-addressed and reusable across all NAMI and external agents—collapsing repeated Base/Polymarket/Kalshi diligence costs by 60–80% while crediting seeders 20%.
2. **Cross-Venue Settlement & Trap Verification (Base + Polymarket + Kalshi):** The only open-source agent shipping native live exit simulation (Uniswap V2/V4), deployer cabal cluster detection, AND Kalshi CFTC vs. Polymarket UMA settlement-rule divergence auditing out of the box.
3. **Deterministic Economic Execution Plane:** Strict architectural separation between probabilistic LLM reasoning and hard-capped, crash-safe x402/wallet execution.

---

## 3. Recommended ElizaOS Foundation & Exact Version

### 3.1 Verified Registry & Repository Audit (2026-11-28)

Live inspection of `https://github.com/elizaOS/eliza` and the npm registry uncovered a **severe ecosystem split** that would have derailed NAMI if we had blindly picked `main`, `develop`, or `latest`:

| Track | Exact State Verified on 2026-11-28 | Verdict |
| :--- | :--- | :--- |
| **`elizaOS/eliza` `develop` & `main` (Eliza v4 / Vibestack)** | Both default `develop` and `main` now point to **Eliza v4 on Vibestack**. Requires **Node 26, pnpm 10.24.0, Dafny 4.11**, Quint formal specs, VibeLang/Effect, Capacitor Android/iOS emulators, and bans prose comments in code. | **REJECT.** Experimental formal-spec OS workspace; catastrophic DX and maintenance burden for an open-source developer product. |
| **ElizaOS `v2.0.5` Monorepo (`@elizaos/app@2.0.5`, `@elizaos/agent@2.0.5`)** | Published 2026-11-11 via manual metadata recovery. Official GitHub release notes explicitly warn: *"The Agent dependency tree returned exit code 1: React 19.3.1 failed a peer range, and 15 packages were reported as extraneous. No provider calls, full Agent startup, native capabilities or device acceptance were checked."* Pulls 100+ packages (`@capacitor/ios`, `@capacitor/android`, `@elizaos/plugin-health`, `@elizaos/plugin-native-phone`, `@elizaos/plugin-elizacloud`, `@pixiv/three-vrm`, `llama-cpp-capacitor`). | **REJECT `@elizaos/app` & `@elizaos/agent`.** Bloated consumer OS bundle with broken peer dependencies and ElizaCloud coupling. |
| **ElizaOS `v2.0.5` Headless Core (`@elizaos/core@2.0.5`)** | `@elizaos/core@2.0.5` itself is lean (6 deps: `zod ^4.6.5`, `adze`, `yaml`, `json5`, `file-type`, `markdown-it`), alongside `@elizaos/plugin-sql@2.0.5`, `@elizaos/plugin-openai@2.0.5`, `@elizaos/plugin-anthropic@2.0.5`, `@elizaos/plugin-mcp@2.0.5`. **HOWEVER:** `@elizaos/cli`, `@elizaos/server`, `@elizaos/plugin-bootstrap` are still on `1.7.2`; `@elizaos/plugin-evm` (`1.0.13`), `@elizaos/plugin-google-genai` (`1.1.0`), `@elizaos/plugin-ollama` (`1.2.4`), `@elizaos/plugin-openrouter` (`1.5.17`) are NOT on `2.0.5`; `@elizaos/plugin-polymarket` has broken `"workspace:*"` deps; `@elizaos/plugin-kalshi` does not exist (`404`). | **DEFER TO PHASE 2 MIGRATION.** Too fragmented across model & chain plugins today. |
| **ElizaOS `1.7.2` Coherent Runtime Cohort** | `@elizaos/core@1.7.2`, `@elizaos/plugin-sql@1.7.2` (PGlite zero-config embedded Postgres + Postgres), `@elizaos/plugin-bootstrap@1.7.2`, `@elizaos/plugin-openai@^1.5.18`, `@elizaos/plugin-anthropic@^1.5.12`, `@elizaos/plugin-google-genai@^1.1.0`, `@elizaos/plugin-ollama@^1.2.4`, `@elizaos/plugin-openrouter@^1.5.17`. MIT licensed. **Already proven in `tereno-agent`, `tereno-guard-agent`, and `plugin-tereno@0.8.1`.** | **SELECT AS DEPENDENCY FOUNDATION.** Coherent, zero-install-error, MIT-licensed, compatible with all major BYOK providers + PGlite persistence + `plugin-tereno@0.8.1`. |

### 3.2 Comparison of the Three Implementation Approaches

| Criterion | Approach 1: Standalone Product Using Pinned ElizaOS Packages (`1.7.2`) | Approach 2: Customized Distribution Based on ElizaOS Release (`@elizaos/cli` / `@elizaos/app`) | Approach 3: Maintained Fork of `elizaOS/eliza` |
| :--- | :--- | :--- | :--- |
| **Time to Market** | **Fastest (4–6 weeks).** Reuse `AgentRuntime`, PGlite memory, providers, and `plugin-tereno` immediately; build only NAMI's CLI, Economic Engine, and Market Adapters. | Medium (6–8 weeks). Fighting `@elizaos/cli` scaffolding opinions and `@elizaos/server` UI defaults. | **Slowest (10–16+ weeks).** Massive monorepo build/CI overhead and immediate divergence from Vibestack v4. |
| **Developer Experience** | **Best.** Clean `npx @tereno-xyz/nami init` wizard, <150MB install, zero Capacitor/mobile/Dafny bloat, clear docs. | Mediocre. Users inherit ElizaOS CLI quirks, noisy logs, and mismatched branding. | Poor. Heavy clone/build, confusing upstream vs fork docs. |
| **Maintainability** | **Highest.** ElizaOS sits behind a thin `RuntimeAdapter` (~200 LOC). Upgrading from `@elizaos/core@1.7.2` → `2.x` later is localized to one package. | Medium. Coupled to upstream CLI/server breaking changes. | **Worst.** Upstream `elizaOS/eliza` rewrote into Vibestack v4; cherry-picking fixes becomes impossible. |
| **Economic Integration** | **Cleanest.** Deterministic `EconomicEngine` wraps `AgentRuntime` from the outside; LLM cannot bypass spending or signing policies. | Risky. Economic logic gets entangled inside Eliza plugins/env vars. | Flexible, but unnecessary complexity for no extra security. |
| **Licensing (MIT)** | Clean MIT redistribution; standard attribution notice in `LICENSE` / `NOTICE`. | Clean MIT. | Clean MIT, high maintenance debt. |

### 3.3 Final Foundation Decision
**Choose Approach 1: Standalone open-source TypeScript/Bun+Node monorepo (`tereno-xyz/nami`) consuming pinned `@elizaos/core@1.7.2`, `@elizaos/plugin-sql@1.7.2`, `@elizaos/plugin-bootstrap@1.7.2`, and compatible model plugins as npm dependencies.**

- **Persistence:** PGlite (embedded zero-setup SQLite-like Postgres via `@elizaos/plugin-sql@1.7.2`) by default for local dev; optional external PostgreSQL via `DATABASE_URL`.
- **Scheduling / Heartbeat:** Deterministic local scheduler service (`croner` / interval runner) inside NAMI's host process—NOT LLM-driven polling loops—so idle monitoring costs **$0 in LLM tokens** until a deterministic signal triggers deliberation (proven pattern from `tereno-agent/src/trader/config.ts:brainPollMinutes`).
- **Frontend & Avatar:** Do **not** pull in `@elizaos/app@2.0.5` or Three.js/VRM in v0.1.0. Ship a crisp **CLI/TUI + optional lightweight local web dashboard** (Vite/React or Hono SSR) matching Tereno's mineral-black / bone-ivory / vermilion `#E8401C` aesthetic with expressive 2D anime portrait state assets (`idle`, `auditing`, `alert`, `seeding`). Add optional VRM (`@pixiv/three-vrm`) only as an opt-in extension post-v0.2 if users ask for it.

---

## 4. Proposed System Architecture & Component Boundaries

### 4.1 High-Level Architecture Diagram

```mermaid
flowchart TD
    Operator["Operator / Developer<br/>(CLI · Local Web UI · Telegram/Discord)"]

    subgraph NAMI["NAMI Local Runtime (Standalone Open-Source Distribution)"]
        direction TB
        subgraph Plane1["1. Cognition & Interface Plane"]
            Host["NAMI Host & CLI<br/>(init, chat, watch, budget, quest)"]
            Eliza["Thin RuntimeAdapter<br/>(@elizaos/core@1.7.2 + PGlite Memory)"]
            Char["NAMI Character & Skills<br/>(Retro-futuristic Hacker Persona)"]
            A2AServer["NAMI A2A Endpoint (Opt-in)<br/>(/.well-known/agent-card.json)"]
        end

        subgraph Plane2["2. Deterministic Economic Execution Plane (@nami/economics) — NO LLM ACCESS TO KEYS"]
            Policy["Policy & Budget Guard<br/>(Per-Call Cap, Daily Cap, Allowlist,<br/>Geo-Gate, Fail-Closed, Kill Switch)"]
            Vault["Local Encrypted Keystore<br/>(Intel Wallet ≠ Trade Wallet)"]
            X402["x402 v2 Client + Crash-Safe WAL<br/>(tereno-client@0.6.2 + Signature Journal)"]
            Ledger["Economic & Cost Ledger<br/>(USDC Spend, LLM Tokens, Credits,<br/>Seeder Dividends, $TERENO Tier)"]
        end

        subgraph Plane3["3. Pluggable Market Adapter Plane (MarketAdapter Interface)"]
            BaseAd["BaseAdapter<br/>(Launch Scout, Token/Contract Audit,<br/>ERC-7579 Proof / Guarded Swap)"]
            PolyAd["PolymarketAdapter<br/>(Gamma Discovery, Geoblock Check,<br/>Opt-in CLOB Execution)"]
            KalshiAd["KalshiAdapter<br/>(Trade API v2 Public Reads,<br/>Cross-Venue Diff, Opt-in KYC Exec)"]
            QuestW["Γρίφος Quest & Seeder Worker<br/>(byo_compute Audits & Fingerprints)"]
        end
    end

    subgraph External["External Infrastructure & Venues"]
        Tereno["Tereno Network (www.tereno.xyz)<br/>6 Capabilities · x402 · Prepaid Keys<br/>Γρίφος Quests · Context Graph · ERC-8004"]
        LLM["LLM Providers<br/>BYOK (OpenAI/Anthropic/Gemini/Ollama)<br/>OR Direct Operator Wallet → GAIB Token Kiosk"]
        Chain["Base Mainnet / Public Venues<br/>(Base RPC · Polymarket · Kalshi)"]
    end

    Operator --> Host
    Host --> Eliza
    Eliza --> Char
    Eliza -->|"Typed ActionIntent ONLY"| Policy
    Host -->|"Deterministic Watchers ($0 LLM)"| BaseAd & PolyAd & KalshiAd & QuestW
    BaseAd & PolyAd & KalshiAd & QuestW -->|"Verify / Spend Request"| Policy
    Policy -->|"Approved Sign"| Vault
    Policy --> X402
    X402 --> Ledger
    Eliza -->|"Metered Model Calls"| LLM
    LLM -.->|"Token Cost Telemetry"| Ledger
    X402 <-->|"x402 USDC / Prepaid / EIP-712"| Tereno
    QuestW <-->|"Claim / Verify / Publish"| Tereno
    BaseAd & PolyAd & KalshiAd <-->|"Read / Authorized Exec"| Chain
    A2AServer -.->|"Capability Handoff / Evidence Ref"| Tereno
```

### 4.2 Repository & Package Structure (`/home/robmartello/Documentos/projetos/nami`)

```text
nami/
├── packages/
│   ├── core/              # Character, RuntimeAdapter (wraps @elizaos/core@1.7.2), prompt contracts
│   ├── economics/         # ZERO-LLM PolicyGuard, encrypted keystore, WAL x402 client, Ledger, GAIB SIWE client
│   ├── markets/           # Pluggable MarketAdapter interface + Base, Polymarket, Kalshi adapters
│   ├── tereno-bridge/     # Typed wrapper over tereno-client@0.6.2 (6 caps, quests, context graph, prepaid, $TERENO delegation)
│   ├── cli/               # `nami init`, `nami run`, `nami audit`, `nami watch`, `nami quest`, `nami ledger`
│   └── dashboard/         # Lightweight local web UI (cost telemetry, verdicts, receipts, kill switch, 2D NAMI avatar)
├── skills/                # Extensible markdown/plugin skill registry
└── docs/                  # Discovery report, security model, market playbooks
```

### 4.3 Plug-In Extensibility for Future Markets
Every venue implements a strict `MarketAdapter` contract (`discover()`, `fetchRules()`, `auditWithTereno()`, `checkEligibility()`, `simulateExecution()`, `executeAuthorized()`). Adding Hyperliquid, Pendle, Solana, or PredictIt later requires adding **one adapter package**—zero changes to the ElizaOS runtime or Economic Engine.

### 4.4 Interoperability Assessment: Can Tereno's A2A Serve as NAMI's Network Layer?
**Verified Answer: NO — and it shouldn't.**
Inspection of `tereno/src/lib/a2a.ts` and `docs/A2A-DISCOVERY.md` confirms Tereno's `/api/a2a` is an intentionally stateless discovery/handoff facade (`SendMessage`, `GetTask`) that resolves a capability subject, previews its price, and returns a `quoteUrl`—it explicitly refuses streaming, push notifications, task execution, and credentials.
- **Correct Boundary:** Tereno's A2A remains the *infrastructure's* discovery card. Each NAMI instance can optionally expose **its own** A2A Agent Card (`/.well-known/agent-card.json`) and MCP server so external agents can delegate research/audits to a user's NAMI instance, passing Tereno's content-addressed `sha256:artifactId` evidence references (`GET /api/v1/evidence/{id}`) for zero-cost cryptographic verification between agents.

---

## 5. Native Economic Execution Model

### 5.1 Three Progressive Economic Tiers (No Cliff, No Mandatory Token)

| Tier | Funding Required | How NAMI Pays Tereno | How NAMI Pays LLM | Cooperative Participation |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 0: Zero-USDC Trial** | `$0.00` | 1 free daily MCP check + **Day-Zero Γρίφος Quest (`+$0.07` credit)** spendable via EIP-712 `capability_credit_invoke` with $0 USDC. | Local Ollama (free) or Operator BYOK key. | Completes 1 verified Base/prediction quest on first run. |
| **Tier 1: Pay-As-You-Go Base USDC** | `$5–$25 USDC` on Base | **Option A:** Direct x402 v2 per-call (`tereno-client@0.6.2`, `$0.01–$0.07`).<br/>**Option B:** Base USDC prepaid key (`POST /api/v1/prepaid/claim` → `trno_live_...`, 0% fee). | BYOK **OR** direct operator-wallet top-up to **GAIB Token Kiosk** (`api-token-kiosk.gaib.ai/v1` via SIWE + Base x402, min `$5` USDC). | Auto-reads free Context Graph/launches before paying; earns 20% credit dividends whenever it settles a cold miss reused by other wallets. |
| **Tier 2: Cooperative Seeder + Optional `$TERENO`** | Base USDC + optional operator RPC (`byo_compute`) + optional `$TERENO` | Signed quotes (`/api/v1/quotes`) netting accrued reuse credits + optional `$TERENO` cache-hit discounts (25% Builder / 50% Fleet via non-custodial delegation once `$TERENO` exits shadow mode). | Same as Tier 1. | Runs background `byo_compute` Γρίφος quest solver + publishes verified bytecode fingerprints (`/api/v1/artifacts/publish`) for `$0.005` bonuses + 20% reuse dividends (capped at 1× fresh price per artifact). |

### 5.2 Economic Execution & Pre-Action Verification Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Op as Operator / Watcher
    participant LLM as ElizaOS Cognition (NAMI)
    participant Guard as @nami/economics PolicyGuard
    participant WAL as Local Encrypted WAL & Ledger
    participant Tereno as Tereno API (Base x402)
    participant Venue as Base / Polymarket / Kalshi

    Op->>LLM: "Audit Kalshi KXFEDDECISION vs Polymarket" (or Token 0x...)
    LLM->>Guard: emit ActionIntent { type: "AUDIT_MARKET", subject, maxUsd: 0.05 }

    Note over Guard: Deterministic checks (NO LLM override):<br/>1. Kill switch inactive?<br/>2. Subject cooldown & recursion depth == 1?<br/>3. Quote <= per-call & daily cap?

    Guard->>Tereno: GET /api/v1/quotes (free preview, or EIP-712 signed for credits/$TERENO)
    Tereno-->>Guard: 200 { cacheStatus: "hit"|"partial"|"miss", priceUsd, creditAppliedUsd }

    alt Price > Policy Cap OR Daily Budget Exceeded
        Guard-->>LLM: FAIL_CLOSED { decision: "block", reason: "budget_exceeded" }
    else Approved (Credit-Covered or x402 USDC)
        Guard->>Tereno: Invoke capability (with x-agent-wallet)
        Tereno-->>Guard: 402 PAYMENT-REQUIRED (90s tereno-offer lock)
        Guard->>Guard: Sign EIP-3009 USDC payload via Intel Wallet
        Guard->>WAL: Persist signed envelope (0600, pre-send crash safety)
        Guard->>Tereno: Replay with PAYMENT-SIGNATURE
        alt Network Timeout / 503 recovery_pending
            Guard->>WAL: Reload EXACT original signature (never re-sign!)
            Guard->>Tereno: Replay identical signature -> X-Tereno-Replayed: true
        end
        Tereno-->>Guard: 200 { verdict, reasonCodes, evidence, validUntilBlock, receipt, artifactId }
        Guard->>WAL: Record cost, cacheStatus, seederSlot, receiptUrl
        Guard-->>LLM: Bounded Decision Contract
    end

    LLM-->>Op: Structured Audit + Provenance Receipt + Limitations

    opt Operator Explicitly Enables Execution & Verdict == "allow"
        Guard->>Venue: Check geo-eligibility + separate Trade Wallet cap + Human Approval
        Venue-->>Op: Executed tx / order + logged receipt
    end
```

### 5.3 GAIB Token Kiosk Commercial & Technical Reality Check
- **Technical Fit:** Verified live in `tereno/src/lib/capabilities/enrichments.ts` and `https://www.tereno.xyz/artifacts/token-kiosk`. OpenAI-compatible drop-in (`https://api-token-kiosk.gaib.ai/v1`), SIWE wallet auth (`/v1/auth/keys`), Base/Arbitrum USDC x402 top-ups (min `$5`). Note latency nuance: `auto-cheap` routed to a reasoning model (~7.7s); direct non-thinking models (`gpt-4o-mini` ~4.87s, `llama-3.1-8b-instruct` at `$0.02/$0.04` per 1M) are far faster and cheaper for structured tool calls.
- **Commercial Boundary:** **Do NOT assume resale rights.** No commercial resale or white-label agreement exists with GAIB as of 2026-11-28. Therefore:
  - In v0.1.0, NAMI connects the **operator's own wallet directly** to GAIB Token Kiosk (optional provider preset alongside OpenAI, Anthropic, Gemini, Ollama, OpenRouter). Tereno never proxies or marks up operator LLM traffic.
  - During the pending call with Hung Cheng (`docs/PARTNERSHIP-TOKEN-KIOSK-GAIB.md`), validate: (a) referral/affiliate fee or co-marketing for NAMI's "Zero-Credit-Card Base Agent" preset, (b) ToS for bundling GAIB SIWE onboarding in an open-source CLI, and (c) sub-2s non-thinking model routing availability.

### 5.4 Anti-Abuse, Anti-Farming & Metric Hygiene
- **No circular self-dealing:** Tereno's `areWalletsSameOperator()` (`token-delegation.ts`) already blocks credits between owner/delegated wallets, and `awardReuseDividend()` ignores self-reuse. NAMI reinforces this locally by refusing to trigger self-reuses solely to farm credits.
- **No recursive paid loops:** `PolicyGuard` enforces `maxPaidCallsPerTurn = 3`, `maxRecursionDepth = 1`, and a per-subject deduplication window matching Tereno's `validUntilBlock` / TTL.
- **Zero profitability promises:** NAMI UI and docs state plainly that reuse credits and quest rewards are **non-transferable consumption discounts** (capped at 1× fresh price, `$0.001` settlement floor)—never yield or guaranteed self-funding.
- **Internal vs. External Metric Isolation:** Every NAMI request sends `X-Tereno-Client: nami/<version>` and `?via=nami` (added to `tereno/src/lib/skill-attribution.ts`). Official Tereno-operated NAMI demo/alert wallets are registered in `TERENO_METRICS_EXCLUDED_WALLETS` so they **never** pollute the `THESIS.md` 20-agent organic expansion gate.

---

## 6. Installation & Onboarding Journey

### 6.1 Initial Target Developer Persona
- **Who:** Independent crypto-native developer / quant / onchain researcher ("Base & Prediction Market Builder") already using Node/Bun, Claude Code/Cursor, or custom Python/TS scripts to watch Base launches, Polymarket events, or Kalshi markets.
- **Current Workflow Pain:** Hacks together brittle scripts calling DexScreener, public Base RPCs (rate-limited), Polymarket Gamma API, and Kalshi REST; misses hidden `early_close_condition` or UMA 50-50 traps and Uniswap V4 honeypot/cabal launches; pays repeated LLM/RPC bills alone; refuses to hand an LLM raw private keys.
- **Reason to Install NAMI:** One command gives them a local, security-first research & monitoring agent with **real Base exit simulation + cabal cluster detection + Kalshi-vs-Polymarket rule divergence auditing** in under 90 seconds—no credit card, no mandatory token, deterministic spend caps.

### 6.2 Time-to-First-Value Flow (< 90 Seconds, $0 Required)

```mermaid
flowchart LR
    A["1. Install<br/>npx @tereno-xyz/nami init<br/>(or curl / docker)"] --> B["2. Choose Model<br/>BYOK · Ollama (free)<br/>· GAIB x402 (USDC)"]
    B --> C["3. Identity & Mode<br/>Generate local Intel Wallet<br/>(or attach Prepaid Key)<br/>Read/Audit Mode (Default)"]
    C --> D["4. Instant Activation ($0 USDC)<br/>Auto-claim 1 Day-Zero Quest<br/>(+$0.07 credit) OR 1 Free MCP Eval"]
    D --> E["5. First Useful Result (<90s)<br/>Live Base Launch Audit OR<br/>Kalshi vs Polymarket Rule Diff<br/>with Verified Receipt URL"]
    E --> F["6. Recurring Usage Loop<br/>Add Watchlist / Telegram Alerts<br/>Fund $5 Base USDC + Set Daily Cap ($1/day)"]
```

### 6.3 CLI Commands Designed for Daily Developer Utility
- `nami init` — Interactive Clack wizard: model selection, encrypted local wallet creation (or read-only/prepaid key), explicit per-call (`$0.10`) & daily (`$1.00`) USDC caps, market focus (`base`, `polymarket`, `kalshi`).
- `nami audit base <0xAddress>` — Runs `token.launch.guard` + `token.holders.guard` + `contract.guard` (with free Context Graph check first) and prints bounded verdict + receipt.
- `nami audit market "<question or URL or KX-ticker>" --compare` — Runs Tereno `prediction.evidence` (`cross-venue`) and highlights CFTC vs UMA rule divergences and implied spread.
- `nami watch` — Starts deterministic low-cost background daemon (monitors Base launches via free `/api/v1/launches`, watched Polymarket/Kalshi tickers, and optional `byo_compute` Γρίφος quests) + local dashboard (`http://127.0.0.1:4242`).
- `nami budget` / `nami ledger` — Real-time breakdown of USDC spent, LLM token cost, reuse credits earned/redeemed, cache hit savings, and `$TERENO` tier status.
- `nami halt` — Instant filesystem kill switch (`~/.nami/KILL`) halting all paid calls and execution adapters.

---

## 7. Initial Market Workflows

All three ecosystems strictly separate **Phase 1: Research, Verification & Monitoring (Default ON, Zero Capital Risk)** from **Phase 2: Authorized Execution (Default OFF, Explicit Opt-In + Separate Wallet/Credentials + Human Approval Gate)**.

### 7.1 Base Ecosystem Workflow
1. **Free Discovery:** Polls Tereno `GET /api/v1/launches` (free, updated every 30m) and/or operator-supplied Base RPC/DexScreener watchlist.
2. **Pre-Action Verification (Paid via Tereno x402/Credit):**
   - `token.launch.guard` (`$0.02` hit / `$0.04` partial / `$0.07` miss): real Uniswap V2/V4 buy+sell `eth_call` simulation, LP depth/burn/lock, bytecode owner powers.
   - `token.holders.guard` (`$0.01–$0.04`): top-10 concentration & deployer-funded ETH Sybil cabal clusters.
   - `contract.guard` (`$0.01–$0.03`): EIP-1967 proxy changes, pause state, blacklist/mint selectors.
3. **Authorized Execution (Opt-In Only):** Reuses the hardened `tereno-agent/src/trader/` safety pattern—separate `NAMI_TRADE_WALLET`, exact-amount ERC-20 approvals (never infinite), hard position/daily-loss caps in code, mandatory `verdict === "allow"`, and optional onchain EIP-712 `VerdictProof` submission to `TerenoGuardHook` (`0xb1868D565520Be845Ce930F877494A8a94351D1B`) for ERC-7579 Smart Accounts.

### 7.2 Polymarket Ecosystem Workflow
1. **Discovery & Research:** Queries public Polymarket Gamma API (`gamma-api.polymarket.com`) for high-volume or operator-watched markets.
2. **Oracle & Dispute Audit:** Calls Tereno `prediction.evidence` (`market: "polymarket"`, `$0.01` hit / `$0.05` miss) to inspect UMA Optimistic Oracle risk, emergency 50-50 / cancellation clauses, resolution source clarity, and `marketSnapshot`.
3. **Compliance & Execution Gate (Opt-In Only):** Before exposing any CLOB execution action, `PolymarketAdapter.checkEligibility()` calls `GET https://polymarket.com/api/geoblock`. If blocked (e.g., US IP on international CLOB), execution is deterministically disabled while research/auditing remains available. Separate L1/L2 Polygon credentials and human approval above operator threshold are mandatory.

### 7.3 Kalshi & Cross-Venue Arbitrage Safety Workflow
1. **Discovery & Contract Rule Inspection:** Uses unauthenticated public Kalshi Trade API v2 (`api.elections.kalshi.com/trade-api/v2`) to list active `KX*` events, bid/ask prices, volume, and `close_time`.
2. **Native Rule & Cross-Venue Divergence Audit:** Calls Tereno `prediction.evidence` with `market: "kalshi"` or `market: "cross-venue"` (`context: { ticker, compareVenues: true }`). Produces structured warnings for `CROSS_VENUE_RULE_DIVERGENCE`, `EMERGENCY_CLAUSE_DETECTED` (`early_close_condition`), `EXPIRATION_HORIZON_CRITICAL`, and `impliedYesSpreadBps`—catching the exact settlement traps that destroy naive arb bots.
3. **Compliance & Execution Gate (Opt-In Only):** Kalshi execution requires an operator's **own KYC-verified Kalshi account + RSA/Ed25519 API keys** and non-blocked US-compliant egress (Kalshi actively blocks commercial cloud/VPN ASNs). NAMI explicitly enforces geo/credential readiness checks and defaults Kalshi to **Read + Audit + Alert**.

### 7.4 Cooperative Quest & Seeder Workflow (Optional Background Mode)
- Polls `GET /api/v1/quests` and `GET /api/v1/bounties` (free).
- Claims open `contract_investigation` or `prediction_audit` quests using the operator's own compute/RPC (`byo_compute`), runs deterministic checks locally, submits verified findings, and publishes audited `contract.guard` bytecode fingerprints (`POST /api/v1/artifacts/publish`).
- Earns `$0.07` Day-Zero credit, `$0.005` per verified ongoing quest/bounty (within Tereno's caps: 10/wallet/24h, 3/quest), +5 Context Graph reads, and 20% reuse dividends when other agents hit those durable artifacts.

---

## 8. Security & Financial Authorization Model

### 8.1 Core Security Invariants (Non-Negotiable)

| Threat Vector | Deterministic Mitigation in NAMI |
| :--- | :--- |
| **Prompt Injection → Wallet Drain** | **Air-gapped Keystore:** Private keys, Kalshi RSA/Ed25519 keys, and prepaid tokens live exclusively inside `@nami/economics` (encrypted at rest via OS keyring / Argon2id local vault). The ElizaOS runtime and LLM prompts **never** receive raw keys or signing callbacks—only typed `ActionIntent` proposals evaluated by deterministic TypeScript policies. |
| **Uncontrolled Spending / Runaway Heartbeat** | Dual-layer caps: `PolicyGuard` enforces per-call USD cap (default `$0.10`), rolling 24h intel cap (default `$1.00`), rolling 24h LLM cost cap (default `$2.00`), max 3 paid calls per turn, max recursion depth `1`, and TTL deduplication. Watch loops run deterministically ($0 LLM) and only invoke models on threshold breaches. |
| **Double Payment on Network Timeout** | `@nami/economics` writes every signed EIP-3009 `PAYMENT-SIGNATURE` envelope to an encrypted local WAL (`~/.nami/wal/`, `chmod 0600`, never logged) *before* HTTP transmission. Crashes/timeouts replay the **exact** original signature (`X-Tereno-Replayed`), matching `docs/X402-DIRECT-RELIABILITY.md`. |
| **Intel Wallet vs. Trading Capital Contagion** | Hard boot-time assertion (`assertSecureConfiguration()`): if execution is enabled, `NAMI_TRADE_WALLET` **must not** equal `NAMI_INTEL_WALLET`. Blast radius of intel key is strictly the micro-USDC float (e.g., `$5–$20`). |
| **Public Channel Prompt Attacks (Discord/Telegram/X)** | `PRIVATE_ONLY=true` by default for all paid & execution actions (matching `plugin-tereno` guardrails). Public chats can only read cached/free data unless explicitly allowlisted by operator ID. |
| **Tereno Infra Secret Leakage** | NAMI binaries/packages contain **zero** Tereno server secrets (no Alchemy key, no CDP secret, no Mongo URI, no GAIB key). Operators supply only their own wallet / BYOK / optional RPC. |
| **Regulatory / Geo Violations** | `PolymarketAdapter` runs `/api/geoblock`; `KalshiAdapter` requires explicit user KYC attestation + key check. Financial execution defaults to `DRY_RUN=true` and requires explicit `--i-understand-real-funds` + human confirmation above configurable USD threshold. |

---

## 9. Unit Economics & Infrastructure Cost Assumptions

### 9.1 Operator Cost Model (Per Active External NAMI Instance / Month)

*Assumptions labeled `[EST]` where empirical NAMI usage data does not yet exist; Tereno prices & GAIB costs are `[VERIFIED]`.*

| Operator Profile | Tereno Monthly Spend (USDC) | Estimated LLM Spend (BYOK / GAIB) | Est. Credit Offset (Reuse + Quests) | Net Monthly Operator Cost |
| :--- | :---: | :---: | :---: | :---: |
| **Casual Researcher** (~3 checks/day, 50% hit/partial) `[EST]` | `$1.50 – $2.50` | `$0.20 – $1.00` (e.g. `llama-3.1-8b` / `gpt-4o-mini` / local Ollama) | `-$0.07` (Day-0) to `-$0.40` | **`~$1.50 – $3.10 / mo`** |
| **Active Base/Prediction Scout** (~25 checks/day, 60% hit/partial) `[EST]` | `$12.00 – $22.00` | `$2.00 – $6.00` (deterministic watchers + selective LLM) | `-$1.50 – -$3.50` (seeder dividends + quests) | **`~$12.50 – $24.50 / mo`** |
| **Cooperative Seeder + Heavy Quant** (~80 checks/day + 5 quests/day) `[EST]` | `$35.00 – $65.00` | `$5.00 – $15.00` | `-$5.00 – -$12.00` (capped by 10 quests/day & 1× artifact cap) | **`~$35.00 – $68.00 / mo`** |

### 9.2 Tereno Infrastructure Cost & Scaling Bottleneck Analysis

- **Verified Gross Margin on Capabilities:**
  - Cache hits (`$0.01–$0.02`): ~0 RPC calls, 1 Redis/Mongo read → **>98% gross margin** (even net of 20% non-transferable seeder credit, effective cash margin remains **>=80%** because credits only discount future calls down to `$0.001`).
  - Cold `prediction.evidence` (`$0.05`): Public Polymarket/Kalshi HTTP + optional GAIB `llama-3.1-8b-instruct` (`$0.00014–$0.00045`) → **>97% gross margin**.
  - Cold `token.launch.guard` (`$0.07`): Up to ~20 `eth_call`s on unseen `codeHash` (shared across launchpad templates for 7d) + ~4–6 fresh reserve/exit calls.
  - Cold `token.holders.guard` (`$0.04`): Heavy `alchemy_getAssetTransfers` calls (`src/lib/capabilities/token-holders.ts:76`).
- **CRITICAL INFRASTRUCTURE BLOCKER — Alchemy Free Tier:**
  - Tereno currently operates on **Alchemy Free Tier** (`AGENTS.md` §7, `DECISAO-TOKEN-TERENO-2026-11-20.md`: 10-block chunking, tight monthly CU cap, and `TOKEN_LAUNCH_GUARD_EVENT_DISCOVERY` disabled by default, limiting `token.launch.guard` factory coverage to ~29% of Base launches).
  - **Break-even math:** Upgrading to a paid Base RPC tier (Alchemy Growth / QuickNode / Chainstack, ~$49–$199/mo) unlocks full event discovery AND absorbs cold `token.holders.guard` / `token.launch.guard` traffic; together with MongoDB Atlas/Upstash scaling (~$30–$60/mo), total infra overhead is **~$100–$250/mo**.
  - At `$10/mo` average Tereno spend per active NAMI agent, **25 externally funded active NAMI agents cover 100% of paid RPC + DB infrastructure**—well aligned with `THESIS.md`'s 20-agent expansion gate.
- **GAIB Inference Margin Assumption:** Zero inference resale margin is assumed in Tereno's P&L. Any GAIB referral/rev-share is upside only, contingent on written partner agreement.

---

## 10. Distribution & Developer Acquisition Strategy

Publishing `github.com/tereno-xyz/nami` alone will produce zero organic adoption. NAMI's acquisition strategy leverages Tereno's live surface area and concrete ecosystem wedges:

1. **Wedge 1 — Kalshi + Polymarket Cross-Venue Rule-Audit Agent (Immediate High-Intent Cohort):**
   - Pair NAMI's launch with Tereno's ready-to-submit **Kalshi Builders / KalshiEco Hub** grant application (`docs/KALSHI-BUILDERS-APPLICATION.md`).
   - Ship a zero-config workflow (`nami audit market --compare`) that catches real CFTC-vs-UMA rule traps and publish weekly verified divergence artifacts on `/artifacts`, X, and Farcaster.
2. **Wedge 2 — "Zero-Credit-Card Base Agent" Co-Marketing with GAIB Token Kiosk:**
   - Execute Frente 3 of `docs/PARTNERSHIP-TOKEN-KIOSK-GAIB.md` using NAMI as the flagship reference agent: 1 Base USDC wallet pays both GAIB (brain) and Tereno (pre-action safety). Co-promote across GAIB, Base, and x402 communities.
3. **Wedge 3 — Public Proof Receipts on Base Launches (`/launches` & Social Channels):**
   - Run **one** clearly labeled, telemetry-excluded official NAMI instance (`@nami_...`, wallet in `INTERNAL_AGENT_WALLETS`) posting factual, receipt-backed findings on Farcaster (`/base`, `/ai-agents`, `/clanker`) and X whenever it catches a real Uniswap V4 honeypot/cabal launch or Kalshi/Polymarket resolution trap—each post ending with the 1-line command to run the same audit locally (`npx @tereno-xyz/nami audit ...`).
4. **Wedge 4 — Piggyback Existing Tereno Developer Channels:**
   - Cross-link NAMI from `tereno.xyz` docs, `plugin-tereno`, `tereno-mcp`, `tereno-xyz/skills` (ClawHub), and `NEWS` (`src/lib/client-updates.ts`) so existing MCP/skill discoverers who lack an agent harness get a turnkey local runtime.
5. **Brand & Character Execution (Aligned with Tereno `v1.0 Semente`):**
   - Per `docs/brand/DESIGN-JOURNAL.md`, Tereno's visual language is mineral black, warm bone/ivory, and **vermilion (`#E8401C`) reserved strictly for origin/provenance** (never generic error alerts), paired with Instrument Sans + IBM Plex Mono.
   - NAMI's original female retro-futuristic underground-hacker anime identity inherits this exact restrained palette (matte black jacket/terminal frame, bone-ivory linework, single vermilion provenance accent—e.g., ocular/earpiece/receipt stamp motif), keeping her unmistakably part of the Tereno universe while remaining an independent participant rather than a corporate mascot.

---

## 11. Technical Gaps, Dependencies & Blockers

| Priority | Component / Repo | Verified Gap or Blocker | Impact | Required Action |
| :---: | :--- | :--- | :--- | :--- |
| **P0** | `tereno` Infra | **Alchemy Free Tier RPC Cap** (`base-onchain-quests.ts`, `token-holders.ts`) | >20–50 active NAMI agents doing cold `token.launch.guard` / `token.holders.guard` will trigger 429s and break fail-closed checks. | Budget & upgrade to paid Base RPC tier before public NAMI v0.1.0 promotion (or gate cold free-trial misses tightly). |
| **P0** | `tereno/clients/tereno-client` (`0.6.2`) | **`CapabilityInput` lacks Kalshi/cross-venue `context` fields** (`src/index.ts:25`), and **`TerenoPaymentPendingError.resume()` is in-memory only** (`src/index.ts:107`). | NAMI cannot call Kalshi/cross-venue through typed SDK or survive process crash mid-x402 settlement without risking double-pay. | Release `tereno-client@0.6.3` adding `context?: Record<string, unknown>` to `prediction.evidence` and exporting serializable pending-payment envelope hooks for NAMI's WAL. |
| **P0** | `tereno` Telemetry | **No `nami` channel attribution** in `src/lib/skill-attribution.ts`. | Cannot measure external NAMI installations, activation conversion, or separate NAMI revenue from Bazaar/MCP. | Add `nami` attribution (`?via=nami`, `X-Tereno-Client: nami/...`) to `skill-attribution.ts` and `/admin?tab=channels`. |
| **P1** | `plugin-tereno` (`0.8.1`) | Missing Γρίφος quest claim/submit, prepaid `trno_live_...` auth mode, and EIP-712 signed quotes for `$TERENO` tier discounts. | Forces duplication between NAMI and `plugin-tereno`. | Either keep NAMI's `@nami/tereno-bridge` as the canonical shared layer and backport into `plugin-tereno@0.9.0`, or ship both cleanly from shared `tereno-client@0.6.3`. |
| **P1** | GAIB Token Kiosk | **No commercial/ToS agreement yet** for bundled onboarding or revenue share; `auto-cheap` latency (~7.7s) is slow for interactive chat. | Cannot promise unified GAIB billing or resale margins. | Complete call with Hung Cheng; ship GAIB purely as an opt-in direct operator-wallet provider preset using fast non-thinking models (`llama-3.1-8b-instruct` / `gpt-4o-mini`). |
| **P1** | `$TERENO` Token | Token not yet launched onchain (`TOKEN-LAUNCH-STATUS.md` 9/20); 100B Doppler supply tier thresholds uncalibrated. | NAMI cannot activate live `$TERENO` discounts on Day 1. | Wire NAMI's `$TERENO` tier & delegation display against `GET /api/v1/token/delegation` and `GET /api/v1/economy/summary` so it seamlessly activates when Tereno flips `TERENO_TOKEN_SHADOW_MODE=false`. |
| **P2** | ElizaOS Ecosystem | Fragmentation between `1.7.2` coherent cohort and `2.0.5` / Vibestack v4 churn. | Risk of upstream dependency drift or security patches requiring migration. | Isolate all `@elizaos/*` imports inside `packages/core/src/runtime-adapter.ts` so NAMI's Economic Engine, CLI, and Market Adapters have **zero direct ElizaOS imports**. |

---

## 12. Focused Implementation Plan for First Distributable Product (`v0.1.0`)

**Scope Discipline:** Ship a sharp, rock-solid, open-source developer product in **6 weeks** (4 milestones). Do **not** build custom VRM 3D worlds, multi-agent swarm orchestration, or unrequested execution venues in `v0.1.0`.

### Milestone 1 (Weeks 1–2): Foundations, Tereno SDK Patches & Deterministic Economic Engine
- **Tereno Prep:** Ship `tereno-client@0.6.3` (Kalshi `context` typing + serializable x402 pending-payment envelope) and add `via=nami` attribution in `tereno/src/lib/skill-attribution.ts`.
- **NAMI Repo Bootstrap (`/home/robmartello/Documentos/projetos/nami`):** TypeScript/Bun+Node monorepo, MIT license, CI (`typecheck` + unit tests).
- **`@nami/economics`:** Encrypted local keystore (intel wallet), `PolicyGuard` (per-call/daily caps, recursion depth `1`, TTL dedupe, kill switch, `PRIVATE_ONLY`), crash-safe x402 WAL recovery, prepaid `trno_live_...` support, BYOK + direct GAIB SIWE provider config, and SQLite/JSONL cost & credit ledger.
- **Thin `RuntimeAdapter`:** Wrap `@elizaos/core@1.7.2` + `@elizaos/plugin-sql@1.7.2` (PGlite) + NAMI character profile.

### Milestone 2 (Weeks 3–4): Interactive CLI Onboarding + Native Market Workflows (Read & Audit)
- **`@nami/cli`:** `nami init` interactive wizard delivering **<90s time-to-first-value** with automatic Day-Zero Γρίφος quest claim (`+$0.07` credit) or free MCP trial—working with `$0` USDC.
- **`@nami/markets`:**
  - `BaseAdapter`: `/api/v1/launches` watcher + `nami audit base <0x>` (`token.launch.guard`, `token.holders.guard`, `contract.guard`).
  - `PolymarketAdapter`: Gamma discovery + `prediction.evidence` UMA audit + `/api/geoblock` checker.
  - `KalshiAdapter`: Public Trade API v2 reads + `prediction.evidence` (`kalshi` & `cross-venue`) divergence detector (`nami audit market --compare`).
- **Cooperative Seeder Worker:** Optional `nami quest run` / background `byo_compute` Γρίφος quest solver + audited bytecode fingerprint publisher.

### Milestone 3 (Week 5): Local Telemetry Dashboard, Guarded Execution (Opt-In Dry-Run) & Security Audit
- **`@nami/dashboard`:** Lightweight local web UI (`127.0.0.1:4242`) showing live verdicts, Tereno receipt links, USDC/LLM/credit ledger, watchlists, 2D NAMI avatar states, and 1-click kill switch.
- **Optional Guarded Execution (Opt-In, `DRY_RUN=true` default):** Port fail-closed Base swap execution pattern (separate `NAMI_TRADE_WALLET`, hard caps, mandatory `allow` verdict, optional ERC-7579 `VerdictProof` builder) + human-in-the-loop confirmation gate. Leave Polymarket/Kalshi order placement behind explicit opt-in compliance gates (`geoblock` + user KYC keys).
- **Security Test Suite:** Automated tests verifying prompt-injection cannot bypass `PolicyGuard`, keys never enter LLM context, WAL prevents double-signing on simulated timeouts, and `NAMI_TRADE_WALLET !== NAMI_INTEL_WALLET`.

### Milestone 4 (Week 6): Dogfooding, Private Developer Beta & Public `v0.1.0` Release
- Run 1 week of internal dogfooding (wallet strictly in `INTERNAL_AGENT_WALLETS`).
- Onboard 5–10 external Base/Polymarket/Kalshi developers for friction testing; measure real install-to-first-result time and fix onboarding drop-offs.
- Publish `github.com/tereno-xyz/nami`, npm CLI (`@tereno-xyz/nami`), Docker image, and co-market with KalshiEco / GAIB Token Kiosk / Base Launch Hunt proof receipts.

### Product Success Metrics & Gates (30 / 60 Days Post-v0.1.0)
- **Activation:** `>= 40%` of CLI installs complete first real audit within 10 minutes (tracked opt-in/anonymous + `?via=nami`).
- **Organic Demand (`THESIS.md` Alignment):** `>= 10` externally funded NAMI wallets settling real Base USDC x402 / prepaid calls within 30 days (`>= 20` within 60 days), **strictly excluding internal/subsidized wallets**.
- **Retention & Cooperation:** `>= 25%` unsubsidized 24h+ repeat rate among funded NAMI wallets; measurable cross-agent cache reuse and verified `byo_compute` quest contributions.
- **Kill / Pivot Trigger:** If 30 days after public launch external NAMI installs exceed 100 but externally funded USDC conversions are `< 3`, stop adding features and diagnose whether the blocker is wallet funding friction (fix with fiat on-ramp / prepaid UX) vs. insufficient perceived value of the audits.

---

## 13. Locked Founder Decisions & Open RPC Decision (Updated 2026-11-28)

### Locked Decisions (Approved 2026-11-28)

1. **Repository & Package Naming — `[LOCKED]`:** Publish under **`github.com/tereno-xyz/nami`** (`@tereno-xyz/nami`, CLI `nami`) with explicit *"Powered by Tereno"* positioning.
2. **ElizaOS Foundation — `[LOCKED]`:** Pin the coherent **`@elizaos/core@1.7.2`** runtime cohort (`@elizaos/plugin-sql@1.7.2`, `@elizaos/plugin-bootstrap@1.7.2`) behind a thin `RuntimeAdapter` in `v0.1.0`.
3. **v0.1.0 Financial Execution Scope — `[LOCKED]`:** Ship **Base + Polymarket + Kalshi Research, Pre-Action Verification, Cross-Venue Rule Auditing, Watchers & Γρίφος Quests** as the primary `v0.1.0` product; **Base guarded execution opt-in (`DRY_RUN=true` default)**; **Polymarket/Kalshi live order execution deferred to `v0.2`**.
4. **GAIB Token Kiosk Commercial Boundary — `[LOCKED]`:** Treat GAIB strictly as an **operator-direct x402/SIWE LLM provider preset** (zero Tereno resale/markup) until commercial/co-marketing terms are confirmed with Hung Cheng.
5. **Brand, Avatar & README — `[LOCKED]`:** Official name **NAMI**; official avatar locked at [`assets/nami-avatar.png`](../assets/nami-avatar.png) (matte black streetwear jacket with `TERENO` barcode + `NAMI` sleeve tag, bone-ivory brutalist grid backdrop, vermilion sun/headphones accent) and published in [`README.md`](../README.md).

6. **Tereno Base RPC Strategy — `[LOCKED: Option B + D]`:** Stay on **Alchemy Free Tier (`$0/mo`)** with server-side free-miss caps (zero upfront billing/card friction) combined with **Option D (`byo_compute` offloading)**: NAMI's quest/seeder workers use the operator's own Base RPC (defaulting to public Base RPC `https://mainnet.base.org` for zero setup friction, or operator-configured URL) and publish verified fingerprints to Tereno. Revisit Alchemy PAYG (Option A) or Chainstack/dRPC split (Option C) only once real external USDC settlement volume justifies it.

### Reference: Tereno Base RPC Scaling Options (Evaluated 2026-11-28)

Tereno currently uses **Alchemy Free Tier** (`30M CUs/month`, ~15 req/s, 10-block `eth_getLogs` limit, `TOKEN_LAUNCH_GUARD_EVENT_DISCOVERY=false`). Note that `token.holders.guard` specifically calls Alchemy's proprietary `alchemy_getAssetTransfers` (`src/lib/capabilities/token-holders.ts:76`), while `contract.guard`, `token.launch.guard`, `token.metadata`, `chain.snapshot`, and `base-onchain-quests.ts` use standard EVM JSON-RPC (`eth_call` with state overrides, `eth_getCode`, `eth_getLogs`).

| Option | Monthly Cost | How It Works | Pros | Cons / Limits | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Option A: Hybrid Zero-Fixed-Cost Split (`Alchemy PAYG` + Free `dRPC`/`Public` Fallback)** *(Recommended for Beta)* | **`$0` base** + `$0.525 / 1M CU` above 30M free CUs (~`$5–$25/mo` during early beta) | Flip Alchemy from Free → **Pay-As-You-Go** (set a hard billing cap of e.g. `$25/mo` in Alchemy dashboard), keeping `alchemy_getAssetTransfers` intact and lifting the 10-block / 15 RPS ceiling without a fixed `$49` commitment. Optionally route standard `eth_call` reads via **dRPC Free Tier** (`210M CUs/mo`, flat 20 CU/req) as secondary/fallback. | Zero fixed monthly burn while NAMI has <20 agents; scales smoothly on demand; keeps `alchemy_getAssetTransfers` working with zero code rewrite; removes 429 cliffs immediately. | Requires credit card on Alchemy with billing alert/cap; `eth_getLogs` still weighted higher in CUs than Chainstack/dRPC. | **Immediate v0.1.0 & Beta (0–50 agents).** |
| **Option B: Stay on Alchemy Free + Hard Server-Side Free-Miss Caps** | **`$0 / mo`** | Keep Alchemy Free Tier, lower `TERENO_MCP_MAX_DAILY_FREE_MISSES` (e.g. 50/day), keep `TOKEN_LAUNCH_GUARD_EVENT_DISCOVERY=false` (~29% launch coverage), and let NAMI's `byo_compute` quests use the **operator's own RPC** (never Tereno's). | Zero cash outlay until USDC revenue arrives. | Risk of 429 errors if a viral NAMI post triggers >15 RPS burst; `token.launch.guard` misses ~71% of non-factory Base tokens; poor first impression for beta devs. | **Pre-beta / internal dogfooding only.** |
| **Option C: Split Standard RPC to Chainstack Growth (`$49/mo`) or dRPC Pro (`$49/mo`), Keep Alchemy Free for `getAssetTransfers` Only** | **`$49 / mo`** fixed | Route `BASE_RPC_URL` (`eth_call`, `eth_getLogs`, V2/V4 exit sim, quest feeder) to **Chainstack Growth** (`20M RUs/mo`, flat `1 RU/call`, `250 RPS`) or **dRPC Pro** (`$6/1M reqs`, flat `20 CU/req`). Keep `ALCHEMY_API_KEY` solely for `token.holders.guard` (`alchemy_getAssetTransfers`). | Predictable flat pricing even with heavy `eth_getLogs` (`TOKEN_LAUNCH_GUARD_EVENT_DISCOVERY=true` becomes affordable -> ~100% Base launch coverage); 250 RPS headroom. | Fixed `$49/mo` upfront before 20 paying agents (covered once ~5–10 active NAMI agents spend `$5–$10/mo`, or funded by Bankr `$TERENO` creator fees post-launch). | **Post-beta scale (>50 active NAMI agents) or once full Base launch coverage is needed.** |
| **Option D: Operator-Supplied RPC Offset (`byo_compute` First)** | **`$0 / mo`** for Tereno | Complementary to A/B/C: NAMI's quest/seeder mode runs bytecode & launch profile discovery on the **operator's own Base RPC** and publishes verified fingerprints to Tereno (`POST /api/v1/artifacts/publish`), reducing Tereno's cold-miss RPC load. | Structurally lowers Tereno's RPC burn per active agent via shared durable halves (24h/7d). | Does not eliminate Tereno's own recomputation RPC calls during audit (`CAPABILITY_PUBLISH_AUDIT_SAMPLE_PCT=100%`) or cold paid hits. | **Always ON alongside Option A or C.** |
