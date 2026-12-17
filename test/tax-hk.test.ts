import assert from "node:assert/strict";
import { test } from "node:test";
import { hongKong, mpfEmployee } from "../src/tax/hk.ts";
import { line, near } from "./tax-helpers.ts";

test("Hong Kong 2026/27, HKD 600,000: progressive tax is lower than the standard rate", () => {
  // MPF 5% × 30,000 × 12 = 18,000 (deductible); net chargeable income 600,000 − 18,000 − 145,000 = 437,000.
  // IRD table: first 200,000 = 16,000; remainder 237,000 × 17% = 40,290. Standard rate: 582,000 × 15% = 87,300.
  const r = hongKong.compute({ gross: 600_000 });
  near(line(r, "MPF"), 18_000);
  near(line(r, "Salaries tax"), 56_290);
  near(r.net, 600_000 - 18_000 - 56_290);
});

test("Hong Kong: HKD 200,000 pays 2% and 6% bands only", () => {
  // MPF 10,000; 200,000 − 10,000 − 145,000 = 45,000 × 2% = 900
  const r = hongKong.compute({ gross: 200_000 });
  near(line(r, "MPF"), 10_000);
  near(line(r, "Salaries tax"), 900);
});

test("Hong Kong: at HKD 10 million the two-tiered standard rate (15% to HKD 5 million, 16% above) is lower", () => {
  // 9,982,000 net income: 5,000,000 × 15% + 4,982,000 × 16% = 1,547,120; progressive would be 1,654,290
  const r = hongKong.compute({ gross: 10_000_000 });
  near(line(r, "Salaries tax"), 1_547_120);
});

test("Hong Kong: pay below the basic allowance pays nothing, and MPF has a floor of HKD 7,100 a month", () => {
  const r = hongKong.compute({ gross: 80_000 });
  assert.equal(line(r, "Salaries tax"), 0);
  assert.equal(mpfEmployee(7_000 * 12), 0);
  near(mpfEmployee(7_100 * 12), 0.05 * 7_100 * 12);
  near(mpfEmployee(100_000 * 12), 18_000); // capped at HKD 30,000 a month
});
