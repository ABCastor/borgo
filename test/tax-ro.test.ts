import assert from "node:assert/strict";
import { test } from "node:test";
import { personalDeduction, romania } from "../src/tax/ro.ts";
import { line, near } from "./tax-helpers.ts";

test("Romania 2026, RON 10,000 a month: CAS 25%, CASS 10%, income tax 10% of what is left, net 5,850", () => {
  const r = romania.compute({ gross: 120_000 });
  near(line(r, "CAS"), 30_000);
  near(line(r, "CASS"), 12_000);
  near(line(r, "Income tax"), 7_800); // 10% × (120,000 − 42,000)
  near(r.net, 70_200); // 5,850 × 12
});

test("Romania: the personal deduction is 20% of the minimum wage at the minimum wage and fades by 0.5 points per RON 50 above it", () => {
  near(personalDeduction(4_050, 4_050), 810);
  near(personalDeduction(4_100, 4_050), 4_050 * 0.195);
  near(personalDeduction(4_150, 4_050), 4_050 * 0.19);
  near(personalDeduction(6_050, 4_050), 0); // the minimum wage plus RON 2,000: 40 steps, 0%
  near(personalDeduction(8_000, 4_050), 0);
});

test("Romania: a person on the minimum wage in the first half pays tax only on pay after contributions and the deduction", () => {
  const r = romania.compute({ gross: 4_050 * 12 });
  // base per month 4,050 − 1,012.50 − 405 − deduction (810 until June, 4,325 × 20% = 865 from July at pay 4,050 ≤ min wage)
  near(line(r, "Income tax"), 6 * 0.1 * (4_050 - 1_417.5 - 810) + 6 * 0.1 * (4_050 - 1_417.5 - 865), 0.01);
});
