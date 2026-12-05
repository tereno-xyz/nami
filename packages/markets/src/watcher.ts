import type { PolicyGuard } from "@tereno/nami-economics";
import type { BaseAdapter } from "./base-adapter.js";
import type { OpenQuestSummary, QuestWorker } from "./quest-worker.js";
import type { DiscoveredOpportunity } from "./types.js";

export interface WatchEvent {
  at: string;
  kind:
    | "launch_observed"
    | "launch_verdict_changed"
    | "quest_discovered"
    | "quest_solved"
    | "kill_switch_halt"
    | "tick_error";
  severity: "info" | "warn" | "alert";
  summary: string;
  subject?: string;
  verdict?: string;
  actionHint?: string;
}

export interface WatchDiscoverySnapshot {
  launches: DiscoveredOpportunity[];
  openQuests: OpenQuestSummary[];
  lastTickAt: string | null;
}

export interface WatchDaemonStats {
  running: boolean;
  paused: boolean;
  intervalMs: number;
  autoSolveQuests: boolean;
  tickCount: number;
  seenLaunches: number;
  seenQuests: number;
  lastTickAt: string | null;
}

export interface WatchDaemonOptions {
  baseAdapter: BaseAdapter;
  questWorker: QuestWorker;
  policyGuard: PolicyGuard;
  intervalMs?: number;
  autoSolveQuests?: boolean;
  /** Optional gate (e.g. owner notice consent) checked before auto-solving a quest. */
  canAutoSolve?: () => boolean;
  onEvent?: (event: WatchEvent) => void;
}

/**
 * Deterministic low-cost watcher daemon ($0 LLM tokens per tick).
 * Deduplicates repetitive polling output: emits events ONLY on meaningful
 * discoveries (new Base launches, verdict state transitions, newly opened quests,
 * or verified quest solves) and respects PolicyGuard kill-switch on every cycle.
 */
const MAX_SEEN_ENTRIES = 5_000;

export class NamiWatchDaemon {
  private timer: ReturnType<typeof setInterval> | null = null;
  private tickInFlight = false;
  private intervalMs: number;
  private autoSolveQuests: boolean;
  private paused = false;
  private readonly launchVerdicts = new Map<string, string>();
  private readonly seenQuestIds = new Set<string>();
  private readonly attemptedQuestIds = new Set<string>();
  private latestLaunches: DiscoveredOpportunity[] = [];
  private latestQuests: OpenQuestSummary[] = [];
  private readonly events: WatchEvent[] = [];
  private tickCount = 0;
  private lastTickAt: string | null = null;
  private lastKillSwitchHalted = false;

  private capMap<K, V>(map: Map<K, V>): void {
    while (map.size > MAX_SEEN_ENTRIES) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  }

  private capSet<T>(set: Set<T>): void {
    while (set.size > MAX_SEEN_ENTRIES) {
      const oldest = set.values().next().value;
      if (oldest === undefined) break;
      set.delete(oldest);
    }
  }

  constructor(private readonly options: WatchDaemonOptions) {
    this.intervalMs = Math.max(5_000, options.intervalMs ?? 60_000);
    this.autoSolveQuests = Boolean(options.autoSolveQuests);
  }

  private emit(event: WatchEvent): void {
    this.events.unshift(event);
    if (this.events.length > 100) this.events.length = 100;
    this.options.onEvent?.(event);
  }

  getRecentEvents(limit = 30): WatchEvent[] {
    return this.events.slice(0, limit);
  }

  getDiscoveries(): WatchDiscoverySnapshot {
    return {
      launches: this.latestLaunches,
      openQuests: this.latestQuests,
      lastTickAt: this.lastTickAt,
    };
  }

  getStats(): WatchDaemonStats {
    return {
      running: this.timer !== null,
      paused: this.paused,
      intervalMs: this.intervalMs,
      autoSolveQuests: this.autoSolveQuests,
      tickCount: this.tickCount,
      seenLaunches: this.launchVerdicts.size,
      seenQuests: this.seenQuestIds.size,
      lastTickAt: this.lastTickAt,
    };
  }

