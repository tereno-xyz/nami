import type { IAgentRuntime, Memory } from "@elizaos/core";
import {
  estimateGaibInferenceCostUsd,
  GAIB_DEFAULT_FAST_MODEL,
  GAIB_TOKEN_KIOSK_BASE_URL,
  type ChannelOrigin,
  type EconomicConfig,
  type EconomicLedger,
  type PolicyGuard,
} from "@tereno-xyz/nami-economics";
import type { TerenoBridge } from "@tereno-xyz/nami-tereno-bridge";
import { NAMI_CHARACTER } from "./character.js";
import { createNamiPlugin, type NamiLiveActivitySnapshot } from "./runtime-adapter.js";

export type LlmProviderId = "openai" | "anthropic" | "gemini" | "ollama" | "gaib-kiosk" | "none";

export interface ChatEngineOptions {
  config: EconomicConfig;
  policyGuard: PolicyGuard;
  ledger: EconomicLedger;
  bridge: TerenoBridge;
  provider?: LlmProviderId;
  model?: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  getLiveActivity?: () => NamiLiveActivitySnapshot | null;
  runSafeQuestDryRun?: (questId?: string) => Promise<string>;
}

export interface ChatTurnResult {
  reply: string;
  mode: "action" | "llm" | "deterministic_fallback" | "policy_blocked";
  actionName?: string;
  provider?: LlmProviderId;
  model?: string;
  estimatedLlmCostUsd?: number;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

const PROVIDER_ESTIMATE_PER_CALL_USD: Record<LlmProviderId, number> = {
  ollama: 0,
  none: 0,
  "gaib-kiosk": 0.0005,
  openai: 0.001,
  gemini: 0.0005,
  anthropic: 0.002,
};

function defaultModelFor(provider: LlmProviderId): string {
  switch (provider) {
    case "gaib-kiosk":
      return GAIB_DEFAULT_FAST_MODEL;
    case "openai":
      return "gpt-4o-mini";
    case "anthropic":
      return "claude-3-5-haiku-latest";
    case "gemini":
      return "gemini-2.5-flash";
    case "ollama":
      return "llama3.1:8b";
    default:
      return "none";
  }
}

function estimateCostUsd(
  provider: LlmProviderId,
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  if (provider === "ollama" || provider === "none") return 0;
  if (provider === "gaib-kiosk") {
    return estimateGaibInferenceCostUsd(model, inputTokens, outputTokens);
  }
  const rates: Record<string, [number, number]> = {
    openai: [0.15, 0.6],
    gemini: [0.1, 0.4],
    anthropic: [0.8, 4.0],
  };
  const [inRate, outRate] = rates[provider] ?? [0.25, 1.0];
  return Number(
    ((Math.max(0, inputTokens) / 1_000_000) * inRate + (Math.max(0, outputTokens) / 1_000_000) * outRate).toFixed(6),
  );
}

/**
 * Policy-gated conversational engine for NAMI.
 * 1. Matches deterministic Tereno actions first (via the ElizaOS 1.7.2 plugin).
 * 2. Falls back to metered LLM inference (BYOK / Ollama / operator-direct GAIB Token Kiosk)
 *    strictly gated by PolicyGuard and logged to EconomicLedger.
 * 3. Works even with zero LLM keys configured (deterministic audit/budget/quest mode).
 */
export class NamiChatSession {
  private readonly plugin;
  private readonly history: ChatMessage[] = [];
  private readonly provider: LlmProviderId;
  private readonly model: string;
  private readonly env: Record<string, string | undefined>;
  private readonly fetchImpl: typeof fetch;
  private liveActivityGetter?: () => NamiLiveActivitySnapshot | null;
  private questDryRunHandler?: (questId?: string) => Promise<string>;

