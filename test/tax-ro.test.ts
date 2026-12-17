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

// A month of employment by hand, independent of the model: pay p, relief r (exempt from tax and from CAS and CASS), the
// personal deduction d for the half-year's minimum wage. Net pay is p less CAS, CASS and tax.
const month = (p: number, r: number, d: number) => {
  const cas = 0.25 * (p - r);
  const cass = 0.1 * (p - r);
  const tax = 0.1 * Math.max(0, p - r - cas - cass - d);
  return { cas, cass, tax, net: p - cas - cass - tax };
};

test("Romania: a person paid the first-half minimum all year gets the RON 300 relief in January to June only", () => {
  const r = romania.compute({ gross: 4_050 * 12 });
  const h1 = month(4_050, 300, 810); // pay equals the minimum wage: relief and the full 20% deduction
  const h2 = month(4_050, 0, 865); // below the July minimum of 4,325: no relief; deduction is 20% of 4,325
  near(line(r, "Income tax"), 6 * h1.tax + 6 * h2.tax, 0.01);
  near(line(r, "CAS"), 6 * h1.cas + 6 * h2.cas, 0.01);
  near(line(r, "CASS"), 6 * h1.cass + 6 * h2.cass, 0.01);
});

test("Romania: a worker at RON 4,325 all year (the reviewer's case) gets relief only from July: net 2,649.30 a month", () => {
  const r = romania.compute({ gross: 4_325 * 12 });
  const h1 = month(4_325, 0, 0.17 * 4_050); // RON 275 over the 4,050 minimum: six started steps of 50, 17% of 4,050
  const h2 = month(4_325, 200, 865); // equals the 4,325 minimum: RON 200 relief, 20% deduction
  near(r.net / 12, (h1.net + h2.net) / 2, 0.01);
  near(r.net / 12, 2_649.3, 0.01); // the reviewer's figure for the same case
  near(h2.net, 2_699.62, 0.01); // the press example for 4,325 with RON 200 relief and the RON 865 deduction (net 2,699)
  assert.equal(r.completeness.status, "approximate");
  assert.ok(r.completeness.approximations.some((a) => a.includes("minimum-wage relief") && a.includes("applied")));
});

test("Romania: the minimum wage in both halves (RON 50,250 a year) gets both reliefs", () => {
  const r = romania.compute({ gross: 6 * 4_050 + 6 * 4_325 });
  const h1 = month(4_050, 300, 810);
  const h2 = month(4_325, 200, 865);
  near(r.net, 6 * h1.net + 6 * h2.net, 0.01);
  near(line(r, "Income tax"), 6 * h1.tax + 6 * h2.tax, 0.01);
});

test("Romania: pay in the relief range but not at the minimum is approximate and not relieved; pay above it is complete", () => {
  // RON 4,400 a month: could be a RON 4,325 basic salary plus a bonus, so the relief may apply; the model does not assume it.
  const near4400 = romania.compute({ gross: 4_400 * 12 });
  assert.equal(near4400.completeness.status, "approximate");
  assert.ok(near4400.completeness.approximations.some((a) => a.includes("not applied")));
  near(line(near4400, "CAS"), 4_400 * 12 * 0.25);
  // Above RON 4,600 the relief cannot apply, and below the minimum wage it is not for a full-time worker.
  assert.equal(romania.compute({ gross: 4_700 * 12 }).completeness.status, "complete");
  assert.equal(romania.compute({ gross: 120_000 }).completeness.status, "complete");
});

test("Romania: pension contribution has no ceiling on pay from employment, so high pay is the same 25% and 10%", () => {
  // The five-average-wage ceiling belongs to unemployment-benefit recipients (arts. 143(2), 146(6)); art. 139 sets none for pay.
  const r = romania.compute({ gross: 720_000 }); // RON 60,000 a month
  near(line(r, "CAS"), 180_000);
  near(line(r, "CASS"), 72_000);
  near(r.net / 12, 35_100);
  assert.ok(!romania.caveats.some((c) => c.includes("five times the average")));
  assert.ok(!r.completeness.approximations.some((a) => a.includes("five times")));
});
