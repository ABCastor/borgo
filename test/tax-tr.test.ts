import assert from "node:assert/strict";
import { test } from "node:test";
import { progressive } from "../src/tax/common.ts";
import { turkey, WAGE_RATES } from "../src/tax/tr.ts";
import { line, near } from "./tax-helpers.ts";

test("Turkey 2026: the wage schedule reproduces the published cumulative amounts", () => {
  // GİB: 400,000 → 70,500 TL; wage income 1,500,000 → 367,500; 5,300,000 → 1,697,500
  near(progressive(190_000, WAGE_RATES), 28_500);
  near(progressive(400_000, WAGE_RATES), 70_500);
  near(progressive(1_500_000, WAGE_RATES), 367_500);
  near(progressive(5_300_000, WAGE_RATES), 1_697_500);
});

test("Turkey: a minimum-wage year pays no income or stamp tax and nets the published TRY 28,075.50 a month", () => {
  const r = turkey.compute({ gross: 33_030 * 12 });
  near(line(r, "Income tax"), 0, 0.01);
  near(line(r, "Stamp tax"), 0, 0.01);
  near(r.net / 12, 28_075.5, 0.01);
});

test("Turkey, TRY 1,200,000: SGK 15%, schedule less the minimum-wage exemption, stamp tax", () => {
  const r = turkey.compute({ gross: 1_200_000 });
  near(line(r, "SGK"), 180_000);
  // base 1,020,000: 28,500 + 42,000 + 620,000 × 27% = 237,900, less the exemption of 57,881.23 (the published monthly amounts add up to it)
  near(line(r, "Income tax"), 237_900 - (6 * 4_211.33 + 4_537.75 + 5 * 5_615.1), 0.1);
  near(line(r, "Stamp tax"), 1_200_000 * 0.00759 - 12 * 250.7, 0.05); // the published monthly exemption, 250.70, is rounded
});

test("Turkey: SGK premiums stop at the monthly ceiling of TRY 297,270", () => {
  const r = turkey.compute({ gross: 6_000_000 });
  near(line(r, "SGK"), 297_270 * 12 * 0.15, 0.01);
  assert.ok(r.net > 0 && r.net < r.gross);
});

// Reviewer's cases (17 Dec 2026): the Ministry of Labour's 2026 minimum-wage payslip and the published cumulative tariff.
test("Turkey: the minimum-wage exemption is TRY 57,881.20 a year, from the tariff and not from the 57,881.23 of an earlier comment", () => {
  // 12 × 33,030 gross less the employee's 15% is 336,906: 28,500 + 20% of 146,906.
  near(progressive(396_360 * 0.85, WAGE_RATES), 57_881.2, 0.005);
  near(turkey.compute({ gross: 396_360 }).net / 12, 28_075.5, 0.005); // the payslip's net
});

test("Turkey: net a month at TRY 396,360, 1,200,000 and 4,200,000 matches the reviewer's tariff-based references", () => {
  near(turkey.compute({ gross: 396_360 }).net / 12, 28_075.5, 0.01);
  near(turkey.compute({ gross: 1_200_000 }).net / 12, 69_490.13, 0.01);
  near(turkey.compute({ gross: 4_200_000 }).net / 12, 214_058.81, 0.01);
  // The 4,200,000 case sits on the SGK ceiling: the premium is 15% of 297,270 = 44,590.50 a month at most.
  near(line(turkey.compute({ gross: 4_200_000 }), "SGK") / 12, 44_590.5, 0.01); // 350,000 a month of pay, premium on 297,270
});
