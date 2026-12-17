import assert from "node:assert/strict";
import { test } from "node:test";
import { india, taxAndSurcharge } from "../src/tax/in.ts";
import { line, near } from "./tax-helpers.ts";

test("India 2026-27, taxable income ₹12 lakh: the slabs add to ₹60,000 and the section 156 rebate removes all of it", () => {
  // Salary ₹12,75,000 less the ₹75,000 standard deduction; EPF 12% × ₹15,000 × 12 = ₹21,600
  const r = india.compute({ gross: 1_275_000 });
  near(line(r, "Income tax"), 0);
  near(line(r, "Provident Fund"), 21_600);
});

test("India: just above ₹12 lakh the tax is capped at the income above it (marginal relief)", () => {
  // ₹12,85,000 salary: taxable ₹12,10,000, slab tax ₹61,500, payable ₹10,000, plus 4% cess = ₹10,400
  near(line(india.compute({ gross: 1_285_000 }), "Income tax"), 10_400);
  // ₹13,50,000: taxable ₹12,75,000, slab tax ₹71,250 is below the ₹75,000 excess, plus cess = ₹74,100
  near(line(india.compute({ gross: 1_350_000 }), "Income tax"), 74_100);
});

test("India: the top slab is ₹3,00,000 plus 30% above ₹24 lakh, with 4% cess", () => {
  // The Income Tax Department's table: above ₹24,00,000 the tax is ₹3,00,000 + 30% of the excess.
  near(taxAndSurcharge(3_000_000), 480_000);
  near(line(india.compute({ gross: 3_075_000 }), "Income tax"), 480_000 * 1.04);
});

test("India: surcharge of 10% above ₹50 lakh, with marginal relief just above the threshold", () => {
  near(taxAndSurcharge(5_000_000), 1_080_000); // no surcharge at the threshold
  near(taxAndSurcharge(5_010_000), 1_080_000 + 10_000); // relief: only the income above ₹50 lakh is added
  near(taxAndSurcharge(6_000_000), 1_380_000 * 1.1); // clear of the threshold: full 10% surcharge
  // Above ₹2 crore the new regime's surcharge stops at 25% (the old regime's goes to 37%).
  near(taxAndSurcharge(250_000_000), (300_000 + 0.3 * (250_000_000 - 2_400_000)) * 1.25, 1);
});

test("India: Provident Fund stops at the ₹15,000 wage ceiling", () => {
  near(line(india.compute({ gross: 100_000_000 }), "Provident Fund"), 21_600);
  near(line(india.compute({ gross: 120_000 }), "Provident Fund"), 14_400); // below the ceiling: 12% of ₹10,000 a month
});

// Reviewer's cases (17 Dec 2026), with the salary profile of a covered domestic Provident Fund member in Bengaluru.
const monthlyNet = (gross: number, city?: string) => india.compute({ gross, city }).net / 12;

test("India: Employees' State Insurance is 0.75% of wages up to ₹21,000 a month, and nothing above it", () => {
  const r = india.compute({ gross: 240_000, city: "bangalore-in" }); // ₹20,000 a month
  near(line(r, "Employees' State Insurance"), 1_800);
  near(monthlyNet(240_000, "bangalore-in"), 18_050); // 20,000 less PF 1,800 less ESI 150, no tax, no professional tax below ₹25,000
  // At ₹21,000 a month the employee is still covered; one rupee more a month and the scheme drops out.
  near(line(india.compute({ gross: 252_000 }), "Employees' State Insurance"), 1_890);
  assert.equal(india.compute({ gross: 252_012 }).lines.some((l) => l.label.startsWith("Employees' State Insurance")), false);
});

test("India: professional tax by city, at most ₹2,500 a year", () => {
  // Bengaluru: nothing below ₹25,000 a month, then ₹200 in eleven months and ₹300 in February.
  assert.equal(india.compute({ gross: 299_988, city: "bangalore-in" }).lines.some((l) => l.label.startsWith("Professional tax")), false);
  near(line(india.compute({ gross: 300_000, city: "bangalore-in" }), "Professional tax"), 2_500);
  near(monthlyNet(1_285_000, "bangalore-in"), 104_208.33); // 104,416.67 less 2,500 / 12
  near(monthlyNet(6_075_000, "bangalore-in"), 372_681.67);
  // Mumbai: ₹175 a month for men on ₹7,501 to ₹10,000, then the full ₹2,500 above ₹10,000.
  near(line(india.compute({ gross: 12 * 9_000, city: "mumbai-in" }), "Professional tax"), 2_100);
  near(line(india.compute({ gross: 12 * 10_001, city: "mumbai-in" }), "Professional tax"), 2_500);
  assert.equal(india.compute({ gross: 12 * 7_500, city: "mumbai-in" }).lines.some((l) => l.label.startsWith("Professional tax")), false);
  // Delhi levies none.
  assert.equal(india.compute({ gross: 1_285_000, city: "delhi-in" }).lines.some((l) => l.label.startsWith("Professional tax")), false);
  near(monthlyNet(1_285_000, "delhi-in"), 104_416.67);
});

test("India: the figure stays approximate, and each assumption is named", () => {
  const bangalore = india.compute({ gross: 1_285_000, city: "bangalore-in" }).completeness;
  assert.equal(bangalore.status, "approximate");
  assert.ok(bangalore.approximations.some((a) => a.includes("Provident Fund") && a.includes("₹15,000")));
  assert.ok(!bangalore.approximations.some((a) => a.includes("professional tax")));
  const unknown = india.compute({ gross: 1_285_000, city: "pune-in" }).completeness;
  assert.equal(unknown.status, "approximate");
  assert.ok(unknown.approximations.some((a) => a.includes("professional tax") && a.includes("₹2,500")));
  assert.ok(india.compute({ gross: 240_000, city: "bangalore-in" }).completeness.approximations.some((a) => a.includes("Employees' State Insurance")));
  assert.ok(india.compute({ gross: 12 * 12_000, city: "mumbai-in" }).completeness.approximations.some((a) => a.includes("women")));
  // The universal-minimum wording is gone: the caveats say who pays on a larger base.
  assert.ok(!india.caveats.some((c) => c.includes("compulsory minimum")));
  assert.ok(india.caveats.some((c) => c.includes("international worker")));
});
