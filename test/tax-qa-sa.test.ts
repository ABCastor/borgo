import assert from "node:assert/strict";
import { test } from "node:test";
import { qatar } from "../src/tax/qa.ts";
import { saudiArabia } from "../src/tax/sa.ts";

test("Qatar and Saudi Arabia: an expatriate keeps the whole salary", () => {
  for (const m of [qatar, saudiArabia]) {
    const r = m.compute({ gross: 300_000 });
    assert.equal(r.net, 300_000, `${m.country}: net`);
    assert.equal(r.effectiveRate, 0);
    assert.ok(r.caveats.some((c) => c.includes("expatriate") || c.includes("non-Saudi")), `${m.country}: states its assumption`);
  }
});

test("Qatar and Saudi Arabia: a flat rate set by the person (a home-country tax) is still applied", () => {
  assert.equal(qatar.compute({ gross: 100_000, tweak: { flatRate: 0.1 } }).net, 90_000);
  assert.equal(saudiArabia.compute({ gross: 100_000, tweak: { flatRate: 0.1 } }).net, 90_000);
});
