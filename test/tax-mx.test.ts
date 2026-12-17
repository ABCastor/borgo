import assert from "node:assert/strict";
import { test } from "node:test";
import { ANNUAL_TABLE_2026, MINIMUM_WAGE_DAILY_2026, annualIsr, employmentSubsidy, imssEmployee, mexico } from "../src/tax/mx.ts";
import { line, near } from "./tax-helpers.ts";

test("Mexico 2026: each row's fixed fee is the tax at the previous row's top (the DOF table is continuous)", () => {
  // Anexo 8, section C.II: the fixed fee of a row equals the tax accumulated by the rows below it.
  for (let i = 1; i < ANNUAL_TABLE_2026.length; i++) {
    const lower = ANNUAL_TABLE_2026[i]![0];
    near(annualIsr(lower - 0.01), ANNUAL_TABLE_2026[i]![1], 0.05); // the printed fees are rounded to cents
  }
});

// An independent re-derivation, written from the published values and not from the model's functions: the daily IMSS of an
// employee above the minimum wage on the UMA in force (113.14 for the 31 days of January, 117.31 for the other 334), the
// year's ISR from the annual table, and the monthly employment subsidy (15.59% of the January UMA, 15.02% of the later one,
// each times 30.4 days). Net a month = (gross - ISR - IMSS) / 12 + subsidy / 12.
const dayImss = (daily: number, uma: number) => 0.02375 * Math.min(25 * uma, daily) + 0.004 * Math.max(0, Math.min(25 * uma, daily) - 3 * uma);
const referenceNet = (gross: number, isr: number, subsidy = 0) =>
  (gross - isr - 31 * dayImss(gross / 365, 113.14) - 334 * dayImss(gross / 365, 117.31) + subsidy) / 12;
const SUBSIDY_YEAR = 0.1559 * 113.14 * 30.4 + 11 * 0.1502 * 117.31 * 30.4; // 536.20 in January and 535.65 in each later month

test("Mexico 2026, MXN 600,000: ISR from the annual table, IMSS on the daily wage with January on the 2025 UMA", () => {
  // Row from 424,353.98: 67,981.92 + (600,000 - 424,353.98) x 23.52% = 109,293.86
  const r = mexico.compute({ gross: 600_000 });
  near(line(r, "Income tax"), 109_293.86, 0.01);
  // Daily wage 1,643.84. January: 2.375% of it plus 0.40% of the part above 3 x 113.14, 44.26 a day; February on: 3 x 117.31, 44.21
  near(line(r, "Social security"), 31 * 44.2598 + 334 * 44.2084, 0.1);
  near(r.net / 12, 39_547.37, 0.01); // the reviewer's reference, before the January unit the model was 0.13 higher
  near(r.net / 12, referenceNet(600_000, 109_293.86), 0.005);
  assert.ok(!r.lines.some((l) => l.label.startsWith("Employment subsidy")), "no subsidy at this pay");
});

test("Mexico: the IMSS wage base stops at 25 UMA a day, so contributions stop growing", () => {
  // 25 x 117.31 = 2,932.75 a day, 25 x 113.14 = 2,828.50 in January: both reached well below 1,500,000 a year (4,109.59 a day)
  const cap = 31 * dayImss(2_828.5, 113.14) + 334 * dayImss(2_932.75, 117.31);
  near(imssEmployee(1_500_000), cap, 0.01);
  near(imssEmployee(3_000_000), imssEmployee(1_500_000), 0.001);
  // ISR keeps rising: top rate 35% above MXN 5,107,703.93
  near(annualIsr(6_000_000) - annualIsr(5_000_000), 0.34 * (5_107_703.93 - 5_000_000) + 0.35 * (6_000_000 - 5_107_703.93), 0.05);
});

