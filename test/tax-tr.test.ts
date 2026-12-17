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
