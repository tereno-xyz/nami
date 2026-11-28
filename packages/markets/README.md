# @tereno/nami-markets

Pluggable `MarketAdapter` layer for NAMI: `BaseAdapter` (Base token launches, exit/cabal/contract risk checks, local `byo_compute` bytecode inspection), `MarketDataClient`, practice-only `PaperBook`, `BaseGuardedExecutor` (fail-closed dry-run default), `QuestWorker`, and deduplicated `NamiWatchDaemon`.

Optional prediction-market adapters (`PolymarketAdapter`, `KalshiAdapter`) remain **disabled by default** in NAMI (`NAMI_ENABLE_PREDICTION_MARKETS=false`) and are opt-in only where legal.
