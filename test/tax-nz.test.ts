import assert from "node:assert/strict";
import { test } from "node:test";
import { independentEarnerCredit, newZealand } from "../src/tax/nz.ts";
import { line, near } from "./tax-helpers.ts";

test("New Zealand 2026-27, NZD 100,000: five bands from the IRD rate table, then the ACC levy", () => {
  // 15,600 × 10.5% + 37,900 × 17.5% + 24,600 × 30% + 21,900 × 33% = 1,638 + 6,632.50 + 7,380 + 7,227
  const r = newZealand.compute({ gross: 100_000 });
  near(line(r, "Income tax"), 22_877.5);
  near(line(r, "ACC"), 1_750); // 1.75%
  near(r.net, 75_372.5);
});

test("New Zealand: NZD 60,000 reaches the 30% band", () => {
  const r = newZealand.compute({ gross: 60_000 });
  near(line(r, "Income tax"), 10_220.5); // 1,638 + 6,632.50 + 6,500 × 30%
});

test("New Zealand: the ACC levy stops at the published maximum, NZD 2,741.22 on earnings of NZD 156,641", () => {
  const r = newZealand.compute({ gross: 250_000 });
  near(line(r, "ACC"), 2_741.22, 0.01); // IRD: maximum levy payable 1 April 2026 to 31 March 2027
  near(line(r, "Income tax"), 76_577.5); // top band: 180,000 → 250,000 at 39%
});

test("New Zealand: a flat rate replaces the schedule and the levy stays", () => {
  const r = newZealand.compute({ gross: 100_000, tweak: { flatRate: 0.2 } });
  near(line(r, "Income tax"), 20_000);
  near(line(r, "ACC"), 1_750);
});

// The independent earner tax credit, Inland Revenue: NZD 520 for income of 24,000 to 66,000, falling 13 cents a dollar to nil at 70,000.
test("New Zealand: the independent earner tax credit by income", () => {
  assert.equal(independentEarnerCredit(23_999), 0);
  assert.equal(independentEarnerCredit(24_000), 520);
  assert.equal(independentEarnerCredit(66_000), 520);
  near(independentEarnerCredit(68_000), 520 - 0.13 * 2_000, 0.001); // 260
  near(independentEarnerCredit(70_000), 0, 0.001);
  assert.equal(independentEarnerCredit(100_000), 0);
});

test("New Zealand: the reviewer's salary cases, set against the IR341 payroll tables (code ME, with the credit)", () => {
  // IR341 withholding with code ME at 4,000 and 5,000 a month is 635.65 and 895.87 (ACC included): pay less that is take-home.
  const monthly = (gross: number) => newZealand.compute({ gross }).net / 12;
  near(monthly(48_000), 4_000 - 635.65, 0.05);
  near(monthly(60_000), 5_000 - 895.87, 0.05);
  near(monthly(168_000), 9_995.14, 0.05); // no credit at this income; the reviewer's payroll figure
});

test("New Zealand: the credit is shown as a line of its own and the figure is approximate while it applies", () => {
  const r = newZealand.compute({ gross: 48_000 });
  near(line(r, "Independent earner tax credit"), -520);
  assert.equal(r.completeness.status, "approximate");
  assert.ok(r.completeness.approximations.some((a) => a.includes("Working for Families")));
  // 48,000: 15,600 × 10.5% + 32,400 × 17.5% = 7,308 of tax, less the 520 credit, plus 840 of ACC levy
  near(r.net, 48_000 - (7_308 - 520) - 840);
});

test("New Zealand: outside the credit's range the figure is complete and nothing is credited", () => {
  for (const gross of [20_000, 70_000, 168_000]) {
    const r = newZealand.compute({ gross });
    assert.equal(r.completeness.status, "complete", String(gross));
    assert.ok(!r.lines.some((l) => l.label.startsWith("Independent earner")), String(gross));
  }
});

test("New Zealand: a parent is not credited (Working for Families rules it out), and a flat rate sets the credit aside", () => {
  const parent = newZealand.compute({ gross: 48_000, children: [4] });
  assert.ok(!parent.lines.some((l) => l.label.startsWith("Independent earner")));
  assert.equal(parent.completeness.status, "approximate");
  assert.ok(parent.completeness.approximations.some((a) => a.includes("not applied")));
  const flat = newZealand.compute({ gross: 48_000, tweak: { flatRate: 0.2 } });
  assert.ok(!flat.lines.some((l) => l.label.startsWith("Independent earner")));
});
