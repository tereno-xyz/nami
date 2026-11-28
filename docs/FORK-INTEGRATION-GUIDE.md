# NAMI Fork & Headless Integration Guide

NAMI is MIT-licensed open-source software built so developers can **fork, re-skin, strip the UI, swap the LLM, or add custom markets** while keeping seamless access to Tereno's shared intelligence economy.

Tereno connectivity is **modular, documented, and economically desirable — never artificially locked in**. You can remove NAMI's persona or dashboard entirely and still consume Tereno capabilities, earn 20% reuse dividends, solve Γρίφος quests, and use optional `$TERENO` delegation or GAIB Token Kiosk inference.

---

## 1. Modular Package Architecture

Import only the layers your fork needs:

| Package | What It Owns | Safe to Use Headless / Standalone? |
| :--- | :--- | :--- |
| `@tereno-xyz/nami-economics` | `EconomicConfig`, `PolicyGuard`, encrypted `0600` keystore, crash-safe `PaymentWal`, JSONL `EconomicLedger`, `DistributionManifest`, GAIB direct SIWE auth. | Yes — zero UI, zero LLM dependencies. |
| `@tereno-xyz/nami-tereno-bridge` | All 6 canonical Tereno capabilities, x402 v2 (`tereno-client`), prepaid keys, EIP-712 credit invokes, free daily MCP trial, Γρίφος quests, artifact publishing, `$TERENO` delegation check. | Yes — drop directly into any Node.js bot or worker. |
| `@tereno-xyz/nami-markets` | `MarketAdapter` interface, `BaseAdapter` (including local `byo_compute` bytecode inspection & ERC-7579 `TerenoGuardHook` executor), `PolymarketAdapter`, `KalshiAdapter`, `QuestWorker`, `NamiWatchDaemon`. | Yes — add your own venue adapter without touching core. |
| `@tereno-xyz/nami-core` | Thin `@elizaos/core@1.7.2` `RuntimeAdapter`, `NAMI_CHARACTER`, multi-provider `NamiChatSession`. | Optional — replace with your own agent framework or LangGraph/Eliza/OpenClaw runtime. |
| `@tereno-xyz/nami-social` | Privacy-scrubbed `ShareableIntelligenceArtifact` builder + opt-in X, Farcaster (Neynar), and Discord webhook connectors. | Optional — disabled by default. |
| `@tereno-xyz/nami-dashboard` | Local-only `127.0.0.1` 7-view Agent Console + Kill Switch UI. | Optional — omit entirely in server/headless deployments. |

---

## 2. Minimal Headless Fork Example (Zero NAMI UI / Zero LLM)

```ts
import {
  EconomicLedger,
  loadDistributionManifest,
  loadEconomicConfig,
  PolicyGuard,
} from "@tereno-xyz/nami-economics";
import { TerenoBridge } from "@tereno-xyz/nami-tereno-bridge";
import { BaseAdapter, KalshiAdapter } from "@tereno-xyz/nami-markets";

const config = loadEconomicConfig(process.env);
const ledger = new EconomicLedger(config.ledgerPath);
const policyGuard = new PolicyGuard(config, ledger);

// Declare your fork identity (optional; respects NAMI_TELEMETRY_MODE=off)
const distribution = loadDistributionManifest(config.homeDir, {
  ...process.env,
  NAMI_DISTRIBUTION_ID: "my-trading-desk-agent",
  NAMI_CLIENT_VERSION: "1.0.0",
  // Optional: attach your Base ERC-8004 Agent ID to unlock 3x reuse dividend caps on Tereno
  NAMI_ERC8004_AGENT_ID: process.env.MY_ERC8004_AGENT_ID,
});

const bridge = new TerenoBridge({
  config,
  policyGuard,
  ledger,
  distribution,
  prepaidToken: process.env.TERENO_PREPAID_TOKEN,
});

const base = new BaseAdapter(config, bridge);
const kalshi = new KalshiAdapter(config, bridge);

// Full access to Tereno capabilities, Context Graph, credits, quests, and cross-venue checks
const audit = await kalshi.audit(
  { question: "KXFEDDECISION-26DEC", compareVenues: true, useFreeTrial: true },
  { origin: "cli", turnId: "fork-check-1" },
);
console.log(audit.overallVerdict, audit.reasonCodes, audit.receiptUrls);
```

---

## 3. Fork Identity & Multi-Layer Attribution (Anti-Spoofing)

Configure fork identity via environment variables or `~/.nami/distribution.json`:

```json
{
  "distributionId": "my-trading-desk-agent",
  "upstream": "tereno-xyz/nami",
  "clientVersion": "1.0.0",
  "erc8004AgentId": "63721",
  "telemetryMode": "headers_only"
}
```

### How Attribution Works Across Trust Boundaries

HTTP headers are trivial to spoof, so NAMI and Tereno separate **advisory telemetry** from **verifiable economic attribution**:

1. **Layer 1 — Advisory HTTP Signals (Zero PII, Opt-Out Supported):**
   - `telemetryMode: "headers_only"` (default): emits `?via=fork:<distributionId>`, `X-Tereno-Client: <distributionId>/<version>`, and optional `X-Tereno-Erc8004-Agent-Id`.
   - `telemetryMode: "local_only"`: writes local metrics (`~/.nami/activation.json`) only; strips all custom query parameters and client headers from outbound requests.
   - `telemetryMode: "off"` (or `NAMI_TELEMETRY_OPT_OUT=true`): disables both local activation tracking and outbound attribution headers.
2. **Layer 2 — Cryptographic Payer Identity (Non-Spoofable):**
   - Paid x402 calls settle via EIP-3009 USDC authorizations on Base (`eip155:8453`), and quest/publish/credit calls use EIP-712 `AgentAction` signatures. Tereno attributes real commercial demand, credits, and 20% reuse dividends strictly to the verified signing wallet.
3. **Layer 3 — Onchain ERC-8004 Identity & A2A Interoperability:**
   - Forks registering an identity on the Base ERC-8004 Identity Registry (`0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`) can pass `agentId` during `submitQuest()` / `publishContractFingerprint()`.
   - On Tereno, ERC-8004 attested publishers receive verifiable Base Reputation Registry attestations and a **3× reuse dividend cap** on seeded artifacts (`tereno/src/lib/capabilities/reuse-economics.ts`).
   - Forks can also discover Tereno dynamically via A2A (`https://www.tereno.xyz/.well-known/agent-card.json` / `/api/a2a`) or MCP (`https://www.tereno.xyz/api/mcp`) without hardcoding prices or capability schemas.

---

## 4. Security Boundaries Forks Should Preserve

If you customize NAMI for production trading or public communities, preserve these invariants from `@tereno-xyz/nami-economics`:

- **Keep keys out of LLM context windows:** Never place private keys, keystore passphrases, or API tokens into character files, system prompts, or chat history.
- **Keep Intel Wallet ≠ Trade Wallet:** Fund the Intel Wallet with small Base USDC amounts (`$5–$20`) for intelligence/GAIB calls; isolate any capital execution wallet behind `NAMI_DRY_RUN=true` and `PolicyGuard`.
- **Keep `NAMI_PRIVATE_ONLY=true`:** Never allow public Discord, X, or Farcaster messages to trigger paid Tereno calls, wallet signatures, or execution orders.
- **Preserve MIT License & Upstream Notices:** Retain `LICENSE` (MIT) and upstream attribution for `tereno-xyz/nami`, `@elizaos/core` (MIT), and `Powered by Tereno` when sharing Tereno receipts.
