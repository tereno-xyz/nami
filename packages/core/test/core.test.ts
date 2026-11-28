import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { IAgentRuntime, Memory } from "@elizaos/core";
import { EconomicLedger, loadEconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import { TerenoBridge } from "@tereno/nami-tereno-bridge";
import { createNamiAgentBundle, NAMI_ADVICE_NOTICE, NAMI_CHARACTER, NamiChatSession, withAdviceNotice } from "../src/index.js";

function makeTempDir(): string {
  return mkdtempSync(join(tmpdir(), "nami-core-test-"));
}

function fakeMemory(text: string, source = "cli", id = "msg-1"): Memory {
  return {
    id,
    content: { text, source },
  } as unknown as Memory;
}

describe("@tereno/nami-core thin ElizaOS 1.7.2 adapter", () => {
  it("never embeds secrets in NAMI_CHARACTER or economic provider", async () => {
    const dir = makeTempDir();
    try {
      const charJson = JSON.stringify(NAMI_CHARACTER);
      assert.equal(/0x[a-f0-9]{64}|trno_live_|sk-[a-z0-9]{12,}/i.test(charJson), false);
      assert.equal(NAMI_CHARACTER.settings?.secrets, undefined);

      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const bridge = new TerenoBridge({
        config,
        policyGuard,
        ledger,
        prepaidToken: "trno_live_secret_token_should_never_leak_1234567890",
      });

      const bundle = createNamiAgentBundle({ config, policyGuard, ledger, bridge });
      assert.equal(bundle.elizaCoreVersion, "1.7.2");
      const provider = bundle.plugin.providers?.[0];
      assert.ok(provider);
      const ctx = await provider.get({} as IAgentRuntime, fakeMemory("status"), {} as never);
      assert.equal(String(ctx.text ?? "").includes("trno_live_"), false);
      assert.match(String(ctx.text ?? ""), /Intel Budget Remaining/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("blocks NAMI_AUDIT_BASE on public Discord channels and executes Kalshi cross-venue on private CLI", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const bridge = new TerenoBridge({
        config,
        policyGuard,
        ledger,
        prepaidToken: "trno_live_1234567890abcdef1234567890abcdef",
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              invocationId: "inv_cross_1",
              receiptUrl: "https://www.tereno.xyz/api/v1/receipts/inv_cross_1",
              result: {
                verdict: "review",
                cacheStatus: "hit",
                reasonCodes: ["KALSHI_CONTRACT_VERIFIED", "CROSS_VENUE_RULE_DIVERGENCE"],
                summary: "Divergent close condition detected.",
              },
            }),
            { status: 200 },
          ),
      });

      const bundle = createNamiAgentBundle({ config, policyGuard, ledger, bridge, predictionMarkets: true });
      const auditBase = bundle.plugin.actions?.find((a) => a.name === "NAMI_AUDIT_BASE");
      const auditMarket = bundle.plugin.actions?.find((a) => a.name === "NAMI_AUDIT_MARKET");
      assert.ok(auditBase && auditMarket);

      // Public Discord origin blocked by PolicyGuard
      const blocked = await auditBase.handler(
        {} as IAgentRuntime,
        fakeMemory("check launch 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", "discord", "m-pub"),
      );
      assert.equal(blocked?.success, false);
      assert.match(String(blocked?.text ?? ""), /PUBLIC_CHANNEL_BLOCKED/);

      // Private CLI Kalshi cross-venue audit succeeds
      const marketRes = await auditMarket.handler(
        {} as IAgentRuntime,
        fakeMemory("compare KXFEDDECISION-26DEC vs polymarket", "cli", "m-cli"),
      );
      assert.equal(marketRes?.success, true);
      assert.match(String(marketRes?.text ?? ""), /CROSS_VENUE_RULE_DIVERGENCE/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("runs policy-gated NamiChatSession with zero-LLM deterministic actions and metered GAIB Token Kiosk recording", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir, NAMI_DAILY_LLM_BUDGET_USD: "0.01" });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      const bridge = new TerenoBridge({ config, policyGuard, ledger });

      let llmCalls = 0;
      const session = new NamiChatSession({
        config,
        policyGuard,
        ledger,
        bridge,
        provider: "gaib-kiosk",
        env: { GAIB_TOKEN_KIOSK_API_KEY: "sk-gaib-mock-key" },
        fetchImpl: async () => {
          llmCalls += 1;
          return new Response(
            JSON.stringify({
              choices: [{ message: { content: "Copy that. Ready to audit Base or Kalshi rules." } }],
              usage: { prompt_tokens: 400, completion_tokens: 100 },
            }),
            { status: 200 },
          );
        },
      });

      // Deterministic action executes at $0 LLM cost
      const budgetTurn = await session.send("show my budget");
      assert.equal(budgetTurn.mode, "action");
      assert.equal(budgetTurn.actionName, "NAMI_BUDGET_STATUS");
      assert.equal(llmCalls, 0);

      // General conversation routes to GAIB Token Kiosk and logs llm_spend in EconomicLedger
      const chatTurn = await session.send("hey nami, what do you specialize in?");
      assert.equal(chatTurn.mode, "llm");
      assert.equal(chatTurn.provider, "gaib-kiosk");
      assert.equal(llmCalls, 1);
      assert.ok(ledger.llmSpentForDay() > 0);

      // Public Discord origin blocked by PolicyGuard BEFORE hitting LLM
      const pubBlocked = await session.send("hello from public chat", "discord_public");
      assert.equal(pubBlocked.mode, "policy_blocked");
      assert.equal(llmCalls, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("never lets the LLM pose as an adviser: system rule + fixed notice on buy/sell/bet questions", () => {
    assert.ok(NAMI_CHARACTER.system?.includes("not a licensed investment"));
    for (const q of ["should I buy AERO?", "devo comprar esse token?", "vale a pena apostar no SIM?", "is it a good investment"]) {
      assert.ok(withAdviceNotice(q, "Here are the risk flags.").endsWith(NAMI_ADVICE_NOTICE), q);
    }
    assert.equal(withAdviceNotice("what is a honeypot", "A honeypot is…"), "A honeypot is…");
  });

  it("keeps prediction markets disabled by default in plugin actions and chat without hitting Tereno or LLM", async () => {
    const dir = makeTempDir();
    try {
      const config = loadEconomicConfig({ NAMI_HOME: dir });
      const ledger = new EconomicLedger(config.ledgerPath);
      const policyGuard = new PolicyGuard(config, ledger);
      let networkCalls = 0;
      const bridge = new TerenoBridge({
        config,
        policyGuard,
        ledger,
        fetchImpl: async () => {
          networkCalls += 1;
          return new Response("{}", { status: 200 });
        },
      });

      const bundle = createNamiAgentBundle({ config, policyGuard, ledger, bridge });
      const auditMarket = bundle.plugin.actions?.find((a) => a.name === "NAMI_AUDIT_MARKET");
      assert.ok(auditMarket);
      assert.equal(await auditMarket.validate({} as IAgentRuntime, fakeMemory("check UMA oracle market")), false);
      const blockedRes = await auditMarket.handler({} as IAgentRuntime, fakeMemory("check polymarket"));
      assert.equal(blockedRes?.success, false);
      assert.match(String(blockedRes?.text ?? ""), /turned off/i);

      const session = new NamiChatSession({ config, policyGuard, ledger, bridge, env: {} });
      for (const prompt of ["check polymarket", "KXFEDDECISION-26DEC", "mercado de previsão", "check UMA oracle"]) {
        const turn = await session.send(prompt);
        assert.equal(turn.mode, "deterministic_fallback");
        assert.match(turn.reply, /turned off/i);
      }
      const zeroLlmHelp = await session.send("how is the Base token market today?");
      assert.equal(zeroLlmHelp.mode, "deterministic_fallback");
      assert.equal(/polymarket|kalshi/i.test(zeroLlmHelp.reply), false);
      assert.equal(networkCalls, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
