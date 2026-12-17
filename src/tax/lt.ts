import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

// Lithuania, resident employee, 2026. Gyventojų pajamų mokestis (GPM) rates are tied to the average wage (VDU),
// which for 2026 is EUR 2,312.15 a month; contributions are Sodra's VSD and the health insurance PSD.

const VDU = 2_312.15;
const BAND_1 = 36 * VDU; // 83,237.40: 20% up to here
const BAND_2 = 60 * VDU; // 138,729: 25% up to here, 32% above, and the ceiling for contributions

const GPM_BANDS = [
  [BAND_1, 0.2],
  [BAND_2, 0.25],
  [Infinity, 0.32],
] as const;

// Non-taxable income (NPD) for 2026: EUR 747 a month up to the minimum monthly wage of EUR 1,153, reduced by 0.49 of
// every euro above it; annual form below. It is gone well before the 25% band, so the bands apply to gross.
const NPD_FULL = 747 * 12; // 8,964
const NPD_THRESHOLD = 1_153 * 12; // 13,836
const NPD_TAPER = 0.49;

export function nonTaxableAmount(gross: number): number {
  return Math.max(0, gross <= NPD_THRESHOLD ? NPD_FULL : NPD_FULL - NPD_TAPER * (gross - NPD_THRESHOLD));
}

const VSD = 0.1252; // pension and social insurance, employee
const PSD = 0.0698; // health insurance, employee

// The bands are measured on the taxed amount after the non-taxable allowance, which is gone before the first band ends.
export const gpm = (taxable: number): number => progressive(taxable, GPM_BANDS);

export const lithuania: TaxModel = {
  country: "LT",
  year: 2026,
  currency: "EUR",
  scope: "Resident employee, 2026: income tax (GPM) on three bands tied to the average wage with the non-taxable amount (NPD), and the employee's Sodra pension (VSD) and health (PSD) contributions up to the 60-wage ceiling.",
  sources: [
    { label: "VMI: Gyventojų pajamų mokesčio įstatymo pakeitimai nuo 2026-01-01 (rates and thresholds)", url: "https://www.vmi.lt/evmi/documents/20142/391071/Mokes%C4%8Di%C5%B3+%C4%AFstatymo+pakeitimai+nuo+2026-01-01.pdf" },
    { label: "KPMG Lithuania: 2026 bands, 83,237.40 and 138,729 EUR", url: "https://kpmg.com/lt/lt/izvalgos/mokesciu-ir-teises-naujienlaiskiai/2026-sausis.html" },
  ],
  caveats: [
    "The non-taxable amount is the one for a person whose pay is the only income, at the 2026 rule: EUR 747 a month up to EUR 1,153, then reduced by 0.49 of each euro above it. Extra allowances (disability, several children) are not included.",
    "The employee contribution rates are the 12.52% pension and 6.98% health rates, applied to pay up to 60 times the average wage; they are not deducted from the income tax base.",
    "No voluntary pension (third pillar) relief or child allowances.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const npd = nonTaxableAmount(g);
    const base = g - npd;
    const insured = Math.min(g, BAND_2);
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: incomeTax(base, input.tweak, gpm) },
        { label: "VSD pension and social insurance", amount: insured * VSD },
        { label: "PSD health insurance", amount: insured * PSD },
      ],
      tweakCaveats(input.tweak),
      completenessOf(),
    );
  },
};
