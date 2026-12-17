import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// South Africa, employee under 65, tax year 1 March 2026 to 28 February 2027 ("2027 tax year"), SARS rates of tax.

export const RATES: Bands = [
  [245_100, 0.18],
  [383_100, 0.26],
  [530_200, 0.31],
  [695_800, 0.36],
  [887_000, 0.39],
  [1_878_600, 0.41],
  [Infinity, 0.45],
];

const PRIMARY_REBATE = 17_820;
const UIF_RATE = 0.01; // employee share
const UIF_CEILING = 212_544; // R17,712 a month, in force since 1 June 2021

export const southAfrica: TaxModel = {
  country: "ZA",
  year: 2026,
  reviewBy: "2027-03-01",
  currency: "ZAR",
  scope: "Employee under 65, tax year 2027 (1 March 2026 to 28 February 2027): income tax on the seven SARS bands less the primary rebate, and the employee's 1% UIF contribution up to the monthly ceiling.",
  sources: [
    { label: "SARS: rates of tax for individuals, 2027 tax year, rebates and thresholds", url: "https://www.sars.gov.za/tax-rates/income-tax/rates-of-tax-for-individuals/" },
    { label: "SARS: Unemployment Insurance Fund contribution and ceiling", url: "https://www.sars.gov.za/types-of-tax/unemployment-insurance-fund/" },
    { label: "SARS: monthly PAYE deduction tables for the 2027 tax year (tax of R329, R4,682 and R6,973 on monthly pay of R10,080, R30,003 and R37,704)", url: "https://www.sars.gov.za/wp-content/uploads/Docs/PAYE/Tables/tables2026/PAYE-GEN-01-G01-A03-Monthly-Tax-Deduction-Tables-2027-External-Annexure.pdf" },
  ],
  caveats: [
    "No retirement-fund, medical-scheme or other deductions, no medical tax credit: the figure is tax on the whole salary with the primary rebate only.",
    "Under-65 rebate only; the secondary and tertiary rebates for older earners are not modelled.",
    "The Skills Development Levy and the employer's UIF share are paid by the employer and are not in the figure.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: incomeTax(g, input.tweak, (t) => Math.max(0, progressive(t, RATES) - PRIMARY_REBATE)) },
        { label: "UIF", amount: Math.min(g, UIF_CEILING) * UIF_RATE },
      ],
      tweakCaveats(input.tweak),
      completenessOf(),
    );
  },
};
