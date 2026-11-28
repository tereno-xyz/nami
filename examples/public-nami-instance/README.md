# Public NAMI Instance — Reference Configuration

This directory provides a hardened configuration template for running a dedicated, public-facing **NAMI** instance (for example, an official `@nami_tereno` research stream) that demonstrates genuine investigations and shares receipt-backed intelligence artifacts across **X**, **Farcaster**, and **Discord**.

## Design Principles

1. **Useful work first, never spam:** NAMI only builds shareable artifacts from real, verifiable Tereno or local `byo_compute` investigations with explicit verdicts (`allow`, `review`, `block`), evidence references, freshness bounds (`computedAtBlock` / `validUntilBlock`), and clear limitations.
2. **Read-only by construction:** `NAMI_DRY_RUN=true`, `NAMI_EXECUTION_ENABLED=false`, and `NAMI_PRIVATE_ONLY=true` are locked on. Social replies or mentions can **never** trigger paid Tereno calls, wallet signatures, or swaps.
3. **Zero private leakage:** `SocialPublisher` scans every outbound post before delivery and blocks any payload containing private keys, API tokens, operator wallet addresses, local file paths, or private chat transcripts.
4. **Hard publishing caps & deduplication:** Daily post caps (default `4/day`, hard ceiling `12/day`), SHA-256 content-hash deduplication, and per-subject cooldowns (default 6 hours) are persisted to `~/.nami/social-history.json`.
5. **Strict cohort separation (Anti-Self-Counting):** If Tereno operates a public NAMI instance, its Intel Wallet **must** be added to Tereno's `INTERNAL_AGENT_WALLETS` environment variable so internal demo traffic is never counted toward external commercial adoption or the 20-agent expansion gate.

## Quick Setup

Copy the template and review every setting before enabling live publishing:

```bash
cp examples/public-nami-instance/.env.public-nami.example .env.public
```

Always preview a real investigation artifact in dry-run mode first:

```bash
pnpm run nami publish preview 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 --venue base --channel farcaster --free-trial
```

Preview a cross-venue Kalshi vs. Polymarket rule-divergence check:

```bash
pnpm run nami publish preview "KXFEDDECISION-26DEC" --venue cross-venue --channel x --free-trial
```

Only after confirming the preview output, evidence URL, and privacy scrub, set `NAMI_SOCIAL_DRY_RUN=false` and pass `--send` (or wire into your scheduled worker):

```bash
NAMI_SOCIAL_ENABLED=true NAMI_SOCIAL_DRY_RUN=false pnpm run nami publish preview "KXFEDDECISION-26DEC" --venue cross-venue --channel discord --free-trial --send
```
