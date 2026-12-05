import { createHmac, randomBytes } from "node:crypto";
import type { ShareableIntelligenceArtifact, SocialChannelId } from "./artifact.js";
import { formatArtifactForChannel } from "./artifact.js";

export interface SocialPublishReceipt {
  channel: SocialChannelId;
  ok: boolean;
  dryRun: boolean;
  externalId?: string;
  url?: string;
  payloadPreview: string;
  error?: string;
}

export interface SocialConnector {
  readonly channel: SocialChannelId;
  isConfigured(): boolean;
  publish(artifact: ShareableIntelligenceArtifact, dryRun: boolean): Promise<SocialPublishReceipt>;
}

function pctEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function buildOAuth1Header(params: {
  method: string;
  url: string;
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessSecret: string;
}): string {
  const oauth: Record<string, string> = {
    oauth_consumer_key: params.apiKey,
    oauth_nonce: randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: params.accessToken,
    oauth_version: "1.0",
  };
  const paramString = Object.keys(oauth)
    .sort()
    .map((k) => `${pctEncode(k)}=${pctEncode(oauth[k]!)}`)
    .join("&");
  const baseString = [params.method.toUpperCase(), pctEncode(params.url), pctEncode(paramString)].join("&");
  const signingKey = `${pctEncode(params.apiSecret)}&${pctEncode(params.accessSecret)}`;
  oauth.oauth_signature = createHmac("sha1", signingKey).update(baseString).digest("base64");
  const header = Object.keys(oauth)
    .sort()
    .map((k) => `${pctEncode(k)}="${pctEncode(oauth[k]!)}"`)
    .join(", ");
  return `OAuth ${header}`;
}

/** X / Twitter v2 Connector (OAuth 1.0a, zero extra deps). */
export class XSocialConnector implements SocialConnector {
  readonly channel = "x" as const;

  constructor(
    private readonly env: Record<string, string | undefined> = process.env,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return Boolean(
      this.env.NAMI_X_API_KEY?.trim() &&
        this.env.NAMI_X_API_SECRET?.trim() &&
        this.env.NAMI_X_ACCESS_TOKEN?.trim() &&
        this.env.NAMI_X_ACCESS_SECRET?.trim(),
    );
  }

  async publish(artifact: ShareableIntelligenceArtifact, dryRun: boolean): Promise<SocialPublishReceipt> {
    const text = formatArtifactForChannel(artifact, "x");
    if (dryRun) {
      return { channel: "x", ok: true, dryRun: true, payloadPreview: text };
    }
    if (!this.isConfigured()) {
      return { channel: "x", ok: false, dryRun: false, payloadPreview: text, error: "X OAuth 1.0a credentials not configured." };
    }
    const url = "https://api.twitter.com/2/tweets";
    const auth = buildOAuth1Header({
      method: "POST",
      url,
      apiKey: this.env.NAMI_X_API_KEY!.trim(),
      apiSecret: this.env.NAMI_X_API_SECRET!.trim(),
      accessToken: this.env.NAMI_X_ACCESS_TOKEN!.trim(),
      accessSecret: this.env.NAMI_X_ACCESS_SECRET!.trim(),
    });
    const res = await this.fetchImpl(url, {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { data?: { id?: string } };
    if (!res.ok) {
      return { channel: "x", ok: false, dryRun: false, payloadPreview: text, error: `X API HTTP ${res.status}` };
    }
    const id = body.data?.id;
    return {
      channel: "x",
      ok: true,
      dryRun: false,
      externalId: id,
      url: id ? `https://x.com/i/status/${id}` : undefined,
      payloadPreview: text,
    };
  }
}

/** Farcaster Connector via Neynar v2 API (matches Tereno's farcaster-api.ts). */
export class FarcasterSocialConnector implements SocialConnector {
  readonly channel = "farcaster" as const;

  constructor(
    private readonly env: Record<string, string | undefined> = process.env,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.env.NAMI_NEYNAR_API_KEY?.trim() && this.env.NAMI_NEYNAR_SIGNER_UUID?.trim());
  }

  async publish(artifact: ShareableIntelligenceArtifact, dryRun: boolean): Promise<SocialPublishReceipt> {
    const text = formatArtifactForChannel(artifact, "farcaster");
    const channelId = this.env.NAMI_FARCASTER_CHANNEL?.trim() || "base";
    if (dryRun) {
      return { channel: "farcaster", ok: true, dryRun: true, payloadPreview: `[/${channelId}] ${text}` };
    }
    if (!this.isConfigured()) {
      return {
        channel: "farcaster",
        ok: false,
        dryRun: false,
        payloadPreview: text,
        error: "Neynar credentials (NAMI_NEYNAR_API_KEY + NAMI_NEYNAR_SIGNER_UUID) not configured.",
      };
    }
    const res = await this.fetchImpl("https://api.neynar.com/v2/farcaster/cast", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.env.NAMI_NEYNAR_API_KEY!.trim(),
      },
      body: JSON.stringify({
        signer_uuid: this.env.NAMI_NEYNAR_SIGNER_UUID!.trim(),
        text,
        channel_id: channelId,
        embeds: [{ url: artifact.publicEvidenceUrl }],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { cast?: { hash?: string } };
    if (!res.ok) {
      return { channel: "farcaster", ok: false, dryRun: false, payloadPreview: text, error: `Neynar HTTP ${res.status}` };
    }
    const hash = body.cast?.hash;
    return {
      channel: "farcaster",
      ok: true,
      dryRun: false,
      externalId: hash,
      url: hash ? `https://warpcast.com/~/conversations/${hash}` : undefined,
      payloadPreview: text,
    };
  }
}

const ALLOWED_DISCORD_WEBHOOK_HOSTS = new Set([
  "discord.com",
  "discordapp.com",
  "canary.discord.com",
  "ptb.discord.com",
]);

function isValidDiscordWebhookUrl(raw: string | undefined): boolean {
  const trimmed = raw?.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      ALLOWED_DISCORD_WEBHOOK_HOSTS.has(u.hostname.toLowerCase()) &&
      u.pathname.startsWith("/api/webhooks/")
    );
  } catch {
    return false;
  }
}

/** Discord Webhook Connector (publish-only; never accepts inbound commands). */
export class DiscordSocialConnector implements SocialConnector {
  readonly channel = "discord" as const;

