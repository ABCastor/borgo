import assert from "node:assert/strict";
import { test } from "node:test";
import { loadDataset } from "../src/agent/dataset.ts";
import { compare } from "../src/agent/report.ts";
import { holdsGccPassport } from "../src/tax/gcc.ts";
import { qatar } from "../src/tax/qa.ts";
import { saudiArabia } from "../src/tax/sa.ts";

const MODELS = [qatar, saudiArabia] as const;

test("Qatar and Saudi Arabia: a worker who is not a GCC citizen keeps the whole salary, and the figure says it assumes that", () => {
  for (const m of MODELS) {
    for (const citizenships of [undefined, [], ["GB"], ["IN", "PH"]] as const) {
      const r = m.compute({ gross: 300_000, citizenships: citizenships as never });
      assert.equal(r.net, 300_000, `${m.country}: net`);
      assert.equal(r.effectiveRate, 0);
      assert.equal(r.completeness.status, "complete", `${m.country}: complete within its scope`);
    }
    const r = m.compute({ gross: 300_000 });
    // The assumption leads the caveats, so it sits beside the figure wherever the first caveat is shown.
    assert.match(r.caveats[0]!, /not a citizen of a Gulf Cooperation Council state/, `${m.country}: states the non-GCC assumption first`);
    assert.match(m.scope, /not a GCC citizen/);
  }
});

// GCC citizens fall under a pension scheme the model does not work out: Qatar's retirement scheme for Qataris and the home
// scheme extended to GCC citizens working in Qatar (Daman, Law 4 of 2007; GOSI, Unified Law for Extension of Insurance
// Coverage, art. 4). A figure with the contribution left out is partial, not complete.
test("Qatar and Saudi Arabia: a passport from any GCC state makes the figure partial and names the contribution left out", () => {
  for (const m of MODELS) {
    for (const c of ["AE", "BH", "KW", "OM", "QA", "SA"] as const) {
      const r = m.compute({ gross: 180_000, citizenships: [c] });
      assert.equal(r.completeness.status, "partial", `${m.country} with ${c}`);
      assert.equal(r.completeness.missing.length, 1);
      assert.match(r.completeness.missing[0]!, /GCC citizen/);
    }
    // One GCC passport among others is enough: the worker is covered as a national.
    assert.equal(m.compute({ gross: 180_000, citizenships: ["GB", "QA"] }).completeness.status, "partial");
  }
  assert.ok(holdsGccPassport(["US", "KW"]) && !holdsGccPassport(["US", "GB"]) && !holdsGccPassport(undefined));
});

test("Qatar and Saudi Arabia: a flat rate set by the person (a home-country tax) is still applied", () => {
  assert.equal(qatar.compute({ gross: 100_000, tweak: { flatRate: 0.1 } }).net, 90_000);
  assert.equal(saudiArabia.compute({ gross: 100_000, tweak: { flatRate: 0.1 } }).net, 90_000);
});

test("Qatar and Saudi Arabia: statutory zero-tax checks at the reviewer's three salaries", () => {
  for (const m of MODELS) for (const [gross, month] of [[72_000, 6_000], [180_000, 15_000], [480_000, 40_000]] as const) assert.equal(m.compute({ gross }).net / 12, month);
});

// The passport travels from the person's profile through compare_cities to the tax model, per earner.
const real = loadDataset();
for (const [city, currency] of [["Doha", "QAR"], ["Riyadh", "SAR"]] as const) {
  test(`compare_cities for ${city}: a GCC passport makes the take-home figure partial, a non-GCC passport leaves it complete`, () => {
    const salary = { amount: 240_000, currency };
    const gcc = compare(real, { cities: [city], salary, household: [{ passports: ["QA"] }] }).cities[0]!;
    assert.equal(gcc.money.completeness.status, "partial", "GCC passport");
    assert.ok(gcc.money.completeness.missing.some((m) => /GCC citizen/.test(m)));
    const other = compare(real, { cities: [city], salary, household: [{ passports: ["GB"] }] }).cities[0]!;
    assert.equal(other.money.completeness.status, "complete", "non-GCC passport");
    assert.match(other.money.taxModel!.caveats[0]!, /not a citizen of a Gulf Cooperation Council state/);
    const none = compare(real, { cities: [city], salary }).cities[0]!;
    assert.equal(none.money.completeness.status, "complete", "no passport given: the stated assumption stands");
  });
}
