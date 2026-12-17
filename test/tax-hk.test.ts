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

// IRD examples and calculator (17 Dec 2026 review): net a month for the reviewer's three salaries, with the IRD calculator's
// annual tax of 0, 21,950 and 910,000 and the employee's MPF of 0, 18,000 and 18,000 supplied to it.
test("Hong Kong: the IRD calculator's annual tax at HKD 84,000, 398,000 and 6,018,000, and the IRD's own worked example", () => {
  const cases: [number, number, number, number][] = [
    [84_000, 0, 0, 7_000],
    [398_000, 21_950, 18_000, 29_837.5],
    [6_018_000, 910_000, 18_000, 424_166.67],
  ];
  for (const [gross, tax, mpf, net] of cases) {
    const r = hongKong.compute({ gross });
    near(line(r, "Salaries tax"), tax, 0.01);
    near(line(r, "MPF"), mpf, 0.01);
    near(r.net / 12, net, 0.01);
  }
  // IRD example 1 (2026/27): net income of HKD 380,000 before the allowance gives tax of HKD 21,950. 398,000 less 18,000 of MPF is that income.
  near(line(hongKong.compute({ gross: 398_000 }), "Salaries tax"), 21_950, 0.01);
});
