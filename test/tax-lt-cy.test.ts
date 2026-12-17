import assert from "node:assert/strict";
import { test } from "node:test";
import { cyprus } from "../src/tax/cy.ts";
import { lithuania, nonTaxableAmount } from "../src/tax/lt.ts";
import { line, near } from "./tax-helpers.ts";

test("Lithuania 2026, EUR 36,000: no allowance left, 20% income tax, VSD 12.52% and PSD 6.98%", () => {
  assert.equal(nonTaxableAmount(36_000), 0);
  const r = lithuania.compute({ gross: 36_000 });
  near(line(r, "Income tax"), 7_200);
  near(line(r, "VSD"), 4_507.2);
  near(line(r, "PSD"), 2_512.8);
  near(r.net, 21_780);
});

test("Lithuania: the non-taxable amount is EUR 8,964 up to the minimum wage and tapers by 0.49 above it", () => {
  assert.equal(nonTaxableAmount(13_836), 8_964);
  near(nonTaxableAmount(20_000), 8_964 - 0.49 * (20_000 - 13_836), 1e-6);
  const r = lithuania.compute({ gross: 12_000 });
  near(line(r, "Income tax"), (12_000 - 8_964) * 0.2); // 607.20
});

test("Lithuania: bands at 36 and 60 times the average wage of EUR 2,312.15, contributions stop at 60", () => {
  const r = lithuania.compute({ gross: 200_000 });
  // 20% of 83,237.40 + 25% of 55,491.60 + 32% of 61,271
  near(line(r, "Income tax"), 16_647.48 + 13_872.9 + 19_606.72, 0.01);
  near(line(r, "VSD") + line(r, "PSD"), 138_729 * 0.195, 0.01);
});

test("Cyprus 2026, EUR 50,000: contributions come off the tax base before the reformed bands", () => {
  const r = cyprus.compute({ gross: 50_000 });
  near(line(r, "Social Insurance"), 4_400);
  near(line(r, "GESY"), 1_325);
  // base 44,275: 0 to 22,000, 20% on 10,000, 25% on 10,000, 30% on 2,275
  near(line(r, "Income tax"), 5_182.5);
  near(r.net, 39_092.5);
});

test("Cyprus: nothing is taxed up to EUR 22,000 of income after contributions; Social Insurance stops at the ceiling", () => {
  const low = cyprus.compute({ gross: 24_000 });
  near(line(low, "Income tax"), 0);
  const high = cyprus.compute({ gross: 100_000 });
  near(line(high, "Social Insurance"), 5_742 * 12 * 0.088, 0.01);
});
