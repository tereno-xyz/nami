# NAMI — Notice and Disclaimer

**Version 2026-11-28.2.** NAMI shows this notice on first run (and whenever its version changes) and records your acceptance locally in `~/.nami/consent.json`. Checks, practice orders and quest submissions across both the local console and the CLI stay disabled until you accept it.

## NAMI is a tool, not an adviser

NAMI is open-source software that you install and run on your own computer. It is not a broker, exchange, bookmaker, investment adviser, securities analyst or fiduciary, and it is not operated on your behalf by Tereno or by the NAMI contributors.

Nothing NAMI shows — check results, "no red flags", "caution flags" or "risk flags" labels, chat answers, market data, charts or suggested network jobs — is investment, financial, legal or tax advice. It is not a recommendation to buy, sell, hold or bet on anything.

## Checks can be wrong

Tereno checks are automated and bounded. They can miss risks, rely on data that is incomplete or out of date, and change after you read them. A result with no red flags is not a guarantee that a token, contract or market is safe. Always read the limitations shown with each result.

## You decide, and you are responsible

- By default, every check that spends money, every quest submission signed with your work wallet and every practice order requires your explicit approval (in NAMI's window, via chat approval queue, or via CLI confirmation).
- After accepting this notice, you may optionally enable **session autonomy** in Settings or Work so NAMI can auto-submit `$0` Base `byo_compute` quests and/or auto-run micro-checks up to `$0.05` within your daily spending cap (resets on restart; practice orders always require approval).
- You are solely responsible for what you approve or pre-authorize and for any loss that follows.
- Spending is capped by limits you set, which are clamped to hard ceilings in the code. A kill switch stops everything.

## Practice only

This version does not place real orders on any exchange or prediction market. Practice ("paper") orders are simulated with live prices and never signed. Practice results do not predict real results.

## Prediction markets are off by default

Prediction markets (Polymarket and Kalshi) are **disabled by default** across every layer of NAMI (local server, market feeds, quests, chat, character prompt, CLI, and UI) because they are restricted or prohibited in many jurisdictions.

They remain closed unless you explicitly opt in by setting `NAMI_ENABLE_PREDICTION_MARKETS=true` in `~/.nami/.env`, which you may only do if using those venues is legal where you live.

## Your country's rules

Crypto trading, certain tokens, prediction markets and betting are restricted or prohibited in many jurisdictions (including, at the time of writing, unlicensed betting platforms in Brazil and restrictions on prediction markets for U.S. persons). You must only use NAMI and any venue where doing so is legal for you. NAMI will not help anyone get around geoblocks, KYC or eligibility rules.

You must be at least 18 years old, or the age of majority where you live.

## Your data

Keys, wallet, ledger, approvals and practice history stay on your computer. Keys are stored in `~/.nami/.env` with owner-only permissions and are never sent to the AI model. Requests you make to Tereno, Base RPC providers, market data providers or the AI provider you choose are subject to their own terms and privacy policies.

## No warranty

NAMI is provided "as is", without warranty of any kind, under the [MIT License](./LICENSE). To the maximum extent permitted by law, the authors and contributors are not liable for any claim, damages or loss arising from its use.
