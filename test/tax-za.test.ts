import assert from "node:assert/strict";
import { test } from "node:test";
import { RATES, southAfrica } from "../src/tax/za.ts";
import { progressive } from "../src/tax/common.ts";
import { line, near } from "./tax-helpers.ts";

test("South Africa 2027: the SARS table's printed base amounts follow from the bands", () => {
  // SARS: 44,118 + 26% above 245,100, ..., 666,339 + 45% above 1,878,600
  near(progressive(245_100, RATES), 44_118, 0.5);
  near(progressive(383_100, RATES), 79_998, 0.5);
  near(progressive(530_200, RATES), 125_599, 0.5);
  near(progressive(695_800, RATES), 185_215, 0.5);
  near(progressive(887_000, RATES), 259_783, 0.5);
  near(progressive(1_878_600, RATES), 666_339, 0.5);
});

test("South Africa: income up to the R99,000 threshold pays no tax after the R17,820 rebate", () => {
  near(line(southAfrica.compute({ gross: 99_000 }), "Income tax"), 0, 0.01);
  near(line(southAfrica.compute({ gross: 120_000 }), "Income tax"), 120_000 * 0.18 - 17_820);
});

test("South Africa, ZAR 600,000: 125,599 + 36% above 530,200, less the rebate; UIF stops at R212,544 of pay", () => {
  const r = southAfrica.compute({ gross: 600_000 });
  near(line(r, "Income tax"), 125_599 + (600_000 - 530_200) * 0.36 - 17_820, 0.5); // 132,907
  near(line(r, "UIF"), 2_125.44);
});
