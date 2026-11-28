# NAMI — Gap Analysis (M1–M4) & Growth Implementation Sequence (M5–M8)

> **Audited:** 2026-11-28 against `/home/robmartello/Documentos/projetos/nami` and `/home/robmartello/Documentos/projetos/tereno`  
> **Guiding Principle:** *NAMI is the product people adopt. Tereno is the infrastructure they choose to remain connected to. Useful work is the distribution mechanism. Collective intelligence is the network advantage.*

---

## 1. Honest Gap Analysis: Reported vs. Verified Behavior (Milestones 1–4)

Direct code and registry inspection of Milestones 1–4 uncovered **8 concrete gaps** that must be closed—never glossed over—as we execute Milestones 5–8:

| # | Severity | Area | Gap Identified in Actual Code | Fix Target |
| :---: | :---: | :--- | :--- | :--- |
| **G1** | **High** | Env Loading (`packages/cli`) | `.env.example` instructs operators to create `.env`, but `packages/cli/src/runtime.ts` had **no `.env` file loader** (operators had to manually `export` vars in shell). | **Fixed in M5** (`loadDotEnvFiles()` reading `~/.nami/.env` & `./.env` without overriding explicit shell env). |
| **G2** | **High** | Zero-USDC Web Chat (`packages/core`) | `NAMI_AUDIT_BASE` and `NAMI_AUDIT_MARKET` called paid `invokeCapability()` even when no wallet or prepaid key was configured, failing first-time users instead of transparently using Tereno's free daily MCP trial (`freeMcpEvaluate`). | **Fixed in M5** (auto-fallback to `freeMcpEvaluate()` when no paid rail exists, still gated by `PolicyGuard`). |
| **G3** | **High** | Watcher Noise (`packages/markets/src/watcher.ts`) | `NamiWatchDaemon.runTick()` emitted `"N open Γρίφος quest(s) available"` on **every single tick**, flooding the event table with identical polling logs instead of surfacing meaningful discoveries & state transitions. | **Fixed in M5** (track `seenQuestIds` & `lastLaunchVerdicts`; emit only on genuinely new launches, verdict changes, or new quests; expose consolidated discoveries + live config). |
| **G4** | **High** | Dashboard UX & Asset Packaging (`packages/dashboard`) | Dashboard was a single-page telemetry table rather than a 7-view agent-centric companion (**Home, Chat, Investigate, Watch, Work, Economy, Settings**); `packages/dashboard/package.json` did not bundle `assets/nami-avatar.png` for global `npx` installs. | **Fixed in M5** (full 7-view Agent-Centric UI + bundled `packages/dashboard/assets/nami-avatar.png`). |
| **G5** | **High** | npm Publication Readiness (`packages/*`) | None of the 6 `@tereno-xyz/nami*` packages are published on npm yet (`404`); packages use `"workspace:*"` (requires `pnpm publish`) and list `"README.md"` in `files` without per-package READMEs. Documenting `npx @tereno-xyz/nami init` as live before publishing would be false. | **Target: M6** (add per-package READMEs, validate `pnpm pack --dry-run`, verify `npx` behavior, guided <5min onboarding with instant free/local first investigation). |
| **G6** | **Medium** | Crash-Safe WAL Wiring (`packages/tereno-bridge`) | `PaymentWal` is implemented and unit-tested in `@tereno-xyz/nami-economics`, but `TerenoBridge.invokeCapability()` delegates to `tereno-client@0.6.2`'s in-memory `buy()` without persisting signed envelopes to `PaymentWal` yet. | **Target: M6** (persist pending x402 envelope / recovery metadata around x402 calls and expose `nami recover` for pending WAL entries). |
| **G7** | **Medium** | ElizaOS 1.7.2 Social Connector Compatibility | Live npm audit (2026-11-28) verified `@elizaos/plugin-twitter@1.2.22` (`@elizaos/core ^1.6.3`) and `@elizaos/plugin-farcaster@1.7.2` (`@elizaos/core ^1.7.0`, Neynar SDK) are compatible with `1.7.2`, while `@elizaos/plugin-discord@1.7.2` & `@elizaos/plugin-telegram@1.7.2` are `404` on npm. Tereno already has lightweight OAuth 1.0a (`x-api.ts`), Neynar (`farcaster-api.ts`), and Discord webhook adapters. | **Target: M7** (modular `@tereno-xyz/nami-social` runtime supporting X, Farcaster via Neynar, and Discord — disabled by default, explicit opt-in, privacy/dedupe/rate-limit guardrails, zero public-prompt-triggered spend). |
| **G8** | **Medium** | Trusted Fork & Instance Attribution | Currently relies on HTTP `?via=nami` and `X-Tereno-Client: nami/0.1.0` headers (useful for funnel visibility, NOT cryptographically trusted for economic attribution or third-party fork tracking). | **Target: M8** (opt-in distribution manifest + ERC-8004 agent identity binding + settled EIP-3009 payer wallet correlation + documented fork integration contract with zero hidden telemetry). |

---

## 2. Prioritized Implementation Sequence (UX & Activation First)