  constructor(private readonly options: ChatEngineOptions) {
    this.env = options.env ?? process.env;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.provider = this.resolveProvider(options.provider);
    this.model = options.model?.trim() || defaultModelFor(this.provider);
    this.liveActivityGetter = options.getLiveActivity;
    this.questDryRunHandler = options.runSafeQuestDryRun;
    this.plugin = createNamiPlugin({
      config: options.config,
      policyGuard: options.policyGuard,
      ledger: options.ledger,
      bridge: options.bridge,
      getLiveActivity: () => this.liveActivityGetter?.() ?? null,
      runSafeQuestDryRun: (questId) => {
        if (!this.questDryRunHandler) {
          return Promise.resolve("Quest worker not attached. Open the Work tab or run `nami quest solve --dry-run`.");
        }
        return this.questDryRunHandler(questId);
      },
    });
  }

  /** Attaches read-only runtime context & safe $0 quest dry-run hook from the local dashboard/daemon. */
  attachRuntimeHooks(hooks: {
    getLiveActivity?: () => NamiLiveActivitySnapshot | null;
    runSafeQuestDryRun?: (questId?: string) => Promise<string>;
  }): void {
    if (hooks.getLiveActivity) this.liveActivityGetter = hooks.getLiveActivity;
    if (hooks.runSafeQuestDryRun) this.questDryRunHandler = hooks.runSafeQuestDryRun;
  }

  private resolveProvider(requested?: LlmProviderId): LlmProviderId {
    if (requested) return requested;
    if (this.env.GAIB_TOKEN_KIOSK_API_KEY?.trim()) return "gaib-kiosk";
    if (this.env.OPENAI_API_KEY?.trim()) return "openai";
    if (this.env.ANTHROPIC_API_KEY?.trim()) return "anthropic";
    if (this.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) return "gemini";
    if (this.env.OLLAMA_API_ENDPOINT?.trim()) return "ollama";
    return "none";
  }

  getActiveProvider(): { provider: LlmProviderId; model: string } {
    return { provider: this.provider, model: this.model };
  }

  async send(
    userText: string,
    origin: ChannelOrigin = "cli",
  ): Promise<ChatTurnResult> {
    const trimmed = userText.trim();
    if (!trimmed) {
      return { reply: "Enter a Base address, Polymarket/Kalshi question, or command (`budget`, `quests`).", mode: "deterministic_fallback" };
    }

    const turnId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const memory = {
      id: turnId,
      content: { text: trimmed, source: origin },
    } as unknown as Memory;

    // 1. Try deterministic NAMI actions first (zero LLM token cost!)
    for (const action of this.plugin.actions ?? []) {
      const matched = await action.validate({} as IAgentRuntime, memory);
      if (matched) {
        const res = await action.handler({} as IAgentRuntime, memory);
        const text = String(res?.text ?? "Action completed.");
        this.history.push({ role: "user", content: trimmed }, { role: "assistant", content: text });
        if (this.history.length > 20) this.history.splice(0, this.history.length - 20);
        return {
          reply: text,
          mode: res?.success === false && text.includes("POLICY BLOCKED") ? "policy_blocked" : "action",
          actionName: action.name,
        };
      }
    }

    // 2. If no LLM key/provider is configured, stay useful with deterministic guidance
    if (this.provider === "none") {
      return {
        reply: [
          "NAMI is running in zero-LLM deterministic mode (no model API key configured).",
          "Available live tools right here ($0 unless running a paid Tereno audit):",
          "  • Paste a Base 0x address (with 'launch', 'holders', 'contract', or 'context graph') to inspect",
          "  • Ask about a Polymarket or Kalshi market / KX* ticker (add 'compare' for cross-venue diff)",
          "  • Type 'what is happening' / 'o que esta acontecendo' to see watcher events & recent launches",
          "  • Type 'suggest work' / 'network status' to inspect Tereno's collective network & open jobs",
          "  • Type 'solve quest' to run a $0 local byo_compute dry-run, or 'budget' to inspect spend/credits",
          "To enable free-form AI reasoning, configure OLLAMA_API_ENDPOINT ($0 local), GAIB_TOKEN_KIOSK_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY, or GOOGLE_GENERATIVE_AI_API_KEY.",
        ].join("\n"),
        mode: "deterministic_fallback",
      };
    }

    // 3. PolicyGuard gate BEFORE any metered LLM network call
    const preEstimate = PROVIDER_ESTIMATE_PER_CALL_USD[this.provider];
    const decision = this.options.policyGuard.evaluate({
      kind: "llm_inference",
      provider: this.provider,
      model: this.model,
      estimatedCostUsd: preEstimate,
      origin,
      turnId,
      recursionDepth: 0,
    });
    if (!decision.allowed) {
      return {
        reply: `[POLICY BLOCKED · ${decision.reasonCode}] ${decision.reason}`,
        mode: "policy_blocked",
        provider: this.provider,
        model: this.model,
      };
    }

    const econProvider = this.plugin.providers?.[0];
    const econCtx = econProvider
      ? String((await econProvider.get({} as IAgentRuntime, memory, {} as never)).text ?? "")
      : "";

    const systemPrompt = `${NAMI_CHARACTER.system}\n\n${econCtx}`;
    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      ...this.history.slice(-10),
      { role: "user", content: trimmed },
    ];

