import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// India, resident salaried employee, tax year 1 April 2026 to 31 March 2027 under the new tax regime (section 202
// of the Income-tax Act, 2025), which is the default.

export const SLABS: Bands = [
  [400_000, 0],
  [800_000, 0.05],
  [1_200_000, 0.1],
  [1_600_000, 0.15],
  [2_000_000, 0.2],
  [2_400_000, 0.25],
  [Infinity, 0.3],
];
const STANDARD_DEDUCTION = 75_000;
const REBATE_LIMIT = 1_200_000; // rebate up to ₹60,000 where taxable income is up to ₹12 lakh
const REBATE_MAX = 60_000;
const CESS = 0.04;

// Surcharge on the tax, new regime: 10% above ₹50 lakh, 15% above ₹1 crore, 25% above ₹2 crore (the new regime's cap),
// with marginal relief: tax plus surcharge never exceeds the tax at the threshold plus the income above it.
const SURCHARGE: readonly (readonly [number, number])[] = [
  [20_000_000, 0.25],
  [10_000_000, 0.15],
  [5_000_000, 0.1],
];

/** Income tax and surcharge (before cess) on taxable income, with the section 156 rebate and marginal reliefs. */
export function taxAndSurcharge(taxable: number): number {
  const base = progressive(taxable, SLABS);
  if (taxable <= REBATE_LIMIT) return Math.max(0, base - REBATE_MAX);
  // Marginal relief on the rebate: just above ₹12 lakh the tax cannot exceed the income above ₹12 lakh.
  const afterRebate = Math.min(base, taxable - REBATE_LIMIT);
  if (taxable <= SURCHARGE[SURCHARGE.length - 1]![0]) return afterRebate;
  const row = SURCHARGE.find(([from]) => taxable > from)!;
  const withSurcharge = base * (1 + row[1]);
  // Marginal relief: what is due above the threshold's own total (tax at the threshold, with the surcharge of the band below it) cannot exceed the income above the threshold.
  const lower = SURCHARGE.find(([from]) => from < row[0]);
  const atThreshold = progressive(row[0], SLABS) * (1 + (lower ? lower[1] : 0));
  return Math.min(withSurcharge, atThreshold + (taxable - row[0]));
}

// Employees' Provident Fund: 12% of wages up to the ₹15,000 a month wage ceiling is the compulsory minimum.
const EPF_RATE = 0.12;
const EPF_CEILING_MONTHLY = 15_000;

export const india: TaxModel = {
  country: "IN",
  year: 2026,
  reviewBy: "2027-04-01",
  currency: "INR",
  scope: "Resident salaried employee, tax year 2026-27, new tax regime: slabs, ₹75,000 standard deduction, rebate up to ₹12 lakh, surcharge and 4% cess, and the compulsory minimum Employees' Provident Fund contribution.",
  sources: [
    { label: "Income-tax Act, 2025, section 202: new tax regime slabs (Income Tax Department)", url: "https://wm.incometaxindia.gov.in/w/section-202-78" },
    { label: "Income Tax Department: ITR-2 FAQ, rebate raised to ₹60,000 up to ₹12 lakh", url: "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/itr-2/itr-2-faqs" },
    { label: "Income Tax Department: salaried individuals, slab amounts, surcharge rates and 4% cess", url: "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1" },
    { label: "EPFO: employees' contribution of 12% of wages up to the ₹15,000 ceiling (not re-read on 17 Dec 2026: the site refused automated access)", url: "https://www.epfindia.gov.in/site_en/Contribution.php" },
    { label: "Karnataka Commercial Taxes Department: professional tax, February 2026 at ₹300", url: "https://ptax.karnataka.gov.in/ptemployer/FAQ" },
  ],
  caveats: [
    "New regime only (the default): no HRA, 80C, home loan or other deductions of the old regime. The ₹75,000 standard deduction is taken in full.",
    "Provident Fund is the compulsory 12% on the first ₹15,000 of monthly wages (₹21,600 a year). Many employers contribute 12% of a larger basic pay; that is not modelled and is not deductible in the new regime.",
    "State professional tax is not included: Karnataka sets ₹200 a month and ₹300 in February (Commercial Taxes Department notification of 15 April 2025); other states set their own.",
    "Employer NPS contributions, gratuity and the employer's share of the Provident Fund are not part of this take-home figure.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const epf = Math.min(g / 12, EPF_CEILING_MONTHLY) * 12 * EPF_RATE;
    const tax = incomeTax(g, input.tweak, (t) => {
      const taxable = Math.max(0, t - STANDARD_DEDUCTION);
      return taxAndSurcharge(taxable) * (1 + CESS);
    });
    return finish(
      this,
      g,
      [
        { label: "Income tax, surcharge and cess", amount: tax },
        { label: "Provident Fund (employee, compulsory minimum)", amount: epf },
      ],
      tweakCaveats(input.tweak),
      completenessOf(
        [],
        [
          "Provident Fund is the compulsory minimum, 12% of the first ₹15,000 of monthly wages; many employers contribute 12% of a larger basic pay.",
          "State professional tax is left out (Karnataka sets ₹200 a month, ₹300 in February, other states their own); it is a few thousand rupees a year.",
        ],
      ),
    );
  },
};
