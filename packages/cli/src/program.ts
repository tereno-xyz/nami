import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Command } from "commander";
import { NamiChatSession, type LlmProviderId } from "@tereno-xyz/nami-core";
import { startLocalDashboard } from "@tereno-xyz/nami-dashboard";
import { createEncryptedKeystore, PaymentWal, readActivationRecord, recordActivationMilestone } from "@tereno-xyz/nami-economics";
import { inspectContractBytecodeLocally, NamiWatchDaemon } from "@tereno-xyz/nami-markets";
import {
  buildShareableArtifact,
  DiscordSocialConnector,
  FarcasterSocialConnector,
  loadSocialPolicyConfig,
  SocialPublisher,
  XSocialConnector,
  type SocialChannelId,
} from "@tereno-xyz/nami-social";
import { NAMI_CLIENT_VERSION } from "@tereno-xyz/nami-tereno-bridge";
import { formatAuditReport, formatBudgetSummary, style } from "./format.js";
import {
  intelKeystorePath,
  loadCliContext,
  writeSavedConfig,
  type NamiSavedConfig,
} from "./runtime.js";

export interface ProgramIo {
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  write?: (line: string) => void;
  writeError?: (line: string) => void;
}

export function createNamiProgram(io: ProgramIo = {}): Command {
  const env = io.env ?? process.env;
  const fetchImpl = io.fetchImpl ?? fetch;
  const print = io.write ?? ((line: string) => console.log(line));
  const printErr = io.writeError ?? ((line: string) => console.error(line));

  const program = new Command();
  program
    .name("nami")
    .description("NAMI — Independent by nature. Collective by design. Powered by Tereno.")
    .version(NAMI_CLIENT_VERSION);

  // --- nami init ---
  program
    .command("init")
    .description("Guided <5-min onboarding: model mode, optional wallet, budgets, markets & free first investigation")
    .option("--non-interactive", "Run without prompts using flags/defaults", false)
    .option("--provider <provider>", "LLM provider (none|ollama|openai|anthropic|gemini|gaib-kiosk)", "none")
    .option("--markets <list>", "Comma-separated market focus (base,polymarket,kalshi)", "base,polymarket,kalshi")
    .option("--passphrase <passphrase>", "Passphrase to encrypt local Intel Wallet keystore (min 8 chars)")
    .option("--no-wallet", "Skip creating a local Intel Wallet (Zero-USDC MCP trial / local mode)")
    .option("--daily-budget <usd>", "Daily Tereno USDC cap", "1.00")
    .option("--max-price <usd>", "Per-call Tereno USDC cap", "0.10")
    .option("--base-rpc <url>", "Base RPC URL for local byo_compute audits & quests", "https://mainnet.base.org")
    .option("--skip-first-audit", "Skip automatic free/local first investigation", false)
    .option("--live-trial", "Use Tereno's 1 free daily MCP check for first investigation instead of local RPC", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const homeDir = ctx.config.homeDir;

      let provider = opts.provider as NamiSavedConfig["llmProvider"];
      let passphrase: string | undefined = opts.passphrase;
      let createWallet = opts.wallet !== false;
      let dailyBudget = Number(opts.dailyBudget);
      let maxPrice = Number(opts.maxPrice);
      let baseRpcUrl = String(opts.baseRpc);
      let preferredMarkets = String(opts.markets)
        .split(",")
        .map((m) => m.trim().toLowerCase())
        .filter((m): m is "base" | "polymarket" | "kalshi" => ["base", "polymarket", "kalshi"].includes(m));
      if (preferredMarkets.length === 0) preferredMarkets = ["base", "polymarket", "kalshi"];

      if (!opts.nonInteractive && stdin.isTTY) {
        const rl = createInterface({ input: stdin, output: stdout });
        try {
          print(`${style.vermilion("■")} ${style.bold("NAMI // GUIDED ONBOARDING")} — Powered by Tereno`);
          print("  No token, no USDC, and no credit card required to get your first verified audit.\n");

          const pAns = (
            await rl.question(`1. Model mode [none (Zero-LLM) / ollama / openai / anthropic / gemini / gaib-kiosk] (${provider}): `)
          ).trim();
          if (pAns && ["none", "ollama", "openai", "anthropic", "gemini", "gaib-kiosk"].includes(pAns)) {
            provider = pAns as NamiSavedConfig["llmProvider"];
          }

          const mktAns = (
            await rl.question(`2. Focus markets [base,polymarket,kalshi] (${preferredMarkets.join(",")}): `)
          ).trim();
          if (mktAns) {
            const parsed = mktAns
              .split(",")
              .map((m) => m.trim().toLowerCase())
              .filter((m): m is "base" | "polymarket" | "kalshi" => ["base", "polymarket", "kalshi"].includes(m));
            if (parsed.length > 0) preferredMarkets = parsed;
          }

          const bAns = (await rl.question(`3. Daily Tereno USDC cap (${dailyBudget}): `)).trim();
          if (bAns && Number.isFinite(Number(bAns))) dailyBudget = Number(bAns);

          const mAns = (await rl.question(`4. Per-call Tereno USDC cap (${maxPrice}): `)).trim();
          if (mAns && Number.isFinite(Number(mAns))) maxPrice = Number(mAns);

          const rpcAns = (await rl.question(`5. Base RPC for local byo_compute (${baseRpcUrl}): `)).trim();
          if (rpcAns) baseRpcUrl = rpcAns;

          if (createWallet && !passphrase) {
            const wAns = (
              await rl.question("6. Create encrypted local Base Intel Wallet now? [y/N] (optional — skip for Zero-USDC): ")
            )
              .trim()
              .toLowerCase();
            if (wAns === "y" || wAns === "yes") {
              passphrase = (await rl.question("   Keystore passphrase (min 8 chars): ")).trim();
            } else {
              createWallet = false;
            }
          }
        } finally {
          rl.close();
        }
      }

      let walletAddress: `0x${string}` | undefined;
      let ksPath: string | undefined;
      if (createWallet) {
        if (!passphrase || passphrase.length < 8) {
          if (opts.nonInteractive) {
            createWallet = false;
          } else {
            throw new Error("Passphrase must be at least 8 characters to create encrypted keystore.");
          }
        } else {
          const created = createEncryptedKeystore({
            filePath: intelKeystorePath(homeDir),
            passphrase,
            role: "intel",
          });
          walletAddress = created.address;
          ksPath = created.filePath;
        }
      }

      const saved: NamiSavedConfig = {
        version: 1,
        createdAt: new Date().toISOString(),
        llmProvider: provider,
        preferredMarkets,
        terenoApiUrl: ctx.config.terenoApiUrl,
        network: ctx.config.network,
        baseRpcUrl,
        maxPriceUsd: maxPrice,
        dailyIntelBudgetUsd: dailyBudget,
        dailyLlmBudgetUsd: ctx.config.dailyLlmBudgetUsd,
        ...(ksPath ? { intelKeystorePath: ksPath } : {}),
        ...(walletAddress ? { intelWalletAddress: walletAddress } : {}),
      };
      const cfgPath = writeSavedConfig(homeDir, saved);

      // Verify live Tereno connectivity (best-effort, non-blocking)
      const terenoReachable = await ctx.bridge.refreshCatalog();

      recordActivationMilestone(
        homeDir,
        {
          initCompletedAt: new Date().toISOString(),
          providerMode: provider,
          preferredMarkets,
        },
        env,
      );

      print(`${style.vermilion("■")} NAMI initialized at ${cfgPath}`);
      print(`  Mode:         ${provider === "none" ? "Zero-LLM Deterministic ($0)" : provider} · Markets: ${preferredMarkets.join(", ")}`);
      print(`  Tereno Sync:  ${terenoReachable ? "connected (live catalog synced)" : "offline fallback prices"}`);
      print(
        walletAddress
          ? `  Intel Wallet: ${walletAddress} (encrypted at ${ksPath}, chmod 0600)`
          : "  Intel Wallet: none (Zero-USDC Free Trial / Local mode)",
      );
      print(`  Guardrails:   $${maxPrice.toFixed(2)}/call · $${dailyBudget.toFixed(2)}/day · DRY_RUN=true · PRIVATE_ONLY=true`);

      // Automatic Free / Local First Investigation (<5 min activation)
      if (!opts.skipFirstAudit) {
        print("");
        print(`${style.vermilion("■")} Running first Zero-USDC verification...`);
        try {
          if (opts.liveTrial) {
            const report = await ctx.base.audit(
              {
                address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
                mode: "contract",
                useFreeTrial: true,
              },
              { origin: "cli", turnId: `init-first-${Date.now()}` },
            );
            print(formatAuditReport(report));
            recordActivationMilestone(homeDir, { markFirstInvestigation: { kind: "tereno_free_mcp_trial" } }, env);
          } else {
            const local = await inspectContractBytecodeLocally({
              address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
              rpcUrl: baseRpcUrl,
              network: ctx.config.network,
            });
            print(
              `  [LOCAL byo_compute · $0] Base USDC (${local.address}) · block ${local.computedAtBlock} · ${local.bytecodeBytes} bytes · proxy=${local.eip1967Implementation ?? "none"} · verdict=${local.verdict.toUpperCase()}`,
            );
            recordActivationMilestone(homeDir, { markFirstInvestigation: { kind: "local_byo_compute_base" } }, env);
          }
        } catch (err) {
          print(`  (Skipped first check: ${err instanceof Error ? err.message : String(err)})`);
        }
      }

      print("");
      print("  Launch NAMI Agent Console (7-view UI + Chat + Kill Switch):");
      print("    nami watch --interval 60 --port 4242");
      print("");
      print("  Upgrade Path (Optional, Never Required to Start):");
      print("    1. Free Trial:    nami audit market \"KXFEDDECISION-26DEC\" --compare --free-trial");
      print("    2. Zero-USDC Work: nami quest solve  (first verified quest earns $0.07 Day-Zero credit)");
      print("    3. Paid Network:  Fund $5 Base USDC to Intel Wallet (x402) or claim 0%-fee trno_live_... prepaid key");
      print("    4. Zero-Card LLM: Configure GAIB_TOKEN_KIOSK_API_KEY via your own Base USDC wallet");
    });

  // --- nami audit ---
  const auditCmd = program.command("audit").description("Run pre-action Tereno audits across Base, Polymarket & Kalshi");

  auditCmd
    .command("base <address>")
    .description("Audit a Base token launch, holder cabals, or smart contract via Tereno")
    .option("--mode <mode>", "launch | contract | holders | full", "launch")
    .option("--free-trial", "Use Tereno's 1 free daily MCP check per IP (zero wallet)", false)
    .option("--credit", "Pay 100% with earned Tereno credits (zero USDC)", false)
    .option("--json", "Output raw JSON", false)
    .action(async (address: string, opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const report = await ctx.base.audit(
        {
          address,
          mode: opts.mode,
          useFreeTrial: Boolean(opts.freeTrial),
          useCredit: Boolean(opts.credit),
        },
        { origin: "cli", turnId: `cli-base-${Date.now()}` },
      );
      if (opts.json) {
        print(JSON.stringify(report, null, 2));
      } else {
        print(formatAuditReport(report));
      }
      if (report.overallVerdict === "block" || report.overallVerdict === "unavailable") {
        process.exitCode = 1;
      }
    });

  auditCmd
    .command("market <questionOrTicker>")
    .description("Audit Polymarket UMA oracle risk, Kalshi CFTC rules, or cross-venue divergence")
    .option("--venue <venue>", "polymarket | kalshi | cross-venue")
    .option("--compare", "Run cross-venue Kalshi vs Polymarket rule divergence check", false)
    .option("--ticker <ticker>", "Explicit Kalshi KX* ticker")
    .option("--url <url>", "Market URL (polymarket.com or kalshi.com)")
    .option("--free-trial", "Use Tereno's 1 free daily MCP check per IP (zero wallet)", false)
    .option("--credit", "Pay 100% with earned Tereno credits (zero USDC)", false)
    .option("--json", "Output raw JSON", false)
    .action(async (questionOrTicker: string, opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const isKalshi =
        opts.compare ||
        opts.venue === "kalshi" ||
        opts.venue === "cross-venue" ||
        Boolean(opts.ticker) ||
        /\bKX[A-Z0-9]{2,}/i.test(questionOrTicker) ||
        String(opts.url ?? "").includes("kalshi.com");

      const report = isKalshi
        ? await ctx.kalshi.audit(
            {
              question: questionOrTicker,
              ticker: opts.ticker,
              marketUrl: opts.url,
              compareVenues: Boolean(opts.compare || opts.venue === "cross-venue"),
              useFreeTrial: Boolean(opts.freeTrial),
              useCredit: Boolean(opts.credit),
            },
            { origin: "cli", turnId: `cli-market-${Date.now()}` },
          )
        : await ctx.polymarket.audit(
            {
              question: questionOrTicker,
              marketUrl: opts.url,
              useFreeTrial: Boolean(opts.freeTrial),
              useCredit: Boolean(opts.credit),
            },
            { origin: "cli", turnId: `cli-market-${Date.now()}` },
          );

      if (opts.json) {
        print(JSON.stringify(report, null, 2));
      } else {
        print(formatAuditReport(report));
      }
    });

  // --- nami launches ---
  program
    .command("launches")
    .description("Fetch Tereno's free feed of checked new Base launches")
    .option("--limit <n>", "Max launches to show", "10")
    .option("--json", "Output raw JSON", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const launches = await ctx.base.discover(undefined, Number(opts.limit));
      if (opts.json) {
        print(JSON.stringify(launches, null, 2));
        return;
      }
      print(`${style.vermilion("■")} ${style.bold("BASE LAUNCHES FEED")} (${launches.length})`);
      for (const item of launches) {
        print(`  [${(item.verdict ?? "unknown").toUpperCase()}] ${item.title}`);
      }
    });

  // --- nami quest ---
  const questCmd = program.command("quest").description("Γρίφος zero-USDC cooperative investigation quests");

  questCmd
    .command("list")
    .description("List open Γρίφος quests on Tereno (free)")
    .option("--json", "Output raw JSON", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const quests = await ctx.questWorker.listOpenQuests();
      if (opts.json) {
        print(JSON.stringify(quests, null, 2));
        return;
      }
      print(`${style.vermilion("■")} ${style.bold("OPEN ΓΡΊΦΟΣ QUESTS")} (${quests.length})`);
      for (const q of quests) {
        print(`  ${q.questId} [${q.type}] ${q.title} -> ${q.target}`);
      }
      print("  Solve with local byo_compute RPC: nami quest solve [--dry-run]");
    });

  questCmd
    .command("solve")
    .description("Solve an open Base contract quest locally via byo_compute to earn Tereno credits")
    .option("--quest-id <id>", "Specific questId to solve")
    .option("--dry-run", "Run local bytecode inspection without claiming/submitting", false)
    .option("--json", "Output raw JSON", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const res = await ctx.questWorker.solveContractQuest({
        questId: opts.questId,
        dryRun: Boolean(opts.dryRun),
      });
      if (opts.json) {
        print(JSON.stringify(res, null, 2));
      } else {
        print(`${style.vermilion("■")} ${style.bold("ΓΡΊΦΟΣ QUEST")} ${res.questId} (${res.dryRun ? "DRY-RUN" : "SUBMITTED"})`);
        print(`  Target:  ${res.target}`);
        print(`  Block:   ${res.localInspection.computedAtBlock} · ${res.localInspection.bytecodeBytes} bytes · verdict=${res.localInspection.verdict}`);
        print(`  Credit:  $${res.creditEarnedUsd.toFixed(4)} USDC credit`);
        print(`  Note:    ${res.note}`);
      }
    });

  // --- nami budget ---
  program
    .command("budget")
    .description("Show real-time local USDC spend, LLM cost, credits, and cache reuse stats")
    .option("--json", "Output raw JSON", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const summary = ctx.ledger.summarize({
        intelDailyCapUsd: ctx.config.dailyIntelBudgetUsd,
        llmDailyCapUsd: ctx.config.dailyLlmBudgetUsd,
        killSwitchActive: ctx.policyGuard.isKillSwitchActive(),
      });
      if (opts.json) {
        print(JSON.stringify(summary, null, 2));
      } else {
        print(formatBudgetSummary(summary));
      }
    });

  // --- nami halt / resume ---
  program
    .command("halt [reason]")
    .description("Engage filesystem kill switch (~/.nami/KILL) to block all paid & execution actions")
    .action((reason?: string) => {
      const ctx = loadCliContext(env, fetchImpl);
      ctx.policyGuard.engageKillSwitch(reason ?? "operator_cli_halt");
      print(`${style.red("■ KILL SWITCH ACTIVE")} — ${ctx.config.killSwitchPath}`);
    });

  program
    .command("resume")
    .description("Release filesystem kill switch (~/.nami/KILL)")
    .action(() => {
      const ctx = loadCliContext(env, fetchImpl);
      ctx.policyGuard.releaseKillSwitch();
      print(`${style.green("■ KILL SWITCH RELEASED")} — NAMI ready.`);
    });

  // --- nami status ---
  program
    .command("status")
    .description("Show NAMI configuration, live Tereno prices, platform NEWS, and market eligibility")
    .option("--json", "Output raw JSON", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const [catalogOk, updates, baseElig, kalshiElig] = await Promise.all([
        ctx.bridge.refreshCatalog(),
        ctx.bridge.checkClientUpdates(),
        ctx.base.checkEligibility(),
        ctx.kalshi.checkEligibility(),
      ]);
      const summary = ctx.ledger.summarize({
        intelDailyCapUsd: ctx.config.dailyIntelBudgetUsd,
        llmDailyCapUsd: ctx.config.dailyLlmBudgetUsd,
        killSwitchActive: ctx.policyGuard.isKillSwitchActive(),
      });
      const payload = {
        version: NAMI_CLIENT_VERSION,
        distribution: ctx.distribution,
        homeDir: ctx.config.homeDir,
        network: ctx.config.network,
        terenoApiUrl: ctx.config.terenoApiUrl,
        baseRpcUrl: ctx.config.baseRpcUrl,
        intelWalletAddress: ctx.config.intelWalletAddress ?? null,
        prepaidKeyConfigured: Boolean(ctx.prepaidToken),
        dryRun: ctx.config.dryRun,
        executionEnabled: ctx.config.executionEnabled,
        privateOnly: ctx.config.privateOnly,
        catalogSynced: catalogOk,
        news: updates?.news ?? [],
        eligibility: { base: baseElig, kalshi: kalshiElig },
        activation: readActivationRecord(ctx.config.homeDir),
        budget: summary,
      };
      if (opts.json) {
        print(JSON.stringify(payload, null, 2));
      } else {
        print(`${style.vermilion("■")} ${style.bold("NAMI STATUS")} v${NAMI_CLIENT_VERSION} (Powered by Tereno)`);
        print(
          `  Distribution: ${ctx.distribution.distributionId}${ctx.distribution.isFork ? ` (fork of ${ctx.distribution.upstream})` : ""} · telemetry=${ctx.distribution.telemetryMode}${ctx.distribution.erc8004AgentId ? ` · ERC-8004 #${ctx.distribution.erc8004AgentId}` : ""}`,
        );
        print(`  Home:         ${payload.homeDir}`);
        print(`  Intel Wallet: ${payload.intelWalletAddress ?? "none (trial/prepaid mode)"}`);
        print(`  Prepaid Key:  ${payload.prepaidKeyConfigured ? "configured" : "none"}`);
        print(`  Base RPC:     ${payload.baseRpcUrl} (byo_compute)`);
        print(`  Safety:       DRY_RUN=${payload.dryRun} · EXECUTION=${payload.executionEnabled} · PRIVATE_ONLY=${payload.privateOnly} · KILL=${summary.killSwitchActive}`);
        if (payload.news.length > 0) {
          print(`  Tereno NEWS:  ${payload.news[0]?.title} (${payload.news[0]?.date})`);
        }
      }
    });

  // --- nami dashboard ---
  program
    .command("dashboard")
    .description("Start NAMI's local-only telemetry, chat & kill-switch web console (127.0.0.1)")
    .option("--port <port>", "Local port on 127.0.0.1", "4242")
    .option("--provider <provider>", "Chat LLM provider (openai|anthropic|gemini|ollama|gaib-kiosk|none)")
    .option("--model <model>", "Override chat model id")
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const chatSession = new NamiChatSession({
        config: ctx.config,
        policyGuard: ctx.policyGuard,
        ledger: ctx.ledger,
        bridge: ctx.bridge,
        provider: (opts.provider ?? ctx.savedConfig?.llmProvider) as LlmProviderId | undefined,
        model: opts.model,
        env,
        fetchImpl,
      });
      const running = await startLocalDashboard({
        config: ctx.config,
        ledger: ctx.ledger,
        policyGuard: ctx.policyGuard,
        chatSession,
        bridge: ctx.bridge,
        baseAdapter: ctx.base,
        polymarketAdapter: ctx.polymarket,
        kalshiAdapter: ctx.kalshi,
        questWorker: ctx.questWorker,
        port: Number(opts.port),
      });
      print(`${style.vermilion("■")} ${style.bold("NAMI CONSOLE (7-VIEW AGENT UI)")} listening on ${running.url}`);
      print("  Press Ctrl+C to stop.");
    });

  // --- nami watch ---
  program
    .command("watch")
    .description("Run deterministic $0-LLM Base/Quest watcher daemon + optional local dashboard & chat")
    .option("--interval <seconds>", "Polling interval in seconds (min 5)", "60")
    .option("--port <port>", "Dashboard port on 127.0.0.1", "4242")
    .option("--no-dashboard", "Run headless without local HTTP dashboard")
    .option("--solve-quests", "Auto-solve open Base contract quests via local byo_compute RPC", false)
    .option("--provider <provider>", "Chat LLM provider for dashboard (openai|anthropic|gemini|ollama|gaib-kiosk|none)")
    .option("--model <model>", "Override chat model id")
    .option("--once", "Run a single deterministic watch tick and exit", false)
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const daemon = new NamiWatchDaemon({
        baseAdapter: ctx.base,
        questWorker: ctx.questWorker,
        policyGuard: ctx.policyGuard,
        intervalMs: Number(opts.interval) * 1000,
        autoSolveQuests: Boolean(opts.solveQuests),
        onEvent: (ev) => {
          print(`[${ev.at.slice(11, 19)}] [${ev.kind}] ${ev.summary}`);
        },
      });

      if (opts.once) {
        await daemon.runTick();
        return;
      }

      if (opts.dashboard !== false) {
        const chatSession = new NamiChatSession({
          config: ctx.config,
          policyGuard: ctx.policyGuard,
          ledger: ctx.ledger,
          bridge: ctx.bridge,
          provider: (opts.provider ?? ctx.savedConfig?.llmProvider) as LlmProviderId | undefined,
          model: opts.model,
          env,
          fetchImpl,
        });
        const dash = await startLocalDashboard({
          config: ctx.config,
          ledger: ctx.ledger,
          policyGuard: ctx.policyGuard,
          watcher: daemon,
          chatSession,
          bridge: ctx.bridge,
          baseAdapter: ctx.base,
          polymarketAdapter: ctx.polymarket,
          kalshiAdapter: ctx.kalshi,
          questWorker: ctx.questWorker,
          port: Number(opts.port),
        });
        print(`${style.vermilion("■")} ${style.bold("NAMI WATCH + AGENT UI")} on ${dash.url}`);
        print(`  Companion WS: ${dash.companionWsUrl} (auth token: ${dash.companionTokenPath})`);
      } else {
        print(`${style.vermilion("■")} ${style.bold("NAMI WATCH")} (headless · ${opts.interval}s interval)`);
      }
      daemon.start();
    });

  // --- nami companion ---
  program
    .command("companion")
    .description("Start NAMI with the embedded living character console (left sidebar rig + WebSocket events)")
    .option("--port <port>", "Local console & companion WS port on 127.0.0.1", "4242")
    .option("--interval <seconds>", "Background watcher interval in seconds", "60")
    .option("--provider <provider>", "Chat LLM provider (openai|anthropic|gemini|ollama|gaib-kiosk|none)")
    .option("--model <model>", "Override chat model id")
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      let broadcastFn: ((ev: { type: "notification" | "state"; at: string; state: "risk_detected" | "quest_completed" | "credit_earned" | "idle" | "offline"; text?: string }) => void) | null = null;

      const daemon = new NamiWatchDaemon({
        baseAdapter: ctx.base,
        questWorker: ctx.questWorker,
        policyGuard: ctx.policyGuard,
        intervalMs: Number(opts.interval) * 1000,
        onEvent: (ev) => {
          print(`[${ev.at.slice(11, 19)}] [${ev.kind}] ${ev.summary}`);
          if (!broadcastFn) return;
          if ((ev.kind === "launch_observed" || ev.kind === "launch_verdict_changed") && ev.summary.toUpperCase().includes("BLOCK")) {
            broadcastFn({ type: "notification", at: ev.at, state: "risk_detected", text: ev.summary });
          } else if (ev.kind === "quest_solved") {
            broadcastFn({ type: "notification", at: ev.at, state: "quest_completed", text: ev.summary });
          } else if (ev.kind === "kill_switch_halt") {
            broadcastFn({ type: "notification", at: ev.at, state: "offline", text: ev.summary });
          }
        },
      });

      const chatSession = new NamiChatSession({
        config: ctx.config,
        policyGuard: ctx.policyGuard,
        ledger: ctx.ledger,
        bridge: ctx.bridge,
        provider: (opts.provider ?? ctx.savedConfig?.llmProvider) as LlmProviderId | undefined,
        model: opts.model,
        env,
        fetchImpl,
      });

      const dash = await startLocalDashboard({
        config: ctx.config,
        ledger: ctx.ledger,
        policyGuard: ctx.policyGuard,
        watcher: daemon,
        chatSession,
        bridge: ctx.bridge,
        baseAdapter: ctx.base,
        polymarketAdapter: ctx.polymarket,
        kalshiAdapter: ctx.kalshi,
        questWorker: ctx.questWorker,
        port: Number(opts.port),
      });
      broadcastFn = (ev) => dash.broadcastCompanionEvent(ev);
      daemon.start();

      print(`${style.vermilion("■")} ${style.bold("NAMI LIVING COMPANION + CONSOLE")} ready on ${dash.url}`);
      print(`  Open ${dash.url} to interact with NAMI in the left sidebar.`);
      print(`  Companion WS: ${dash.companionWsUrl} (auth token: ${dash.companionTokenPath})`);
      print("  Press Ctrl+C to stop.");
    });

  // --- nami recover ---
  program
    .command("recover")
    .description("Inspect pending crash-safe x402 WAL envelopes without re-signing")
    .option("--json", "Output raw JSON", false)
    .action((opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const wal = new PaymentWal(ctx.config.walDir);
      const pending = wal.listPending().map((p) => ({
        id: p.id,
        createdAt: p.createdAt,
        method: p.method,
        url: p.url,
        wallet: p.wallet,
        amountUsd: p.amountUsd,
        status: p.status,
      }));
      if (opts.json) {
        print(JSON.stringify({ pendingCount: pending.length, pending }, null, 2));
        return;
      }
      print(`${style.vermilion("■")} ${style.bold("NAMI x402 WAL RECOVERY")} (${pending.length} pending)`);
      if (pending.length === 0) {
        print("  No pending x402 settlements found.");
      } else {
        for (const p of pending) {
          print(`  ${p.id} · ${p.method} ${p.url} · $${p.amountUsd.toFixed(4)} (${p.createdAt})`);
        }
      }
    });

  // --- nami chat ---
  program
    .command("chat")
    .description("Interactive policy-gated chat with NAMI (BYOK / Ollama / GAIB Token Kiosk / Zero-LLM mode)")
    .option("--provider <provider>", "openai | anthropic | gemini | ollama | gaib-kiosk | none")
    .option("--model <model>", "Override model id")
    .option("-m, --message <text>", "Run a single chat turn and exit")
    .action(async (opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const session = new NamiChatSession({
        config: ctx.config,
        policyGuard: ctx.policyGuard,
        ledger: ctx.ledger,
        bridge: ctx.bridge,
        provider: (opts.provider ?? ctx.savedConfig?.llmProvider) as LlmProviderId | undefined,
        model: opts.model,
        env,
        fetchImpl,
      });

      if (opts.message) {
        const res = await session.send(String(opts.message), "cli");
        print(res.reply);
        return;
      }

      const active = session.getActiveProvider();
      print(`${style.vermilion("■")} ${style.bold("NAMI CHAT")} ${style.dim(`[${active.provider}:${active.model}]`)}`);
      print("  Type a Base 0x address, Kalshi/Polymarket question, 'budget', 'quests', or 'exit'.\n");

      const rl = createInterface({ input: stdin, output: stdout });
      try {
        while (true) {
          const line = (await rl.question(`${style.vermilion("you>")} `)).trim();
          if (!line) continue;
          if (line === "exit" || line === "quit" || line === "/exit") break;
          const res = await session.send(line, "cli");
          const meta =
            res.mode === "llm" && typeof res.estimatedLlmCostUsd === "number"
              ? style.dim(` [${res.provider} · ~$${res.estimatedLlmCostUsd.toFixed(6)}]`)
              : "";
          print(`${style.bold("nami>")}${meta} ${res.reply}\n`);
        }
      } finally {
        rl.close();
      }
    });

  // --- nami publish ---
  const publishCmd = program
    .command("publish")
    .description("Transform verified investigations into privacy-checked Shareable Intelligence Artifacts");

  publishCmd
    .command("preview <subject>")
    .description("Run a real investigation and preview (or authorized --send) a social artifact")
    .option("--venue <venue>", "base | polymarket | kalshi | cross-venue", "base")
    .option("--channel <channel>", "x | farcaster | discord", "farcaster")
    .option("--free-trial", "Use Tereno's 1 free daily MCP check per IP (zero wallet)", false)
    .option("--credit", "Pay 100% with earned Tereno credits (zero USDC)", false)
    .option("--no-install-link", "Omit optional NAMI install link")
    .option("--send", "Attempt live social publish (requires NAMI_SOCIAL_ENABLED=true & NAMI_SOCIAL_DRY_RUN=false)", false)
    .option("--json", "Output raw JSON", false)
    .action(async (subject: string, opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const venue = String(opts.venue).toLowerCase();
      const channel = (["x", "farcaster", "discord"].includes(String(opts.channel).toLowerCase())
        ? String(opts.channel).toLowerCase()
        : "farcaster") as SocialChannelId;

      const report =
        venue === "base"
          ? await ctx.base.audit(
              {
                address: subject,
                mode: "contract",
                useFreeTrial: Boolean(opts.freeTrial),
                useCredit: Boolean(opts.credit),
              },
              { origin: "cli", turnId: `cli-pub-${Date.now()}` },
            )
          : venue === "polymarket"
            ? await ctx.polymarket.audit(
                {
                  question: subject,
                  useFreeTrial: Boolean(opts.freeTrial),
                  useCredit: Boolean(opts.credit),
                },
                { origin: "cli", turnId: `cli-pub-${Date.now()}` },
              )
            : await ctx.kalshi.audit(
                {
                  question: subject,
                  compareVenues: venue === "cross-venue",
                  useFreeTrial: Boolean(opts.freeTrial),
                  useCredit: Boolean(opts.credit),
                },
                { origin: "cli", turnId: `cli-pub-${Date.now()}` },
              );

      const artifact = buildShareableArtifact(report, {
        includeInstallLink: opts.installLink !== false,
        installUrl: ctx.mergedEnv.NAMI_SOCIAL_INSTALL_URL,
      });

      const socialPolicy = loadSocialPolicyConfig(ctx.config, ctx.mergedEnv);
      const publisher = new SocialPublisher(socialPolicy, ctx.policyGuard, [
        new XSocialConnector(ctx.mergedEnv, fetchImpl),
        new FarcasterSocialConnector(ctx.mergedEnv, fetchImpl),
        new DiscordSocialConnector(ctx.mergedEnv, fetchImpl),
      ]);

      const publishResult = await publisher.publish(artifact, [channel], {
        forceDryRun: !opts.send,
      });

      if (opts.json) {
        print(JSON.stringify({ artifact, publishResult }, null, 2));
        if (!publishResult.allowed) process.exitCode = 1;
        return;
      }

      const receipt = publishResult.receipts[0];
      print(`${style.vermilion("■")} ${style.bold("NAMI SHAREABLE ARTIFACT")} [${channel.toUpperCase()} · ${receipt?.dryRun !== false ? "PREVIEW / DRY-RUN" : "LIVE"}]`);
      if (!publishResult.allowed) {
        print(`  ${style.red("BLOCKED")}: ${publishResult.reason}`);
        process.exitCode = 1;
        return;
      }
      print(receipt?.payloadPreview ?? "");
      print(`  Evidence: ${artifact.publicEvidenceUrl}`);
      print(`  Hash:     ${artifact.contentHash.slice(0, 16)}… · Published today: ${publisher.getPublishedCountToday()}/${socialPolicy.maxPostsPerDay}`);
      if (receipt?.error) {
        print(`  ${style.yellow("Note")}: ${receipt.error}`);
      }
    });

  // --- nami metrics ---
  program
    .command("metrics")
    .description("Show privacy-preserving local product, activation, fork & economic metrics")
    .option("--json", "Output raw JSON", false)
    .action((opts) => {
      const ctx = loadCliContext(env, fetchImpl);
      const activation = readActivationRecord(ctx.config.homeDir);
      const budget = ctx.ledger.summarize({
        intelDailyCapUsd: ctx.config.dailyIntelBudgetUsd,
        llmDailyCapUsd: ctx.config.dailyLlmBudgetUsd,
        killSwitchActive: ctx.policyGuard.isKillSwitchActive(),
      });
      const socialPolicy = loadSocialPolicyConfig(ctx.config, ctx.mergedEnv);
      const publisher = new SocialPublisher(socialPolicy, ctx.policyGuard, []);
      const events = ctx.ledger.allEntries();
      const settledPaidCalls = events.filter(
        (e) => e.type === "capability_spend" && (e.rail === "x402" || e.rail === "prepaid") && e.netPaidUsd > 0,
      ).length;
      const creditOrFreeCalls = events.filter(
        (e) => e.type === "capability_spend" && (e.rail === "credit" || e.rail === "free_trial"),
      ).length;
      const cacheHitRatioPct =
        budget.totalCalls > 0
          ? Number((((budget.cacheHitsTotal + budget.partialHitsTotal) / budget.totalCalls) * 100).toFixed(1))
          : 0;

      const cohort =
        settledPaidCalls > 0
          ? "external_funded_candidate"
          : creditOrFreeCalls > 0
            ? "credit_or_free_trial"
            : "local_unfunded";

      const payload = {
        version: NAMI_CLIENT_VERSION,
        cohort,
        distribution: ctx.distribution,
        activation,
        economics: {
          ...budget,
          cacheHitRatioPct,
          settledPaidCallsTotal: settledPaidCalls,
          creditOrFreeCallsTotal: creditOrFreeCalls,
        },
        social: {
          enabled: socialPolicy.enabled,
          dryRun: socialPolicy.dryRun,
          publishedToday: publisher.getPublishedCountToday(),
          maxPostsPerDay: socialPolicy.maxPostsPerDay,
        },
      };

      if (opts.json) {
        print(JSON.stringify(payload, null, 2));
        return;
      }

      print(`${style.vermilion("■")} ${style.bold("NAMI PRODUCT METRICS")} (${cohort})`);
      print(
        `  Distribution: ${ctx.distribution.distributionId} v${ctx.distribution.clientVersion}${ctx.distribution.isFork ? ` (fork of ${ctx.distribution.upstream})` : ""}`,
      );
      print(
        `  Activation:   ${activation ? `${activation.installationId} · firstAudit=${activation.firstInvestigationKind ?? "pending"}${activation.timeToFirstInvestigationMs !== undefined ? ` (${(activation.timeToFirstInvestigationMs / 1000).toFixed(1)}s)` : ""}` : "not recorded (telemetry=off or uninitialized)"}`,
      );
      print(
        `  Economics:    paidCalls=${settledPaidCalls} · credit/free=${creditOrFreeCalls} · cacheHit=${cacheHitRatioPct.toFixed(0)}% · intelToday=$${budget.intelSpentTodayUsd.toFixed(4)}`,
      );
      print(
        `  Social:       enabled=${socialPolicy.enabled} · dryRun=${socialPolicy.dryRun} · today=${payload.social.publishedToday}/${socialPolicy.maxPostsPerDay}`,
      );
    });

  program.configureOutput({
    writeOut: (str) => print(str.trimEnd()),
    writeErr: (str) => printErr(str.trimEnd()),
  });

  return program;
}
