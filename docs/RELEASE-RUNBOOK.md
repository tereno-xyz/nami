# NAMI — Release & Launch Runbook

> One short command per block for clean terminal copy-paste.

## 1. Pre-Release Verification

```bash
cd ~/Documentos/projetos/nami
```
```bash
pnpm run check
```

### Full motion (Godot companion)

The console's Full motion level loads the Godot web export from `packages/dashboard/assets/companion-web/` (git-ignored build output). Without it, the console falls back to the canvas rig (Light) on its own. To ship Full motion in a release, export it before packing:

```bash
apps/companion/export-web.sh   # Godot 4.3 + web_nothreads_release template; adds ~12 MB gzip to the dashboard package
```

The CI release workflow does not run this step yet.

## 2. Commit & GitHub Push (`tereno-xyz/nami`)

```bash
git status
```
```bash
git push origin main
```

## 3. Publish Packages to npm (Topological Order)

**Automated path (preferred):** push the tag (`git tag -a v0.2.0 -m "Release v0.2.0" && git push origin v0.2.0`). `.github/workflows/release.yml` checks that the tag matches `packages/cli/package.json`, runs `pnpm run check`, publishes every package version not yet on npm (in the order below, with provenance), then sends `repository_dispatch` `nami-release` to NAMI Cloud, which bumps `@tereno/nami`, tests, and pushes `main` so Railway redeploys. Needs repo secrets `NPM_TOKEN` and `NAMI_CLOUD_DISPATCH_TOKEN` (optional variable `NAMI_CLOUD_REPO`).

**Manual path:** ensure you are logged into npm (`npm whoami`) with publish access to `@tereno`. Always publish via `pnpm` (so `workspace:*` resolves cleanly) in dependency order:

```bash
pnpm --filter @tereno/nami-economics publish --access public
```
```bash
pnpm --filter @tereno/nami-tereno-bridge publish --access public
```
```bash
pnpm --filter @tereno/nami-core publish --access public
```
```bash
pnpm --filter @tereno/nami-markets publish --access public
```
```bash
pnpm --filter @tereno/nami-social publish --access public
```
```bash
pnpm --filter @tereno/nami-dashboard publish --access public
```
```bash
pnpm --filter @tereno/nami publish --access public
```

Verify global zero-install CLI execution and tag the release after npm propagation:

```bash
npx -y @tereno/nami@latest --version && npx -y @tereno/nami@latest --help
```
```bash
git tag -a v0.2.0 -m "Release v0.2.0" && git push origin v0.2.0
```

## 4. Tereno Telemetry & Metric Hygiene

In `~/Documentos/projetos/tereno`:

1. Ensure `?via=nami` attribution (`src/lib/skill-attribution.ts` + `src/components/admin/SkillChannelPanel.tsx`) is deployed.
2. **CRITICAL (`AGENTS.md` §3 / `THESIS.md`):** Add the EVM address of any official Tereno-operated NAMI demo/social-alert instance to `INTERNAL_AGENT_WALLETS` in Vercel Production env vars so internal dogfooding never contaminates external adoption metrics.
3. Keep `NEWS` in `tereno/src/lib/client-updates.ts` and `/docs/nami` synced with the latest Base-first NAMI release.

## 5. Distribution & Proof Sequence (Base-First)

1. **Public Base Trap Proof Stream:** Run a read-only public NAMI instance publishing real Base `block`/`review` risk flags (with clickable Tereno receipts and 1-line `npx @tereno/nami audit base 0x... --free-trial` reproduction) to X, Discord, Telegram, and Nostr.
2. **Ecosystem & MCP Directories:** List Tereno + NAMI in x402/Base showcases, Glama/Smithery/PulseMCP, and ElizaOS community showcases.
3. **1-on-1 Base Bot Builders (5–10 devs):** Provide free Tereno prepaid test credits to indie Base bot builders to integrate pre-action checks (`token.launch.guard` / `contract.guard`) and measure D7 retention + cross-wallet cache reuse.
4. **Weekly Launch Hunt Recap:** Publish real weekly Base Launch Hunt trap catches and invite builders to join at `$0 USDC` using `npx @tereno/nami companion` + session `$0 auto-work`.