  constructor(
    private readonly env: Record<string, string | undefined> = process.env,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return isValidDiscordWebhookUrl(this.env.NAMI_DISCORD_WEBHOOK_URL);
  }

  async publish(artifact: ShareableIntelligenceArtifact, dryRun: boolean): Promise<SocialPublishReceipt> {
    const content = formatArtifactForChannel(artifact, "discord");
    if (dryRun) {
      return { channel: "discord", ok: true, dryRun: true, payloadPreview: content };
    }
    if (!this.isConfigured()) {
      return {
        channel: "discord",
        ok: false,
        dryRun: false,
        payloadPreview: content,
        error: "NAMI_DISCORD_WEBHOOK_URL not configured or invalid Discord webhook URL.",
      };
    }
    const res = await this.fetchImpl(this.env.NAMI_DISCORD_WEBHOOK_URL!.trim(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      return { channel: "discord", ok: false, dryRun: false, payloadPreview: content, error: `Discord HTTP ${res.status}` };
    }
    return { channel: "discord", ok: true, dryRun: false, payloadPreview: content };
  }
}

/** Telegram Bot Channel Connector (publish-only via @BotFather; free, zero extra deps). */
export class TelegramSocialConnector implements SocialConnector {
  readonly channel = "telegram" as const;

  constructor(
    private readonly env: Record<string, string | undefined> = process.env,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.env.NAMI_TELEGRAM_BOT_TOKEN?.trim() && this.env.NAMI_TELEGRAM_CHAT_ID?.trim());
  }

  async publish(artifact: ShareableIntelligenceArtifact, dryRun: boolean): Promise<SocialPublishReceipt> {
    const text = formatArtifactForChannel(artifact, "telegram");
    if (dryRun) {
      return { channel: "telegram", ok: true, dryRun: true, payloadPreview: text };
    }
    if (!this.isConfigured()) {
      return {
        channel: "telegram",
        ok: false,
        dryRun: false,
        payloadPreview: text,
        error: "NAMI_TELEGRAM_BOT_TOKEN and NAMI_TELEGRAM_CHAT_ID not configured.",
      };
    }
    const token = this.env.NAMI_TELEGRAM_BOT_TOKEN!.trim();
    const chatId = this.env.NAMI_TELEGRAM_CHAT_ID!.trim();
    try {
      const res = await this.fetchImpl(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          disable_web_page_preview: true,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: { message_id?: number } };
      if (!res.ok || body.ok === false) {
        return { channel: "telegram", ok: false, dryRun: false, payloadPreview: text, error: `Telegram HTTP ${res.status}` };
      }
      const msgId = body.result?.message_id;
      return {
        channel: "telegram",
        ok: true,
        dryRun: false,
        externalId: msgId !== undefined ? String(msgId) : undefined,
        payloadPreview: text,
      };
    } catch (err) {
      const safeErr = (err instanceof Error ? err.message : String(err)).replaceAll(token, "[REDACTED]");
      return { channel: "telegram", ok: false, dryRun: false, payloadPreview: text, error: `Telegram network error: ${safeErr}` };
    }
  }
}
