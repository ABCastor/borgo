import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// Cyprus, resident employee, tax year 2026, under the reform that took effect on 1 January 2026.

export const RATES: Bands = [
  [22_000, 0],
  [32_000, 0.2],
  [42_000, 0.25],
  [72_000, 0.3],
  [Infinity, 0.35],
];

const SI_RATE = 0.088; // employee Social Insurance, rate fixed for 2024 to 2028
const SI_CEILING = 5_742 * 12; // maximum insurable earnings from 1 January 2026
const GESY_RATE = 0.0265; // General Healthcare System, employee
const GESY_CEILING = 180_000;

export const cyprus: TaxModel = {
  country: "CY",
  year: 2026,
  currency: "EUR",
  scope: "Resident employee, 2026: income tax on the reformed five bands (nothing up to EUR 22,000), with the employee's Social Insurance and GESY health contributions, both deductible.",
  sources: [
    { label: "Tax Department: form TD59A, 2026 income tax bands (tax-free to EUR 22,000, then 20, 25, 30 and 35%)", url: "https://www.gov.cy/media/sites/167/2026/01/TD59A-_-2026_English.pdf" },
    { label: "Ministry of Finance: 2026 income tax calculator (bands, deduction of social insurance and GESY, GESY 2.65% up to EUR 180,000)", url: "https://taxtools.mof.gov.cy/IncomeTaxCalculator" },
    { label: "Social Insurance Services: employee contribution rate of 8.8% from 1 January 2024", url: "https://www.gov.cy/ergasia-kai-koinonikes-asfaliseis/eisfores-koinonikon-asfaliseon-apo-tin-1i-ianouariou-2024" },
    { label: "Social Insurance Services: maximum insurable earnings for 2026", url: "https://sisweb.mlsi.gov.cy/anotato2025" },
    { label: "EURES Cyprus: employee contributions of 8.8% (Social Insurance) and 2.65% (GESY)", url: "https://eures.europa.eu/living-and-working/living-and-working-conditions-europe/living-and-working-conditions-cyprus_en" },
  ],
  caveats: [
    "Employee contributions are 8.8% Social Insurance on pay up to EUR 5,742 a month and 2.65% GESY up to EUR 180,000 a year; both come off taxable income. The Social Insurance ceiling page was read, the contribution rates from the EURES summary of the Social Insurance Services' scheme.",
    "No provident fund, life insurance or other relief, no non-domicile exemption, and no special defence contribution (it does not apply to salary).",
    "The employer-side contributions and the 13th salary's timing are not modelled; pay is taxed as one annual amount.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const si = Math.min(g, SI_CEILING) * SI_RATE;
    const gesy = Math.min(g, GESY_CEILING) * GESY_RATE;
    const base = Math.max(0, g - si - gesy);
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: incomeTax(base, input.tweak, (t) => progressive(t, RATES)) },
        { label: "Social Insurance", amount: si },
        { label: "GESY (health)", amount: gesy },
      ],
      tweakCaveats(input.tweak),
      completenessOf(),
    );
  },
};
