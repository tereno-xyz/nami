# Contributing to NAMI

NAMI is an open-source autonomous agent powered by [Tereno](https://www.tereno.xyz).

## Development Setup

```bash
pnpm install
pnpm run check
```

## Monorepo Boundaries (Read Before Opening a PR)

- **`packages/economics`**: Deterministic spending policies, encrypted keystore, crash-safe x402 WAL, ledger, and operator-direct GAIB client. **Must never import `@elizaos/*` or LLM SDKs.**
- **`packages/tereno-bridge`**: Typed bridge over Tereno's public x402 / prepaid / quest / MCP endpoints. Always preserve `?via=nami` and `X-Tereno-Client: nami/<version>`.
- **`packages/core`**: The **only** package allowed to import `@elizaos/core` (currently pinned at `1.7.2`). Never pass private keys or raw secrets into character definitions or providers.
- **`packages/markets`**: Pluggable `MarketAdapter` implementations (`BaseAdapter`, `PolymarketAdapter`, `KalshiAdapter`, `QuestWorker`, `NamiWatchDaemon`).
- **`packages/dashboard`**: Local-only (`127.0.0.1`) HTTP telemetry console.
- **`packages/cli`**: `@tereno-xyz/nami` CLI entrypoint.

## Adding a New Market Adapter

1. Implement `MarketAdapter<TAuditInput>` from `packages/markets/src/types.ts` (`checkEligibility`, `discover`, `audit`).
2. Keep **Read / Research / Audit** completely separate from **Authorized Execution** (which must default to disabled / dry-run and route through `PolicyGuard`).
3. Add deterministic unit tests in `packages/markets/test/` (zero live keys or real funds in CI).
4. Run `pnpm run check` and confirm all packages build, typecheck, and pass tests before submitting your PR.
