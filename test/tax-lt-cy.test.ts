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

test("Lithuania: income tax bands at 36 and 60 times the average wage of EUR 2,312.15", () => {
  const r = lithuania.compute({ gross: 200_000 });
  // 20% of 83,237.40 + 25% of 55,491.60 + 32% of 61,271
  near(line(r, "Income tax"), 16_647.48 + 13_872.9 + 19_606.72, 0.01);
});

// The 60-wage ceiling (EUR 138,729) is for social insurance only. Social Insurance Law art. 10(9) caps "social insurance
// contributions, except compulsory health insurance contributions" at 60 average wages, and Health Insurance Law art. 17(2)
// charges PSD at 6.98% on the pay on which social insurance is calculated, with no ceiling of its own. The earlier test here
// asserted that PSD stops at the ceiling too, which the statute does not say: it overcharged nobody and undercharged every
// salary above EUR 138,729. The two lines are checked on their own, either side of the ceiling.
test("Lithuania: VSD stops at 60 average wages (EUR 138,729); PSD does not", () => {
  const CEILING = 138_729;
  const below = lithuania.compute({ gross: CEILING - 1_000 });
  near(line(below, "VSD"), (CEILING - 1_000) * 0.1252, 0.01);
  near(line(below, "PSD"), (CEILING - 1_000) * 0.0698, 0.01);
  const at = lithuania.compute({ gross: CEILING });
  near(line(at, "VSD"), CEILING * 0.1252, 0.01);
  near(line(at, "PSD"), CEILING * 0.0698, 0.01);
  const above = lithuania.compute({ gross: 200_000 });
  near(line(above, "VSD"), CEILING * 0.1252, 0.01); // frozen at the ceiling
  near(line(above, "PSD"), 200_000 * 0.0698, 0.01); // keeps growing: 13,960
  // One more euro of pay above the ceiling costs 6.98 cents of PSD and nothing of VSD.
  const step = lithuania.compute({ gross: CEILING + 1 });
  near(line(step, "VSD"), line(at, "VSD"), 0.005);
  near(line(step, "PSD") - line(at, "PSD"), 0.0698, 0.005);
});

test("Lithuania, EUR 180,000: health insurance 12,564 on all pay, pension 17,368.91 at the ceiling, net EUR 8,861.67 a month", () => {
  const r = lithuania.compute({ gross: 180_000 });
  near(line(r, "PSD"), 12_564, 0.01);
  near(line(r, "VSD"), 138_729 * 0.1252, 0.01);
  // 20% of 83,237.40 + 25% of 55,491.60 + 32% of 41,271
  near(line(r, "Income tax"), 16_647.48 + 13_872.9 + 13_206.72, 0.01);
  near(r.net / 12, 8_861.67, 0.005); // before the fix Borgo showed 9,101.73, EUR 240.06 a month too much
  assert.equal(r.completeness.status, "complete");
});

// Finance Ministry, 2027-2029 budget presentation, slide 16: a worker on the 2026 minimum wage of EUR 1,153 a month
// takes home EUR 846.97 (GPM 81.20 after the full allowance, VSD 144.36, PSD 80.48).
test("Lithuania: the Finance Ministry's minimum-wage example, EUR 1,153 a month, nets EUR 846.97", () => {
  const r = lithuania.compute({ gross: 1_153 * 12 });
  near(r.net / 12, 846.97, 0.005);
  near(line(r, "PSD") / 12, 80.48, 0.005); // equals the Ligonių kasa's 6.98% of the minimum wage
  near(line(r, "VSD") / 12, 144.36, 0.005);
  near(line(r, "Income tax") / 12, 81.2, 0.005);
});

test("Lithuania, EUR 24,000: the reviewer's statutory case, net EUR 1,276.39 a month", () => {
  const r = lithuania.compute({ gross: 24_000 });
  // allowance 8,964 - 0.49 x (24,000 - 13,836) = 3,983.76 off the income tax base
  near(line(r, "Income tax"), (24_000 - nonTaxableAmount(24_000)) * 0.2, 0.01);
  near(r.net / 12, 1_276.39, 0.005);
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

// The Ministry of Finance's 2026 calculator functions (taxtools.mof.gov.cy), run with the three salaries of the 17 Dec 2026 review.
test("Cyprus: net a month at EUR 24,000, 48,000 and 216,000 matches the Ministry of Finance calculator", () => {
  near(cyprus.compute({ gross: 24_000 }).net / 12, 1_771.0, 0.01);
  near(cyprus.compute({ gross: 48_000 }).net / 12, 3_154.4, 0.01);
  near(cyprus.compute({ gross: 216_000 }).net / 12, 12_088.18, 0.01);
  // The calculator's taxable income and tax at EUR 48,000: 42,504 and 4,651.20 (the contributions 8.8% and 2.65% come off first).
  near(line(cyprus.compute({ gross: 48_000 }), "Income tax"), 4_651.2, 0.01);
  near(line(cyprus.compute({ gross: 216_000 }), "Income tax"), 60_108.26, 0.01);
});