1. **Milestone 5 — Agent-Centric Product Experience (NOW):**
   - Redesign `packages/dashboard` around NAMI as an autonomous companion across 7 tabs (**Home, Chat, Investigate, Watch, Work, Economy, Settings**), preserving the Economic Console in **Economy** and keeping the Kill Switch, dry-run indicators, and budget bars permanently accessible.
   - Fix **G1** (`.env` loader), **G2** (zero-USDC chat audit fallback), **G3** (deduplicated watcher discoveries & live watch config), and **G4** (bundled avatar + 7-view companion UI).
   - Provide tests + reproducible end-to-end user journey.

2. **Milestone 6 — Installation & <5-Minute Activation (NEXT):**
   - Upgrade `nami init` into a guided interactive onboarding journey supporting Zero-LLM, Ollama, commercial BYOK, optional GAIB Token Kiosk, optional encrypted wallet / prepaid key, explicit budgets, initial market focus, and an **automatic free/local first investigation** (e.g. Base `byo_compute` contract check or Tereno free MCP trial) with clear upgrade paths to paid x402/prepaid/quests.
   - Add opt-in, privacy-preserving activation telemetry (local milestones + optional anonymous opt-in ping, never PII/keys).
   - Fix **G5** (per-package READMEs, `pnpm pack` validation, exact `npx @tereno-xyz/nami init` verification before claiming public npm availability) and **G6** (WAL integration).

3. **Milestone 7 — Social Runtime & Organic Distribution (AFTER M6):**
   - Build `@tereno-xyz/nami-social` with modular adapters for **X**, **Farcaster (Neynar)**, and **Discord** (reusing ElizaOS-compatible patterns where clean, without bloated broken deps).
   - Transform real verified investigations into structured **Shareable Intelligence Artifacts** (finding, context, evidence refs, freshness/validUntilBlock, explicit limitations, public receipt/evidence URL, optional install link, *"Powered by Tereno"*).
   - Ship dedicated public NAMI demo config (`examples/public-nami-instance/`) strictly gated: `SOCIAL_PUBLISHING_ENABLED=false` by default, explicit authorization, daily post caps, content-hash dedupe, PII/wallet scrubber, `PRIVATE_ONLY=true` blocking social replies from triggering paid calls/execution, and mandatory inclusion in Tereno's `INTERNAL_AGENT_WALLETS`.

4. **Milestone 8 — Fork-Friendly Network Architecture & Product Metrics (AFTER M7):**
   - Formalize the **Tereno Integration & Fork Contract** (`docs/FORK-INTEGRATION-GUIDE.md`) so third-party agents can reuse `@tereno-xyz/nami-economics`, `@tereno-xyz/nami-tereno-bridge`, and `@tereno-xyz/nami-markets` headless without NAMI's UI or persona.
   - Design transparent multi-signal attribution combining **ERC-8004 identity**, **EIP-3009 settled payer**, and **opt-in distribution metadata (`distributionId`, `clientVersion`)**—never relying solely on spoofable HTTP headers and never adding hidden telemetry.
   - Specify & instrument the full **Product Metrics** dashboard contract separating `internal`, `test`, `subsidized`, `credit_only`, and `external_funded` cohorts.

---

## 3. Product Metrics & Telemetry Separation Architecture

| Metric | Primary Source (Trusted) | Separation / Integrity Rule |
| :--- | :--- | :--- |
| **Install → Activation Conversion** | Local milestone log + optional opt-in anonymous init/first-audit event (`TERENO_TELEMETRY=off` opt-out) | Count only installations reaching first real Base/Polymarket/Kalshi investigation; never collect prompts, keys, or PII. |
| **Time to First Useful Investigation** | Local `initCompletedAt` → `firstAuditCompletedAt` delta | Target `< 300s` (5 min) with `$0` USDC required. |
| **Independent Active Agent Instances** | Distinct non-excluded wallets + optional opaque salted installation IDs | Strip `INTERNAL_AGENT_WALLETS`, `SUBSIDIZED_AGENT_WALLETS`, and `TERENO_METRICS_EXCLUDED_WALLETS`. |
| **Recurring Operator Usage** | Unsubsidized 24h+ repeat invocations per wallet (`THESIS.md` precondition) | Reported separately from Day-Zero credit-only wallets (`creditOnlyAgents`). |
| **Externally Funded Tereno Settlements & Margin** | Base mainnet EIP-3009 settled x402 + `prepaid_tokens` claims minus RPC/enrichment costs | Strictly excludes internal/canary/subsidized wallets and `$0` credit-only calls. |
| **Quest Completion & Independent Evidence Reuse** | Verified `byo_compute` submissions (`quest_submissions`) + cross-wallet `sharedWorkRatePct` (`seederToReuserPaths`) | `areWalletsSameOperator` blocks self-dealing and circular farming. |
| **Social Artifact → Install Conversion & 3rd-Party Forks** | Referral query/distribution ID (`?via=nami` / `?via=fork:<id>`) + ERC-8004 / settled wallet follow-through | Attributed reads are top-of-funnel only; never counted as commercial demand until funded settlement occurs. |
