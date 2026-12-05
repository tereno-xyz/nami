import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { EconomicConfig, PolicyGuard } from "@tereno/nami-economics";
import { formatArtifactForChannel, type ShareableIntelligenceArtifact, type SocialChannelId } from "./artifact.js";
import type { SocialConnector, SocialPublishReceipt } from "./connectors.js";

export const HARD_MAX_SOCIAL_POSTS_PER_DAY = 12;

export interface SocialPolicyConfig {
  /** Strictly disabled by default — requires explicit operator opt-in. */
  enabled: boolean;
  /** Preview-only dry-run mode (default true). */
  dryRun: boolean;
  /** Max posts per UTC day across all channels (default 4, hard ceiling 12). */
  maxPostsPerDay: number;
  /** Cooldown before publishing about the same subject again (default 6h). */
  subjectCooldownMinutes: number;
  /** Operator wallets that MUST NEVER leak into public social posts. */
  privateWalletsToScrub: string[];
  historyPath: string;
}

interface PublishedHistoryRecord {
  at: string;
  dayUtc: string;
  channel: SocialChannelId;
  contentHash: string;
  subject: string;
}

const SECRET_LEAK_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/0x[a-fA-F0-9]{64}/, "raw_64hex_secret"],
  [/trno_live_[a-zA-Z0-9_-]{10,}/, "tereno_prepaid_token"],
  [/sk-[a-zA-Z0-9_-]{16,}/, "llm_api_key"],
  [/AIza[0-9A-Za-z_-]{35}/, "google_api_key"],
  [/https?:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[a-zA-Z0-9_-]+/i, "discord_webhook"],
  [/\b\d{8,12}:[a-zA-Z0-9_-]{30,}\b/, "telegram_bot_token"],
  [/Bearer\s+[a-zA-Z0-9._-]{16,}/i, "bearer_token"],
];

export function loadSocialPolicyConfig(
  economicConfig: EconomicConfig,
  env: Record<string, string | undefined> = process.env,
): SocialPolicyConfig {
  const enabled = env.NAMI_SOCIAL_ENABLED?.trim().toLowerCase() === "true";
  const dryRun = env.NAMI_SOCIAL_DRY_RUN?.trim().toLowerCase() !== "false";
  const rawMax = Number(env.NAMI_SOCIAL_MAX_POSTS_PER_DAY ?? 4);
  const maxPostsPerDay = Math.min(
    HARD_MAX_SOCIAL_POSTS_PER_DAY,
    Math.max(1, Number.isFinite(rawMax) ? Math.floor(rawMax) : 4),
  );
  const rawCooldown = Number(env.NAMI_SOCIAL_SUBJECT_COOLDOWN_MINUTES ?? 360);
  const subjectCooldownMinutes = Math.max(5, Number.isFinite(rawCooldown) ? Math.floor(rawCooldown) : 360);

  const privateWalletsToScrub: string[] = [];
  if (economicConfig.intelWalletAddress) privateWalletsToScrub.push(economicConfig.intelWalletAddress.toLowerCase());
  if (economicConfig.tradeWalletAddress) privateWalletsToScrub.push(economicConfig.tradeWalletAddress.toLowerCase());

  return {
    enabled,
    dryRun,
    maxPostsPerDay,
    subjectCooldownMinutes,
    privateWalletsToScrub,
    historyPath: join(economicConfig.homeDir, "social-history.json"),
  };
}

/**
 * Privacy & secret leak check before any social artifact leaves the host.
 * Refuses private keys, API tokens, or private operator wallet addresses.
 */
export function checkSocialPrivacy(
  artifact: ShareableIntelligenceArtifact,
  privateWalletsToScrub: string[],
): { safe: boolean; reason?: string } {
  const serialized = JSON.stringify(artifact);
  for (const [pattern, label] of SECRET_LEAK_PATTERNS) {
    if (pattern.test(serialized)) {
      return { safe: false, reason: `Privacy guard blocked potential secret leak (${label}).` };
    }
  }
  const lower = serialized.toLowerCase();
  for (const wallet of privateWalletsToScrub) {
    if (wallet && lower.includes(wallet.toLowerCase())) {
      return {
        safe: false,
        reason: "Privacy guard blocked post referencing operator's private Intel/Trade wallet address.",
      };
    }
  }
  return { safe: true };
}

export class SocialPublisher {
  private readonly connectors = new Map<SocialChannelId, SocialConnector>();

  constructor(
    private readonly policy: SocialPolicyConfig,
    private readonly policyGuard: PolicyGuard,
    connectors: SocialConnector[],
    private readonly now: () => number = Date.now,
  ) {
    for (const c of connectors) {
      this.connectors.set(c.channel, c);
    }
  }

