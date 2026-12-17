import assert from "node:assert/strict";
import { test } from "node:test";
import { brazil, inssMonthly, irrfMonthly } from "../src/tax/br.ts";
import { line, near } from "./tax-helpers.ts";

// The five worked examples published by Receita Federal for the Lei 15.270/2025 reduction (January 2026 salaries).
test("Brazil: Receita Federal's worked examples of the 2026 IRRF with the reduction", () => {
  near(irrfMonthly(3_036, 257.73), 0, 0.005); // example 1: base 2,428.00, first band
  near(irrfMonthly(4_000, 373.41), 0, 0.005); // example 2: 114.76 less a reduction of 114.76
  near(irrfMonthly(5_000, 509.6), 0, 0.005); // example 3: 312.89 less 312.89
  near(irrfMonthly(6_000, 649.6), 382.88, 0.005); // example 4: 562.63 less 179.75
  near(irrfMonthly(7_607.2, 0), 1_016.27, 0.005); // example 5: no reduction above R$ 7,350
});

test("Brazil: the INSS bands add up to the 2026 maximum at the ceiling of R$ 8,475.55", () => {
  near(inssMonthly(1_621), 121.575, 0.001);
  // 7.5% of 1,621 + 9% of 1,281.84 + 12% of 1,451.43 + 14% of 4,121.28
  near(inssMonthly(8_475.55), 988.0889, 0.01);
  near(inssMonthly(20_000), inssMonthly(8_475.55), 1e-9);
});

test("Brazil, BRL 130,000 a year (thirteen payments of R$ 10,000): income tax on the 2026 table and INSS at the ceiling", () => {
  const r = brazil.compute({ gross: 130_000 });
  // Each payment: INSS at the 8,475.55 ceiling, then base 10,000 − 988.09 = 9,011.91 × 27.5% − 908.73 = 1,569.58
  near(line(r, "INSS"), 13 * 988.0889, 0.2);
  near(line(r, "Income tax"), 13 * (9_011.9111 * 0.275 - 908.73), 0.2);
  near(r.net, 130_000 - 13 * 988.0889 - 13 * (9_011.9111 * 0.275 - 908.73), 0.5);
});

test("Brazil: the 13th salary is worked out on its own, so BRL 60,000 as thirteen equal payments nets BRL 4,515.03 a month", () => {
  // The reviewer's isolation (17 Dec 2026): 60,000 / 13 = 4,615.38 a payment, INSS about 447.67 a payment, no withholding
  // (base 4,615.38 − 607.20 simplified discount = 4,008.18: tax 226.4, the reduction of up to 312.89 takes it to zero).
  const r = brazil.compute({ gross: 60_000 });
  near(line(r, "INSS") / 13, 447.67, 0.01);
  near(line(r, "Income tax"), 0, 0.005);
  near(r.net / 12, 4_515.03, 0.05);
  // Spread over twelve months, as the model did before, the same package showed 4,498.49: 16.54 a month too little.
  near(r.net / 12 - 4_498.49, 16.54, 0.05);
});

test("Brazil: the withholding and the contribution are separate lines, each checked on its own", () => {
  const r = brazil.compute({ gross: 13 * 6_000 }); // thirteen payments of R$ 6,000: the Receita Federal example 4 salary
  near(line(r, "INSS") / 13, inssMonthly(6_000), 0.01); // lines are rounded to the cent
  near(line(r, "Income tax") / 13, irrfMonthly(6_000, inssMonthly(6_000)), 0.01);
  assert.equal(r.completeness.status, "approximate");
  assert.ok(r.completeness.approximations.some((a) => a.includes("thirteen equal payments")));
});
