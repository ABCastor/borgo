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
