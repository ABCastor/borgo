import { finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// Hong Kong, resident employee, year of assessment 2026/27 (income from 1 April 2026 to 31 March 2027). Salaries tax
// is the lower of the progressive tax on net chargeable income and the standard rate on net income.

export const PROGRESSIVE: Bands = [
  [50_000, 0.02],
  [100_000, 0.06],
  [150_000, 0.1],
  [200_000, 0.14],
  [Infinity, 0.17],
];
const BASIC_ALLOWANCE = 145_000; // 2026/27 and onwards
const STANDARD_TIERS: Bands = [
  [5_000_000, 0.15],
  [Infinity, 0.16],
];
const MPF_DEDUCTION_LIMIT = 18_000; // mandatory contributions to recognised retirement schemes

// MPF: 5% of relevant income, no employee contribution below 7,100 a month, none on the part above 30,000 a month.
const MPF_RATE = 0.05;
const MPF_MIN_MONTHLY = 7_100;
const MPF_MAX_MONTHLY = 30_000;

/** The employee's mandatory MPF contribution for a year of equal monthly pay. */
export function mpfEmployee(gross: number): number {
  const monthly = gross / 12;
  if (monthly < MPF_MIN_MONTHLY) return 0;
  return 12 * MPF_RATE * Math.min(monthly, MPF_MAX_MONTHLY);
}

export const hongKong: TaxModel = {
  country: "HK",
  year: 2026,
  reviewBy: "2027-04-01",
  currency: "HKD",
  scope: "Resident employee, year of assessment 2026/27, single, no dependants: salaries tax at the lower of progressive and standard rate, with the basic allowance and the mandatory MPF deduction, plus the employee's MPF contribution.",
  sources: [
    { label: "IRD: allowances, deductions and tax rate table (PAM 61, August 2026)", url: "https://www.ird.gov.hk/eng/pdf/pam61e.pdf" },
    { label: "IRD: a guide to Salaries Tax", url: "https://www.ird.gov.hk/eng/pdf/pam39e.pdf" },
    { label: "MPFA: mandatory contributions for employees", url: "https://www.mpfa.org.hk/en/mpf-system/mandatory-contributions/employees" },
  ],
  caveats: [
    "Single person with the basic allowance only: no married person's, child, dependent parent, home loan interest or rent deductions.",
    "The one-off tax reduction the Government has granted in recent years is not applied: none is announced for 2026/27.",
    "MPF is the employee's 5% on pay between HKD 7,100 and HKD 30,000 a month, treated as twelve equal monthly payments; no contribution is due below HKD 7,100 a month.",
    "Hong Kong has no tax on capital gains, dividends or interest, and no sales tax; this model covers pay only.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const mpf = mpfEmployee(g);
    const deductible = Math.min(mpf, MPF_DEDUCTION_LIMIT);
    const tax = incomeTax(g, input.tweak, (t) => {
      const net = Math.max(0, t - deductible);
      const progressiveTax = progressive(Math.max(0, net - BASIC_ALLOWANCE), PROGRESSIVE);
      return Math.min(progressiveTax, progressive(net, STANDARD_TIERS));
    });
    return finish(
      this,
      g,
      [
        { label: "Salaries tax", amount: tax },
        { label: "MPF contribution (employee)", amount: mpf },
      ],
      tweakCaveats(input.tweak),
    );
  },
};
