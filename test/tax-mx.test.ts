import assert from "node:assert/strict";
import { test } from "node:test";
import { ANNUAL_TABLE_2026, annualIsr, imssEmployee, mexico } from "../src/tax/mx.ts";
import { line, near } from "./tax-helpers.ts";

test("Mexico 2026: each row's fixed fee is the tax at the previous row's top (the DOF table is continuous)", () => {
  // Anexo 8, section C.II: the fixed fee of a row equals the tax accumulated by the rows below it.
  for (let i = 1; i < ANNUAL_TABLE_2026.length; i++) {
    const lower = ANNUAL_TABLE_2026[i]![0];
    near(annualIsr(lower - 0.01), ANNUAL_TABLE_2026[i]![1], 0.05); // the printed fees are rounded to cents
  }
});

test("Mexico 2026, MXN 600,000: ISR from the annual table, IMSS on the daily wage", () => {
  // Row from 424,353.98: 67,981.92 + (600,000 − 424,353.98) × 23.52% = 109,293.86
  const r = mexico.compute({ gross: 600_000 });
  near(line(r, "Income tax"), 109_293.86, 0.01);
  // Daily wage 1,643.84: 2.375% of it, plus 0.40% of the part above 3 UMA (3 × 117.31 = 351.93) = 44.21 a day
  near(line(r, "Social security"), 16_136.18, 0.05);
});

test("Mexico: the IMSS wage base stops at 25 UMA a day, so contributions stop growing", () => {
  near(imssEmployee(1_500_000), 29_191.27, 0.05);
  near(imssEmployee(3_000_000), imssEmployee(1_500_000), 0.001);
  // ISR keeps rising: top rate 35% above MXN 5,107,703.93
  near(annualIsr(6_000_000) - annualIsr(5_000_000), 0.34 * (5_107_703.93 - 5_000_000) + 0.35 * (6_000_000 - 5_107_703.93), 0.05);
});

test("Mexico: no tax below the first row's start and a flat rate replaces the table", () => {
  assert.equal(annualIsr(0), 0);
  near(line(mexico.compute({ gross: 100_000, tweak: { flatRate: 0.1 } }), "Income tax"), 10_000);
});
