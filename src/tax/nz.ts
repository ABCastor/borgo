import { completenessOf, finish, incomeTax, progressive, taxedBase, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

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

// Independent earner tax credit (IETC): NZD 520 a year for a resident whose income is NZD 24,000 to 66,000, falling by
// 13 cents for each dollar above 66,000 and gone at NZD 70,000. Not available to anyone receiving Working for Families tax
// credits, an income-tested benefit or New Zealand Superannuation. Inland Revenue, IETC page.
const IETC_MAX = 520;
const IETC_FROM = 24_000;
const IETC_FULL_TO = 66_000;
const IETC_TAPER = 0.13;

/** The independent earner tax credit for a year's income, before the question of who is entitled to it. */
export function independentEarnerCredit(income: number): number {
  if (income < IETC_FROM) return 0;
  if (income <= IETC_FULL_TO) return IETC_MAX;
  return Math.max(0, IETC_MAX - IETC_TAPER * (income - IETC_FULL_TO));
}

export const newZealand: TaxModel = {
  country: "NZ",
  year: 2026,
  reviewBy: "2027-04-01",
  currency: "NZD",
  scope: "Resident employee, tax year 2026-27: income tax on the five bands, the ACC earners' levy and, for pay of NZD 24,000 to 70,000, the independent earner tax credit for a person with no Working for Families, income-tested benefit or Superannuation. No tax-free threshold, and no compulsory pension deduction.",
  sources: [
    { label: "Inland Revenue: tax rates for individuals (from 1 April 2025)", url: "https://www.ird.govt.nz/income-tax/income-tax-for-individuals/tax-codes-and-tax-rates-for-individuals/tax-rates-for-individuals" },
    { label: "Inland Revenue: ACC earners' levy rates (1 April 2026 to 31 March 2027)", url: "https://www.ird.govt.nz/income-tax/income-tax-for-individuals/acc-clients-and-carers/acc-earners-levy-rates" },
    { label: "Inland Revenue: independent earner tax credit (NZD 520 for income of NZD 24,000 to 66,000, reducing to nil at NZD 70,000)", url: "https://www.ird.govt.nz/income-tax/income-tax-for-individuals/individual-tax-credits/independent-earner-tax-credit-ietc" },
    { label: "Inland Revenue: IR341 PAYE tax tables, April 2026 (the ME code, with the credit, and the M code)", url: "https://www.ird.govt.nz/-/media/project/ir/home/documents/forms-and-guides/ir300---ir399/ir341/ir341-apr-2026.pdf" },
  ],
  caveats: [
    "KiwiSaver is not deducted: employees are enrolled automatically but may opt out, and the contribution is paid from after-tax pay. Set a pension share to see it as saving.",
    "The independent earner tax credit (up to NZD 520 a year) is taken off the tax for pay of NZD 24,000 to 70,000, for a person with no children who is not on an income-tested benefit or Superannuation; someone who receives Working for Families tax credits cannot claim it. No Working for Families credits, no other credits, no student loan repayments.",
    "Salary is taxed as one employment source; secondary-income tax codes are not modelled.",
    "The ACC earners' levy rate and ceiling are those for 1 April 2026 to 31 March 2027, applied to the whole of the pay.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const lines = [
      { label: "Income tax", amount: incomeTax(g, input.tweak, (t) => progressive(t, RATES)) },
      { label: "ACC earners' levy", amount: Math.min(g, ACC_MAX_EARNINGS) * ACC_RATE },
    ];
    const approximations: string[] = [];
    // The credit is for income in its range. A flat-rate override replaces the schedule, so there is no schedule to credit.
    const credit = input.tweak?.flatRate === undefined ? independentEarnerCredit(taxedBase(g, input.tweak)) : 0;
    if (credit > 0) {
      if (input.children?.length) {
        approximations.push("The independent earner tax credit (up to NZD 520 a year) is not applied because a parent is likely to receive Working for Families tax credits, which rule it out; a parent who does not receive them can claim it.");
      } else {
        lines.push({ label: "Independent earner tax credit (received)", amount: -Math.min(credit, lines[0]!.amount) });
        approximations.push("The independent earner tax credit is applied on the assumption that the person receives no Working for Families tax credits, income-tested benefit or New Zealand Superannuation.");
      }
    }
    return finish(this, g, lines, tweakCaveats(input.tweak), completenessOf([], approximations));
  },
};