test("Mexico, MXN 1,200,000: above the IMSS cap, net MXN 73,838.65 a month", () => {
  const r = mexico.compute({ gross: 1_200_000 });
  near(line(r, "Income tax"), 125_485.07 + (1_200_000 - 668_840.15) * 0.3, 0.01);
  near(r.net / 12, 73_838.65, 0.01); // the model showed 73,831.31 on one UMA for the whole year
  near(r.net / 12, referenceNet(1_200_000, 125_485.07 + (1_200_000 - 668_840.15) * 0.3), 0.005);
});

test("Mexico, MXN 11,000 a month: the employment subsidy of 15.02% of the monthly UMA (15.59% in January) offsets the ISR", () => {
  // Decree of 31 December 2025: pay up to MXN 11,492.66 a month, subsidy limited to the tax due.
  near(SUBSIDY_YEAR, 536.2 + 11 * 535.65, 0.05); // 6,428.35
  near(employmentSubsidy(132_000), SUBSIDY_YEAR, 1e-6);
  const r = mexico.compute({ gross: 132_000 });
  const isr = 5_051.37 + (132_000 - 86_022.12) * 0.1088;
  near(line(r, "Income tax"), isr, 0.01);
  near(line(r, "Employment subsidy"), -SUBSIDY_YEAR, 0.01);
  near(r.net / 12, 10_435.32, 0.01); // the reviewer's reference; the model showed 9,899.75 without the subsidy
  near(r.net / 12, referenceNet(132_000, isr, SUBSIDY_YEAR), 0.005);
});

test("Mexico: the subsidy stops above MXN 11,492.66 a month and never exceeds the tax due", () => {
  assert.equal(employmentSubsidy(11_492.66 * 12), employmentSubsidy(100_000)); // at the limit: still paid
  assert.equal(employmentSubsidy(11_492.67 * 12), 0); // one centavo a month over: gone
  const justOver = mexico.compute({ gross: 11_492.67 * 12 });
  assert.ok(!justOver.lines.some((l) => l.label.startsWith("Employment subsidy")));
  // At MXN 6,000 a month the ISR for the year (about MXN 4,150) is below the subsidy (6,428): the subsidy takes it to zero, no further
  const low = mexico.compute({ gross: 72_000 });
  const taxDue = line(low, "Income tax");
  assert.ok(taxDue > 0 && taxDue < SUBSIDY_YEAR);
  near(line(low, "Employment subsidy"), -taxDue, 0.005);
  near(line(low, "Income tax") + line(low, "Employment subsidy"), 0, 0.005);
  // A flat rate the person set replaces the Mexican schedule, and with it the subsidy
  assert.ok(!mexico.compute({ gross: 132_000, tweak: { flatRate: 0.1 } }).lines.some((l) => l.label.startsWith("Employment subsidy")));
});

test("Mexico: a worker on the daily minimum wage pays no IMSS (art. 36), one peso a day above pays it", () => {
  const minimumYear = MINIMUM_WAGE_DAILY_2026 * 365; // 114,989.60
  assert.equal(imssEmployee(minimumYear), 0);
  assert.equal(line(mexico.compute({ gross: minimumYear }), "Social security"), 0);
  const above = imssEmployee((MINIMUM_WAGE_DAILY_2026 + 1) * 365);
  near(above, 31 * dayImss(316.04, 113.14) + 334 * dayImss(316.04, 117.31), 0.01);
  assert.ok(above > 2_000);
  // Same salary, below the minimum (part-time at a lower daily figure): still nothing
  assert.equal(imssEmployee(50_000), 0);
});

test("Mexico: the figure is approximate, since gross pay stands in for integrated earnings", () => {
  const r = mexico.compute({ gross: 600_000 });
  assert.equal(r.completeness.status, "approximate");
  assert.ok(r.completeness.approximations.some((a) => a.includes("integrated")));
  assert.deepEqual(r.completeness.missing, []);
});

test("Mexico: no tax below the first row's start and a flat rate replaces the table", () => {
  assert.equal(annualIsr(0), 0);
  near(line(mexico.compute({ gross: 100_000, tweak: { flatRate: 0.1 } }), "Income tax"), 10_000);
});
