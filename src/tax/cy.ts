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
    { label: "Tax Department: FAQs on the 2026 tax reform (bands and deductions)", url: "https://www.gov.cy/media/sites/167/2026/05/FAQs-110526.pdf" },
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