    const completion = await this.callProvider(messages);
    const actualCost = estimateCostUsd(
      this.provider,
      this.model,
      completion.inputTokens,
      completion.outputTokens,
    );

    this.options.policyGuard.markTurnCallExecuted(turnId);
    this.options.ledger.record({
      type: "llm_spend",
      at: new Date().toISOString(),
      provider: this.provider,
      model: this.model,
      inputTokens: completion.inputTokens,
      outputTokens: completion.outputTokens,
      estimatedCostUsd: actualCost,
    });

    this.history.push({ role: "user", content: trimmed }, { role: "assistant", content: completion.text });
    if (this.history.length > 20) this.history.splice(0, this.history.length - 20);

    return {
      reply: completion.text,
      mode: "llm",
      provider: this.provider,
      model: this.model,
      estimatedLlmCostUsd: actualCost,
    };
  }

  private async callProvider(
    messages: ChatMessage[],
  ): Promise<{ text: string; inputTokens: number; outputTokens: number }> {
    if (this.provider === "openai" || this.provider === "gaib-kiosk" || this.provider === "ollama") {
      const baseUrl =
        this.provider === "gaib-kiosk"
          ? GAIB_TOKEN_KIOSK_BASE_URL
          : this.provider === "ollama"
            ? `${(this.env.OLLAMA_API_ENDPOINT?.trim() || "http://127.0.0.1:11434").replace(/\/+$/, "")}/v1`
            : (this.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");

      const apiKey =
        this.provider === "gaib-kiosk"
          ? this.env.GAIB_TOKEN_KIOSK_API_KEY?.trim()
          : this.provider === "openai"
            ? this.env.OPENAI_API_KEY?.trim()
            : "ollama";

      if (!apiKey) throw new Error(`Missing API key for provider "${this.provider}"`);

      const res = await this.fetchImpl(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({ model: this.model, messages, temperature: 0.2 }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`${this.provider} chat failed (${res.status}): ${body.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      return {
        text: data.choices?.[0]?.message?.content?.trim() || "(empty response)",
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
      };
    }

    if (this.provider === "anthropic") {
      const apiKey = this.env.ANTHROPIC_API_KEY?.trim();
      if (!apiKey) throw new Error("Missing ANTHROPIC_API_KEY");
      const system = messages.find((m) => m.role === "system")?.content ?? "";
      const nonSystem = messages.filter((m) => m.role !== "system");
      const res = await this.fetchImpl("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 1024,
          system,
          messages: nonSystem,
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Anthropic chat failed (${res.status}): ${body.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        content?: Array<{ text?: string }>;
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      return {
        text: data.content?.[0]?.text?.trim() || "(empty response)",
        inputTokens: data.usage?.input_tokens ?? 0,
        outputTokens: data.usage?.output_tokens ?? 0,
      };
    }

    // Gemini REST API
    const geminiKey = this.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
    if (!geminiKey) throw new Error("Missing GOOGLE_GENERATIVE_AI_API_KEY");
    const system = messages.find((m) => m.role === "system")?.content ?? "";
    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await this.fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Gemini chat failed (${res.status}): ${body.slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    return {
      text: data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "(empty response)",
      inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
    };
  }
}
