# NAMI v0.1.0 — Release & Launch Runbook

> One short command per block for clean terminal copy-paste.

## 1. Pre-Release Verification

```bash
cd ~/Documentos/projetos/nami
```
```bash
pnpm run check
```

## 2. Initial Commit & GitHub Push (`tereno-xyz/nami`)

Create empty public repository `tereno-xyz/nami` on GitHub first (no README/license template), then run:

```bash
cd ~/Documentos/projetos/nami
```
```bash
git add .
```
```bash
git commit -m "feat: NAMI v0.1.0 — native economic agent powered by Tereno"
```
```bash
git remote add origin git@github.com:tereno-xyz/nami.git
```
```bash
git push -u origin main
```

## 3. Publish Packages to npm (Topological Order)

Ensure you are logged into npm (`npm whoami`) with publish access to `@tereno-xyz`. Publish in dependency order:

```bash
pnpm --filter @tereno-xyz/nami-economics publish --access public
```
```bash
pnpm --filter @tereno-xyz/nami-tereno-bridge publish --access public
```
```bash
pnpm --filter @tereno-xyz/nami-core publish --access public
```
```bash
pnpm --filter @tereno-xyz/nami-markets publish --access public
```
```bash
pnpm --filter @tereno-xyz/nami-social publish --access public
```
```bash
pnpm --filter @tereno-xyz/nami-dashboard publish --access public
```
```bash
pnpm --filter @tereno-xyz/nami publish --access public
```

Verify global zero-install CLI execution after npm propagation:

```bash
npx -y @tereno-xyz/nami@0.1.0 --help
```

## 4. Deploy Tereno `?via=nami` Telemetry & Metric Hygiene

In `~/Documentos/projetos/tereno`:

1. Deploy the `?via=nami` attribution patch (`src/lib/skill-attribution.ts` + `src/components/admin/SkillChannelPanel.tsx`).
2. **CRITICAL (`AGENTS.md` §3 / `THESIS.md`):** Add the EVM address of any official Tereno-operated NAMI demo/social-alert instance to `INTERNAL_AGENT_WALLETS` in Vercel Production env vars so internal dogfooding never contaminates the 20-agent organic expansion gate.
3. Add a `NEWS` entry at the top of `tereno/src/lib/client-updates.ts` announcing `github.com/tereno-xyz/nami` (`npx @tereno-xyz/nami init`) so existing MCP, skill, and `plugin-tereno` users hear about NAMI without any package update.

## 5. Beta & Co-Marketing Launch Sequence

1. **Private Beta (5–10 external Base/Polymarket/Kalshi devs):** Measure `init` → first audit completion rate and time-to-first-value (<90s).
2. **Kalshi Builders / KalshiEco Submission:** Reference `tereno-xyz/nami` alongside `docs/KALSHI-BUILDERS-APPLICATION.md` as the flagship open-source Kalshi + Cross-Venue Rule-Audit Agent.
3. **GAIB Token Kiosk Co-Marketing:** Share `nami init --provider gaib-kiosk` during the Hung Cheng partnership call ("Zero-Credit-Card Base Agent" using 1 Base USDC wallet for GAIB + Tereno).
4. **Public Proof Receipts:** Share real Base launch traps & Kalshi/Polymarket rule divergences caught by NAMI with clickable Tereno receipts and the 1-line local reproduction command.
