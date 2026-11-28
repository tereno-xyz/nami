# Security Policy — NAMI

NAMI operates in a hostile Web3 + autonomous-agent environment where untrusted market descriptions, contract metadata, and chat prompts can attempt prompt injection or wallet drains.

## Non-Negotiable Architectural Invariants

1. **LLM Key Isolation:** Raw private keys, keystores, Kalshi credentials, and prepaid API tokens live strictly inside `@tereno-xyz/nami-economics`. They are never passed into ElizaOS character definitions, provider context strings, or model prompts.
2. **Deterministic Policy Enforcement (`PolicyGuard`):** Every paid Tereno call, metered LLM call, and financial execution intent must pass deterministic code ceilings (`NAMI_MAX_PRICE_USD`, `NAMI_DAILY_INTEL_BUDGET_USD`, `NAMI_DAILY_LLM_BUDGET_USD`, recursion depth `<= 1`, per-turn call caps, TTL subject cooldown, `PRIVATE_ONLY=true`).
3. **Dual-Wallet Compartmentalization:** If live execution is ever opted in, `NAMI_TRADE_WALLET` **must not** equal `NAMI_INTEL_WALLET` (enforced fail-closed at boot).
4. **Dry-Run & Fail-Closed Defaults:** `NAMI_DRY_RUN=true`, `NAMI_EXECUTION_ENABLED=false`, and `NAMI_FAIL_MODE=closed` by default. Any Tereno verdict other than `allow` aborts financial execution.
5. **Local-Only Console:** The telemetry & kill-switch dashboard binds exclusively to `127.0.0.1` and never exposes keys or secrets over HTTP.
6. **Filesystem Kill Switch:** Running `nami halt` (or `touch ~/.nami/KILL`) immediately halts all paid calls, watcher ticks, and execution adapters.

## Reporting a Vulnerability

Do **not** open a public GitHub issue for security vulnerabilities. Report privately to **`ops@tereno.xyz`** with reproduction steps and affected package versions.
