# @tereno-xyz/nami-social

Modular, opt-in social publishing runtime for NAMI supporting **X**, **Farcaster (Neynar)**, and **Discord**.

- **Disabled by default** (`NAMI_SOCIAL_ENABLED=false`).
- Converts verified Tereno `MarketAuditReport` findings into bounded **Shareable Intelligence Artifacts** with freshness, limitations, public receipt URLs, and *"Powered by Tereno"* attribution.
- Enforces daily caps, content-hash duplicate prevention, kill-switch checks, and strict privacy/secret scrubbing.
- Compatible with optional `@elizaos/plugin-twitter@1.2.22` and `@elizaos/plugin-farcaster@1.7.2` connectors while adding zero bloated transitive dependencies.
