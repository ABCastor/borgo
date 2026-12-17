import assert from "node:assert/strict";
import { test } from "node:test";
import { newZealand } from "../src/tax/nz.ts";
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