  private readHistory(): PublishedHistoryRecord[] {
    if (!existsSync(this.policy.historyPath)) return [];
    try {
      const parsed = JSON.parse(readFileSync(this.policy.historyPath, "utf8"));
      return Array.isArray(parsed) ? (parsed as PublishedHistoryRecord[]) : [];
    } catch {
      return [];
    }
  }

  private appendHistory(record: PublishedHistoryRecord): void {
    const history = this.readHistory();
    history.push(record);
    mkdirSync(dirname(this.policy.historyPath), { recursive: true, mode: 0o700 });
    const tmp = `${this.policy.historyPath}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`;
    writeFileSync(tmp, JSON.stringify(history.slice(-500), null, 2) + "\n", { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, this.policy.historyPath);
  }

  getPublishedCountToday(): number {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    return this.readHistory().filter((h) => h.dayUtc === today).length;
  }

  async publish(
    artifact: ShareableIntelligenceArtifact,
    channels: SocialChannelId[],
    options: { forceDryRun?: boolean } = {},
  ): Promise<{
    allowed: boolean;
    reason?: string;
    receipts: SocialPublishReceipt[];
  }> {
    const dryRun = options.forceDryRun === true || this.policy.dryRun;

    if (this.policyGuard.isKillSwitchActive()) {
      return { allowed: false, reason: "KILL_SWITCH_ACTIVE: social publishing halted.", receipts: [] };
    }

    if (!this.policy.enabled && !options.forceDryRun) {
      return {
        allowed: false,
        reason: "SOCIAL_DISABLED: publishing is disabled by default (set NAMI_SOCIAL_ENABLED=true to authorize).",
        receipts: [],
      };
    }

    const privacy = checkSocialPrivacy(artifact, this.policy.privateWalletsToScrub);
    if (!privacy.safe) {
      return { allowed: false, reason: privacy.reason, receipts: [] };
    }

    const history = this.readHistory();
    const today = new Date(this.now()).toISOString().slice(0, 10);
    let countToday = history.filter((h) => h.dayUtc === today).length;
    if (!dryRun && countToday >= this.policy.maxPostsPerDay) {
      return {
        allowed: false,
        reason: `DAILY_SOCIAL_CAP_REACHED: already published ${countToday}/${this.policy.maxPostsPerDay} posts today.`,
        receipts: [],
      };
    }

    const cooldownCutoff = this.now() - this.policy.subjectCooldownMinutes * 60_000;
    const receipts: SocialPublishReceipt[] = [];

    for (const ch of channels) {
      if (!dryRun && countToday >= this.policy.maxPostsPerDay) {
        receipts.push({
          channel: ch,
          ok: false,
          dryRun,
          payloadPreview: "",
          error: `DAILY_SOCIAL_CAP_REACHED: reached ${this.policy.maxPostsPerDay} posts today.`,
        });
        continue;
      }
      const formatted = formatArtifactForChannel(artifact, ch);
      const formattedPrivacy = SECRET_LEAK_PATTERNS.find(([re]) => re.test(formatted));
      if (formattedPrivacy) {
        receipts.push({
          channel: ch,
          ok: false,
          dryRun,
          payloadPreview: "",
          error: `Privacy guard blocked formatted payload (${formattedPrivacy[1]}).`,
        });
        continue;
      }
      const connector = this.connectors.get(ch);
      if (!connector) {
        receipts.push({
          channel: ch,
          ok: false,
          dryRun,
          payloadPreview: "",
          error: `Connector "${ch}" not registered.`,
        });
        continue;
      }

      const duplicate = history.find(
        (h) =>
          h.channel === ch &&
          (h.contentHash === artifact.contentHash ||
            (h.subject.toLowerCase() === artifact.subject.toLowerCase() &&
              Date.parse(h.at) >= cooldownCutoff)),
      );
      if (!dryRun && duplicate) {
        receipts.push({
          channel: ch,
          ok: false,
          dryRun,
          payloadPreview: "",
          error: `DUPLICATE_SUPPRESSED: identical artifact or subject within ${this.policy.subjectCooldownMinutes}m cooldown.`,
        });
        continue;
      }

      const receipt = await connector.publish(artifact, dryRun);
      receipts.push(receipt);
      if (receipt.ok && !dryRun) {
        const rec: PublishedHistoryRecord = {
          at: new Date(this.now()).toISOString(),
          dayUtc: today,
          channel: ch,
          contentHash: artifact.contentHash,
          subject: artifact.subject,
        };
        history.push(rec);
        countToday += 1;
        this.appendHistory(rec);
      }
    }

    return { allowed: true, receipts };
  }
}
