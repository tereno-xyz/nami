# @tereno-xyz/nami-markets

Pluggable `MarketAdapter` layer for NAMI: `BaseAdapter` (launches, exit/cabal/contract audits, local `byo_compute` bytecode inspection), `BaseGuardedExecutor` (opt-in dry-run swap + ERC-7579 `TerenoGuardHook` proofs), `PolymarketAdapter` (Gamma + geoblock compliance), `KalshiAdapter` (Trade API v2 + cross-venue rule diff), `QuestWorker`, and deduplicated `NamiWatchDaemon`.
