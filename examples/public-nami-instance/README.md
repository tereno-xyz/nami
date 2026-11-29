# Public NAMI Instance — Reference Configuration

This directory provides a hardened configuration template for running a dedicated, public-facing **NAMI** instance (for example, an official Base security research stream) that demonstrates genuine Base investigations and shares receipt-backed intelligence artifacts across **X** and **Discord** (plus optional webhook/bot channels).

## Design Principles

1. **Useful work first, never spam:** NAMI only builds shareable artifacts from real, verifiable Tereno or local `byo_compute` Base investigations with explicit verdicts (`allow`, `review`, `block`), evidence references, freshness bounds (`computedAtBlock` / `validUntilBlock`), and clear limitations. Never publish investment advice or trading tips — only technical risk signals and verifiable receipts.
2. **Read-only & Base-only by construction:** `NAMI_DRY_RUN=true`, `NAMI_EXECUTION_ENABLED=false`, `NAMI_PRIVATE_ONLY=true`, and `NAMI_ENABLE_PREDICTION_MARKETS=false` are locked on. Social replies or mentions can **never** trigger paid Tereno calls, wallet signatures, or swaps.
3. **Zero private leakage:** `SocialPublisher` scans every outbound post before delivery and blocks any payload containing private keys, API tokens, operator wallet addresses, local file paths, or private chat transcripts.
4. **Hard publishing caps & deduplication:** Daily post caps (default `4/day`, hard ceiling `12/day`), SHA-256 content-hash deduplication, and per-subject cooldowns (default 6 hours) are persisted to `~/.nami/social-history.json`.
5. **Strict cohort separation (Anti-Self-Counting):** If Tereno operates a public NAMI instance, its Intel Wallet **must** be added to Tereno's `INTERNAL_AGENT_WALLETS` environment variable so internal demo traffic is never counted toward external commercial adoption or the 20-agent expansion gate.

## Quick Setup

Copy the template and review every setting before enabling live publishing:

```bash
cp examples/public-nami-instance/.env.public-nami.example .env.public
```

Accept the owner notice once for this instance home directory:

```bash
NAMI_HOME=/data/.nami-public pnpm run nami consent accept --yes
```

Always preview a real Base investigation artifact in dry-run mode first:

```bash
pnpm run nami publish preview 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --venue base --channel discord --free-trial
```

Preview an X post for a Base contract or launch check:

```bash
pnpm run nami publish preview 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --venue base --channel x --free-trial
```

Only after confirming the preview output, evidence URL, and privacy scrub, set `NAMI_SOCIAL_DRY_RUN=false` and pass `--send` (or run the Base launch alert worker):

```bash
# 1. Dry-run preview against Tereno's live free /api/v1/launches feed ($0 USDC, $0 LLM)
node examples/public-nami-instance/run-base-alerts.mjs --once

# 2. Live Telegram + Discord alerts (requires bot token / webhook + NAMI_SOCIAL_ENABLED=true)
NAMI_SOCIAL_ENABLED=true NAMI_SOCIAL_DRY_RUN=false \
  NAMI_SOCIAL_CHANNELS=telegram,discord \
  NAMI_TELEGRAM_BOT_TOKEN=123456:your-bot-token \
  NAMI_TELEGRAM_CHAT_ID=@your_base_alerts_channel \
  node examples/public-nami-instance/run-base-alerts.mjs --interval 300
```
