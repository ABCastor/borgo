import { finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// New Zealand, resident employee, tax year 1 April 2026 to 31 March 2027. Rates are the ones Inland Revenue lists
// "from 1 April 2025", still the current schedule.

export const RATES: Bands = [
  [15_600, 0.105],
  [53_500, 0.175],
  [78_100, 0.3],
  [180_000, 0.33],
  [Infinity, 0.39],
];

// ACC earners' levy, 1 April 2026 to 31 March 2027: 1.75% (GST included) on earnings up to the annual maximum.
const ACC_RATE = 0.0175;
const ACC_MAX_EARNINGS = 156_641;

export const newZealand: TaxModel = {
  country: "NZ",
  year: 2026,
  reviewBy: "2027-04-01",
  currency: "NZD",
  scope: "Resident employee, tax year 2026-27: income tax on the five bands and the ACC earners' levy. No tax-free threshold, and no compulsory pension deduction.",
  sources: [
    { label: "Inland Revenue: tax rates for individuals (from 1 April 2025)", url: "https://www.ird.govt.nz/income-tax/income-tax-for-individuals/tax-codes-and-tax-rates-for-individuals/tax-rates-for-individuals" },
    { label: "Inland Revenue: ACC earners' levy rates (1 April 2026 to 31 March 2027)", url: "https://www.ird.govt.nz/income-tax/income-tax-for-individuals/acc-clients-and-carers/acc-earners-levy-rates" },
  ],
  caveats: [
    "KiwiSaver is not deducted: employees are enrolled automatically but may opt out, and the contribution is paid from after-tax pay. Set a pension share to see it as saving.",
    "No Working for Families tax credits, no independent earner or other credits, no student loan repayments.",
    "Salary is taxed as one employment source; secondary-income tax codes are not modelled.",
    "The ACC earners' levy rate and ceiling are those for 1 April 2026 to 31 March 2027, applied to the whole of the pay.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: incomeTax(g, input.tweak, (t) => progressive(t, RATES)) },
        { label: "ACC earners' levy", amount: Math.min(g, ACC_MAX_EARNINGS) * ACC_RATE },
      ],
      tweakCaveats(input.tweak),
    );
  },
};
