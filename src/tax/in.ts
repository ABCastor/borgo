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

// Employees' Provident Fund: 12% of wages. A covered domestic member contributes on at most the ₹15,000 a month wage
// ceiling; a covered international worker has no ceiling, and some specified establishments pay 10%. The model takes the
// ordinary domestic member, with gross standing in for basic pay.
const EPF_RATE = 0.12;
const EPF_CEILING_MONTHLY = 15_000;

// Employees' State Insurance: the employee's 0.75% of all wages, for an employee of a covered establishment (10 or more
// workers) whose wages are up to ₹21,000 a month. Above that wage the employee is outside the scheme altogether.
const ESI_RATE = 0.0075;
const ESI_CEILING_MONTHLY = 21_000;

type ProfessionalTax = { state: string; annual: (monthly: number) => number; note?: (monthly: number) => string | undefined };

// State professional tax is set by each state and capped at ₹2,500 a person a year (Constitution, Article 276(2)).
// Keyed by city id: the cities carry no state field.
const PROFESSIONAL_TAX: Readonly<Record<string, ProfessionalTax>> = {
  // Karnataka: nothing below ₹25,000 a month; from there ₹200 in eleven months and ₹300 in February (notification of 15 April 2025).
  "bangalore-in": { state: "Karnataka", annual: (m) => (m >= 25_000 ? 2_500 : 0) },
  // Maharashtra, men: nothing up to ₹7,500 a month, ₹175 a month for ₹7,501 to ₹10,000, then ₹200 in eleven months and ₹300 in February.
  // Women are exempt up to ₹25,000 a month; the model does not know the sex of the earner and uses the men's schedule.
  "mumbai-in": {
    state: "Maharashtra",
    annual: (m) => (m > 10_000 ? 2_500 : m > 7_500 ? 175 * 12 : 0),
    note: (m) => (m > 7_500 && m <= 25_000 ? "Maharashtra exempts women earning up to ₹25,000 a month from professional tax; this figure uses the schedule for men." : undefined),
  },
  // The National Capital Territory of Delhi levies no professional tax.
  "delhi-in": { state: "Delhi", annual: () => 0 },
};

export const india: TaxModel = {
  country: "IN",
  year: 2026,
  reviewBy: "2027-04-01",
  currency: "INR",
  scope: "Resident salaried employee, tax year 2026-27, new tax regime: slabs, ₹75,000 standard deduction, rebate up to ₹12 lakh, surcharge and 4% cess, the employee's Provident Fund (domestic member, ₹15,000 wage ceiling), Employees' State Insurance for wages up to ₹21,000 a month, and state professional tax for Bengaluru, Mumbai and Delhi.",
  sources: [
    { label: "Income-tax Act, 2025, section 202: new tax regime slabs (Income Tax Department)", url: "https://wm.incometaxindia.gov.in/w/section-202-78" },
    { label: "Income Tax Department: ITR-2 FAQ, rebate raised to ₹60,000 up to ₹12 lakh", url: "https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/itr-2/itr-2-faqs" },
    { label: "Income Tax Department: salaried individuals, slab amounts, surcharge rates and 4% cess", url: "https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1" },
    { label: "EPFO: contribution rates (12%, 10% in specified cases; ₹15,000 wage ceiling for a domestic member, none for an international worker)", url: "https://pmvbry.epfindia.gov.in/wp-content/themes/epfo-child/assets/pdfs/ContributionRate.pdf" },
    { label: "ESIC: the employee's contribution of 0.75% of wages, for wages up to ₹21,000 a month", url: "https://www.esic.gov.in/" },
    { label: "Karnataka Commercial Taxes Department: professional tax, ₹200 a month and ₹300 in February from ₹25,000 a month (notification of 15 April 2025)", url: "https://ptax.karnataka.gov.in/ptemployer/FAQ" },
    { label: "Maharashtra GST Department: professional tax rate schedule (men ₹175 for ₹7,501 to ₹10,000, then ₹200 and ₹300 in February; women exempt to ₹25,000); the Constitution, Article 276(2), caps the tax at ₹2,500 a year", url: "https://www.mahagst.gov.in/en/profession-tax-and-other-rate-schedule" },
  ],
  caveats: [
    "New regime only (the default): no HRA, 80C, home loan or other deductions of the old regime. The ₹75,000 standard deduction is taken in full.",
    "Provident Fund is 12% of the first ₹15,000 of monthly wages (₹21,600 a year), as for a covered domestic member. A covered international worker contributes on all wages; some specified establishments pay 10%; many employers use a larger basic pay. None of that is modelled, and it is not deductible in the new regime.",
    "Employees' State Insurance (0.75% of wages) is charged up to ₹21,000 a month, as for an employee of a covered establishment of 10 or more workers; a smaller employer does not deduct it.",
    "State professional tax is worked out for Bengaluru (Karnataka), Mumbai (Maharashtra) and Delhi (none); it is at most ₹2,500 a year anywhere.",
    "Employer NPS contributions, gratuity and the employer's share of the Provident Fund are not part of this take-home figure.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const monthly = g / 12;
    const epf = Math.min(monthly, EPF_CEILING_MONTHLY) * 12 * EPF_RATE;
    const esi = monthly <= ESI_CEILING_MONTHLY ? g * ESI_RATE : 0;
    const pt = input.city ? PROFESSIONAL_TAX[input.city] : undefined;
    const ptAmount = pt ? pt.annual(monthly) : 0;
    const tax = incomeTax(g, input.tweak, (t) => {
      const taxable = Math.max(0, t - STANDARD_DEDUCTION);
      return taxAndSurcharge(taxable) * (1 + CESS);
    });
    const lines = [
      { label: "Income tax, surcharge and cess", amount: tax },
      { label: "Provident Fund (employee, domestic member on the wage ceiling)", amount: epf },
    ];
    if (esi > 0) lines.push({ label: "Employees' State Insurance (employee, 0.75%)", amount: esi });
    if (pt && ptAmount > 0) lines.push({ label: `Professional tax (${pt.state})`, amount: ptAmount });
    const approximations = [
      "Provident Fund is taken as 12% of the first ₹15,000 of monthly wages, for a covered domestic member; a larger basic pay, the 10% rate or an international worker's uncapped base would change it.",
    ];
    if (esi > 0) approximations.push("Employees' State Insurance is charged on the assumption that the employer is a covered establishment (10 or more workers).");
    if (!pt) approximations.push("State professional tax is left out because the state is not modelled; it is at most ₹2,500 a year.");
    const ptNote = pt?.note?.(monthly);
    if (ptNote) approximations.push(ptNote);
    return finish(this, g, lines, tweakCaveats(input.tweak), completenessOf([], approximations));
  },
};
