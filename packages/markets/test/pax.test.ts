import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MarketDataClient, WatchlistStore } from "../src/index.js";

describe("PredictAsiaX MarketDataClient & WatchlistStore", () => {
  it("lists PredictAsiaX markets, parses orderbook/resolution/history, and preserves attribution", async () => {
    const fakeFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/v1/events")) {
        return new Response(
          JSON.stringify({
            data: {
              events: [
                {
                  id: "boj-rate-2026",
                  title: "Bank of Japan Policy Rate 2026",
                  category: "Economy",
                  event_date: "2026-12-31T00:00:00.000Z",
                  top_markets: [
                    {
                      id: "boj-hike-dec-2026",
                      title: "Will the Bank of Japan hike interest rates in December 2026?",
                      yes_price: "0.64",
                      volume: "125000.50",
                      settlement_status: "open",
                    },
                  ],
                },
              ],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.includes("/orderbook")) {
        return new Response(
          JSON.stringify({
            bids: [{ price: "0.63", size: 250 }],
            asks: [{ price: "0.65", size: 300 }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.includes("/resolution")) {
        return new Response(
          JSON.stringify({
            data: {
              market_id: "boj-hike-dec-2026",
              status: "open",
              settlement_time: "2026-12-31T00:00:00.000Z",
              rules_text: "Resolves YES per official Bank of Japan monetary policy statement.",
              resolution_source: "boj.or.jp",
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.includes("/v1/data/history")) {
        return new Response(
          JSON.stringify({
            data: {
              points: [
                { ts_ms: 1797000000000, yes: 0.58, no: 0.42 },
                { ts_ms: 1797100000000, yes: 0.64, no: 0.36 },
              ],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    };

    const client = new MarketDataClient(fakeFetch, 1000);
    const list = await client.listMarkets("predictasiax", 10);
    assert.equal(list.rows.length, 1);
    const row = list.rows[0]!;
    assert.equal(row.venue, "predictasiax");
    assert.equal(row.id, "boj-hike-dec-2026");
    assert.equal(row.isAsiaFocused, true);
    assert.equal(row.attribution, "Market data via PredictAsiaX");
    assert.equal(row.price, 0.64);

    const ob = await client.paxOrderBook("boj-hike-dec-2026");
    assert.equal(ob.bestBid, "0.63");
    assert.equal(ob.bestAsk, "0.65");
    assert.equal(ob.spread, "0.02");
    assert.equal(ob.attribution, "Market data via PredictAsiaX");

    const res = await client.paxResolution("boj-hike-dec-2026");
    assert.equal(res.status, "open");
    assert.match(res.rulesText ?? "", /Bank of Japan/);

    const candles = await client.history("predictasiax", { marketId: "boj-hike-dec-2026" }, "1W");
    assert.equal(candles.length, 2);
    assert.equal(candles[1]!.c, 0.64);
  });

  it("persists watchlist items and tracks probability shifts", () => {
    const dir = mkdtempSync(join(tmpdir(), "nami-watch-"));
    try {
      const store = new WatchlistStore(join(dir, "watchlist.json"));
      store.upsert({
        venue: "predictasiax",
        marketId: "boj-hike-dec-2026",
        title: "Will BoJ hike rates?",
        price: 0.55,
      });
      const updated = store.updateObservedPrices([{ venue: "predictasiax", id: "boj-hike-dec-2026", price: 0.64 }]);
      assert.equal(updated.length, 1);
      assert.equal(updated[0]!.lastChangeDelta, 0.09);

      // Re-open from disk to confirm persistence
      const reloaded = new WatchlistStore(join(dir, "watchlist.json"));
      assert.equal(reloaded.list().length, 1);
      assert.equal(reloaded.remove("predictasiax:boj-hike-dec-2026"), true);
      assert.equal(reloaded.list().length, 0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
