import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { TrustStore, trustScore, trustTier, type IdentityLookup, type SummaryReader, type TrustContext } from "../src/trust.js";

const ATTESTER = "0x00000000000000000000000000000000000000aa";
const WALLET = "0x00000000000000000000000000000000000000bb";
const ctx = (over: Partial<TrustContext> = {}): TrustContext => ({
  network: "eip155:8453",
  rpcUrl: "http://127.0.0.1:1",
  terenoApiUrl: "https://tereno.example",
  wallet: WALLET,
  configAgentId: null,
  attester: ATTESTER,
  ...over,
});

describe("trust", () => {
  it("scores the average weekly pass rate, weighted by how long the record is", () => {
    assert.equal(trustScore(100, 0), 0);
    assert.equal(trustScore(100, 1), 125, "one perfect week is still a new agent");
    assert.equal(trustScore(100, 8), 1000);
    assert.equal(trustScore(100, 30), 1000, "never above the max");
    assert.equal(trustScore(75, 8), 750);
    assert.equal(trustScore(150, 8), 1000, "garbage values are clamped");
    assert.equal(trustTier(0), "new");
    assert.equal(trustTier(250), "building");
    assert.equal(trustTier(500), "trusted");
    assert.equal(trustTier(750), "proven");
  });

  it("reads only Tereno's attestations for the configured agent and caches the read", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-trust-"));
    try {
      const calls: Array<Parameters<SummaryReader>[0]> = [];
      const reader: SummaryReader = async (input) => {
        calls.push(input);
        return { weeks: 4, avgPassRatePct: 90 };
      };
      const store = new TrustStore(join(dir, "trust.json"), reader);
      const c = ctx({ configAgentId: "42" });
      const now = new Date("2026-12-07T12:00:00Z");
      await store.refresh(c, { now });
      await store.refresh(c, { now: new Date(now.getTime() + 60_000) });
      assert.equal(calls.length, 1, "second read within the cache window does not hit the chain");
      assert.equal(calls[0]!.attester, ATTESTER);
      assert.equal(calls[0]!.agentId, "42");
      const v = store.view(c);
      assert.equal(v.status, "rated");
      assert.equal(v.score, 450);
      assert.equal(v.tier, "building");
      assert.equal(v.agentIdSource, "config");
      assert.match(v.identityUrl ?? "", /basescan\.org\/nft\/0x8004A169FB4a3325136EB29fA0ceB6D2e539a432\/42$/);
      assert.equal(statSync(join(dir, "trust.json")).mode & 0o777, 0o600);

      // A different attester must never show the old number.
      const other = store.view(ctx({ configAgentId: "42", attester: "0x00000000000000000000000000000000000000cc" }));
      assert.equal(other.score, 0);
      assert.equal(other.status, "unrated");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("explains what is missing instead of showing a fake score", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-trust-"));
    try {
      const store = new TrustStore(join(dir, "trust.json"), async () => { throw new Error("rpc down"); });
      assert.equal(store.view(ctx()).status, "no_identity");
      assert.equal(store.view(ctx({ configAgentId: "7", attester: null })).status, "no_validator");
      await store.refresh(ctx({ configAgentId: "7" }));
      const v = store.view(ctx({ configAgentId: "7" }));
      assert.equal(v.status, "unreadable");
      assert.equal(v.score, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("learns the agentId from Tereno's free lookup and keeps it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-trust-"));
    try {
      let answer: Awaited<ReturnType<IdentityLookup>> = { status: "not_registered" };
      const lookup: IdentityLookup = async ({ wallet }) => {
        assert.equal(wallet, WALLET);
        return answer;
      };
      const path = join(dir, "trust.json");
      const store = new TrustStore(path, async () => ({ weeks: 0, avgPassRatePct: 0 }), lookup);
      assert.deepEqual(await store.checkIdentity(ctx({ wallet: null })), { ok: false, error: "Set up NAMI's work wallet first (Settings → Wallets)." });
      assert.deepEqual(await store.checkIdentity(ctx()), { ok: true, state: "not_registered" });
      assert.equal(store.view(ctx()).status, "no_identity");
      answer = { status: "registered", agentId: "99" };
      assert.deepEqual(await store.checkIdentity(ctx()), { ok: true, state: "registered" });
      const v = store.view(ctx());
      assert.equal(v.agentId, "99");
      assert.equal(v.agentIdSource, "tereno");
      assert.equal(v.status, "unrated");
      // Persisted, and config still wins over what Tereno said.
      const reopened = new TrustStore(path, async () => ({ weeks: 0, avgPassRatePct: 0 }), lookup);
      assert.equal(reopened.view(ctx()).agentId, "99");
      assert.equal(reopened.view(ctx({ configAgentId: "5" })).agentId, "5");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