  updateConfig(patch: {
    intervalMs?: number;
    autoSolveQuests?: boolean;
    paused?: boolean;
  }): WatchDaemonStats {
    if (typeof patch.paused === "boolean") this.paused = patch.paused;
    if (typeof patch.autoSolveQuests === "boolean") this.autoSolveQuests = patch.autoSolveQuests;
    if (typeof patch.intervalMs === "number" && Number.isFinite(patch.intervalMs)) {
      this.intervalMs = Math.max(5_000, Math.floor(patch.intervalMs));
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = setInterval(() => {
          void this.runTick();
        }, this.intervalMs);
      }
    }
    return this.getStats();
  }

  async runTick(): Promise<WatchEvent[]> {
    if (this.tickInFlight) {
      return [];
    }
    this.tickInFlight = true;
    try {
      this.tickCount += 1;
      this.lastTickAt = new Date().toISOString();
      const tickEvents: WatchEvent[] = [];
      const push = (ev: WatchEvent) => {
        this.emit(ev);
        tickEvents.push(ev);
      };

      if (this.options.policyGuard.isKillSwitchActive()) {
        if (!this.lastKillSwitchHalted) {
          this.lastKillSwitchHalted = true;
          push({
            at: this.lastTickAt,
            kind: "kill_switch_halt",
            severity: "alert",
            summary: "Watch paused: Kill Switch is ACTIVE.",
          });
        }
        return tickEvents;
      }
      this.lastKillSwitchHalted = false;

      if (this.paused) {
        return tickEvents;
      }

      // 1. Free Base launches feed (/api/v1/launches — $0 LLM, $0 USDC)
      try {
        const launches = await this.options.baseAdapter.discover(undefined, 12);
        this.latestLaunches = launches;
        for (const launch of launches) {
          const verdict = launch.verdict ?? "unknown";
          const prevVerdict = this.launchVerdicts.get(launch.id);
          if (prevVerdict === undefined) {
            this.launchVerdicts.set(launch.id, verdict);
            this.capMap(this.launchVerdicts);
            push({
              at: new Date().toISOString(),
              kind: "launch_observed",
              severity: verdict === "block" ? "alert" : verdict === "review" ? "warn" : "info",
              summary: `New Base launch ${launch.title} · verdict=${verdict.toUpperCase()}`,
              subject: launch.subject,
              verdict,
              actionHint: launch.subject ? `investigate:base:${launch.subject}` : undefined,
            });
          } else if (prevVerdict !== verdict) {
            this.launchVerdicts.set(launch.id, verdict);
            push({
              at: new Date().toISOString(),
              kind: "launch_verdict_changed",
              severity: verdict === "block" ? "alert" : "warn",
              summary: `State change on ${launch.title}: ${prevVerdict.toUpperCase()} -> ${verdict.toUpperCase()}`,
              subject: launch.subject,
              verdict,
              actionHint: launch.subject ? `investigate:base:${launch.subject}` : undefined,
            });
          }
        }
      } catch (err) {
        push({
          at: new Date().toISOString(),
          kind: "tick_error",
          severity: "warn",
          summary: `Launches poll failed: ${err instanceof Error ? err.message : String(err)}`,
        });
      }

      // 2. Open Γρίφος quests (deduplicated by questId — never repeats identical polling noise)
      try {
        const quests = await this.options.questWorker.listOpenQuests();
        this.latestQuests = quests;
        const newlyDiscovered = quests.filter((q) => !this.seenQuestIds.has(q.questId));
        for (const q of newlyDiscovered) {
          this.seenQuestIds.add(q.questId);
          this.capSet(this.seenQuestIds);
          push({
            at: new Date().toISOString(),
            kind: "quest_discovered",
            severity: "info",
            summary: `New Γρίφος quest [${q.type}]: ${q.title}`,
            subject: q.target,
            actionHint: `work:quest:${q.questId}`,
          });
        }

        const solvable = quests.filter(
          (q) =>
            q.type === "contract_investigation" &&
            /^0x[a-fA-F0-9]{40}$/.test(q.target) &&
            !this.attemptedQuestIds.has(q.questId),
        );

        if (
          this.autoSolveQuests &&
          solvable.length > 0 &&
          !this.options.policyGuard.isKillSwitchActive() &&
          (this.options.canAutoSolve?.() ?? true)
        ) {
          const nextQuest = solvable[0]!;
          // Mark attempted BEFORE solving to prevent infinite failing signing loops
          this.attemptedQuestIds.add(nextQuest.questId);
          this.capSet(this.attemptedQuestIds);
          const solved = await this.options.questWorker.solveContractQuest({
            questId: nextQuest.questId,
            dryRun: false,
          });
          push({
            at: new Date().toISOString(),
            kind: "quest_solved",
            severity: "info",
            summary: `Verified quest ${solved.questId} via byo_compute (+$${solved.creditEarnedUsd.toFixed(4)} credit).`,
            subject: solved.target,
            verdict: solved.localInspection.verdict,
          });
        }
      } catch (err) {
        push({
          at: new Date().toISOString(),
          kind: "tick_error",
          severity: "warn",
          summary: `Quest poll failed: ${err instanceof Error ? err.message : String(err)}`,
        });
      }

      return tickEvents;
    } finally {
      this.tickInFlight = false;
    }
  }

  start(): void {
    if (this.timer) return;
    void this.runTick();
    this.timer = setInterval(() => {
      void this.runTick();
    }, this.intervalMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
