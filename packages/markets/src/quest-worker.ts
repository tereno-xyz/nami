import type { EconomicConfig, EconomicLedger } from "@tereno/nami-economics";
import type { TerenoBridge } from "@tereno/nami-tereno-bridge";
import { inspectContractBytecodeLocally, type LocalContractInspection } from "./base-adapter.js";

export interface OpenQuestSummary {
  questId: string;
  type: "contract_investigation" | "prediction_audit" | string;
  status: string;
  target: string;
  title: string;
  objective?: string;
}

export interface QuestSolveResult {
  solved: boolean;
  dryRun: boolean;
  questId: string;
  target: string;
  executionMode: "byo_compute";
  localInspection: LocalContractInspection;
  claimResponse?: Record<string, unknown>;
  submitResponse?: Record<string, unknown>;
  creditEarnedUsd: number;
  note: string;
}

export type ContractInspectorFn = typeof inspectContractBytecodeLocally;

/**
 * Cooperative Γρίφος Quest Worker (Option B + D).
 * Runs deterministic Base bytecode inspections locally via the operator's own
 * Base RPC (`byo_compute`) — zero RPC pressure on Tereno's Alchemy Free Tier —
 * and submits verified findings to earn Day-Zero ($0.07) or ongoing ($0.005)
 * credits plus 20% reuse dividends on durable 24h/7d artifacts.
 */
export class QuestWorker {
  constructor(
    private readonly config: EconomicConfig,
    private readonly bridge: TerenoBridge,
    private readonly ledger: EconomicLedger,
    private readonly inspector: ContractInspectorFn = inspectContractBytecodeLocally,
  ) {}

  async listOpenQuests(): Promise<OpenQuestSummary[]> {
    const res = await this.bridge.fetchQuests();
    const raw = Array.isArray(res.quests) ? res.quests : [];
    return raw
      .map((item) => {
        const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          questId: String(rec.questId ?? ""),
          type: String(rec.type ?? "unknown"),
          status: String(rec.status ?? "OPEN"),
          target: String(rec.target ?? ""),
          title: String(rec.title ?? rec.questId ?? ""),
          objective: typeof rec.objective === "string" ? rec.objective : undefined,
        };
      })
      .filter((q) => q.questId.length > 0 && q.status === "OPEN");
  }

  async solveContractQuest(options: {
    questId?: string;
    dryRun?: boolean;
  } = {}): Promise<QuestSolveResult> {
    const open = await this.listOpenQuests();
    const candidate = options.questId
      ? open.find(
          (q) =>
            q.questId === options.questId &&
            q.type === "contract_investigation" &&
            /^0x[a-fA-F0-9]{40}$/.test(q.target),
        )
      : open.find((q) => q.type === "contract_investigation" && /^0x[a-fA-F0-9]{40}$/.test(q.target));

    if (!candidate) {
      throw new Error(
        options.questId
          ? `Open quest "${options.questId}" not found on Tereno.`
          : "No open Base contract_investigation quests currently available on Tereno.",
      );
    }

    const localInspection = await this.inspector({
      address: candidate.target,
      rpcUrl: this.config.baseRpcUrl,
      network: this.config.network,
    });

    const dryRun = options.dryRun === true;
    if (dryRun) {
      return {
        solved: false,
        dryRun: true,
        questId: candidate.questId,
        target: candidate.target,
        executionMode: "byo_compute",
        localInspection,
        creditEarnedUsd: 0,
        note: "Dry-run complete using local byo_compute RPC. Re-run without --dry-run (with Intel Wallet configured) to claim and submit for Tereno credits.",
      };
    }

    const claimResponse = await this.bridge.claimQuest(candidate.questId);
    const submitResponse = await this.bridge.submitQuest(candidate.questId, {
      contributionKind: "discovery",
      executionMode: "byo_compute",
      payload: {
        address: localInspection.address.toLowerCase(),
        bytecodeHash: localInspection.bytecodeHash,
        bytecodeBytes: localInspection.bytecodeBytes,
        computedAtBlock: localInspection.computedAtBlock,
        isContract: localInspection.isContract,
        eip1967Implementation: localInspection.eip1967Implementation,
        paused: localInspection.paused,
        detectedRiskSelectors: localInspection.detectedRiskSelectors,
        verdict: localInspection.verdict,
        summary: `Verified via NAMI byo_compute at Base block ${localInspection.computedAtBlock}: ${localInspection.bytecodeBytes} bytes, verdict=${localInspection.verdict}.`,
      },
    });

    const rewardObj =
      submitResponse.reward && typeof submitResponse.reward === "object"
        ? (submitResponse.reward as Record<string, unknown>)
        : {};
    const rawCredit =
      typeof rewardObj.creditAwardedUsd === "number"
        ? rewardObj.creditAwardedUsd
        : typeof submitResponse.creditAwardedUsd === "number"
          ? submitResponse.creditAwardedUsd
          : 0;
    const creditEarnedUsd =
      Number.isFinite(rawCredit) && rawCredit >= 0 && rawCredit <= 100 ? rawCredit : 0;

    if (creditEarnedUsd > 0) {
      this.ledger.record({
        type: "credit_earned",
        at: new Date().toISOString(),
        source: creditEarnedUsd >= 0.05 ? "quest_day_zero" : "quest_seed",
        amountUsd: creditEarnedUsd,
        referenceId: candidate.questId,
      });
    }

    return {
      solved: true,
      dryRun: false,
      questId: candidate.questId,
      target: candidate.target,
      executionMode: "byo_compute",
      localInspection,
      claimResponse,
      submitResponse,
      creditEarnedUsd,
      note:
        creditEarnedUsd > 0
          ? `Quest verified! Earned $${creditEarnedUsd.toFixed(4)} in non-transferable Tereno credits.`
          : "Quest submitted and verified (XP & Context Graph reads awarded).",
    };
  }
}
