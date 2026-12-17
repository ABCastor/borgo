import { completenessOf, finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

// Romania, employee at the place of the main job, 2026. Fiscal Code (Law 227/2015): the employee pays 25% CAS (pension) and
// 10% CASS (health) on gross pay, and a 10% income tax on gross less those contributions and the personal deduction.
// Everything is monthly in the law, so pay is split into twelve months.

const CAS = 0.25; // art. 138(a)
const CASS = 0.1; // art. 156
const TAX = 0.1; // arts. 64 and 78

/** Gross minimum monthly wage: RON 4,050 in January to June 2026 (Decision 1506/2024), RON 4,325 from 1 July (Decision 146/2026). */
const MIN_WAGE = [4_050, 4_325] as const;

/**
 * The temporary relief of Emergency Ordinance 89/2025, art. III: RON 300 a month in January to June and RON 200 from July is
 * exempt from income tax and from CAS and CASS, for a full-time worker at the main job whose contractual basic gross salary is
 * the minimum gross wage of the month and whose gross income for the month is at most RON 4,300 (first half) or RON 4,600
 * (second half). ANAF note AGG_DEX-1348 of 22 January 2026.
 */
const RELIEF = [300, 200] as const;
const RELIEF_GROSS_CAP = [4_300, 4_600] as const;
const MONTH_TOLERANCE = 0.5; // an annual figure typed to the leu is a monthly figure to within RON 0.5
/** A worker paid the minimum wage of each half earns this over the year: 6 × 4,050 + 6 × 4,325. */
const MINIMUM_WAGE_YEAR = 6 * MIN_WAGE[0] + 6 * MIN_WAGE[1];

/**
 * The basic personal deduction (art. 77) for a person with no dependants: 20% of the minimum wage when monthly pay is at or
 * below the minimum wage, 0.5 points less for every RON 50 above it, and nothing from the minimum wage plus RON 2,000.
 */
export function personalDeduction(monthly: number, minWage: number): number {
  if (monthly > minWage + 2_000) return 0;
  const steps = monthly <= minWage ? 0 : Math.ceil((monthly - minWage) / 50);
  return minWage * Math.max(0, 0.2 - 0.005 * steps);
}

export const romania: TaxModel = {
  country: "RO",
  year: 2026,
  currency: "RON",
  scope: "Employee at the main job, 2026: the employee's 25% pension (CAS) and 10% health (CASS) contributions and the 10% income tax on pay after them, with the low-pay personal deduction for a person with no dependants and the 2026 minimum-wage relief where pay equals the minimum wage.",
  sources: [
    { label: "ANAF: Fiscal Code (Law 227/2015), annotated, art. 138 (CAS 25%), art. 156 (CASS 10%), arts. 64 and 78 (income tax 10%)", url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod%5Ffiscal%5Fnorme%5F2023.htm" },
    { label: "ANAF: Fiscal Code art. 77, personal deduction", url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod%5Ffiscal%5Fnorme%5F2023.htm" },
    { label: "ANAF Braşov: changes to the Fiscal Code for 2026 (minimum wage, Law 239/2025)", url: "https://static.anaf.ro/static/10/Brasov/Brasov/web_ian_2026.pdf" },
    { label: "Government Decision 1506/2024: minimum gross wage RON 4,050 from 1 January 2026", url: "https://legislatie.just.ro/Public/DetaliiDocumentAfis/291450" },
    { label: "Government Decision 146/2026: minimum gross wage RON 4,325 from 1 July 2026", url: "https://legislatie.just.ro/Public/DetaliiDocument/308231" },
    { label: "Emergency Ordinance 89/2025, art. III: RON 300 then RON 200 a month free of income tax, CAS and CASS for minimum-wage earners", url: "https://legislatie.just.ro/Public/DetaliiDocumentAfis/305817" },
    { label: "ANAF (Argeş) note AGG_DEX-1348 of 22 January 2026 on how the RON 300 and RON 200 are applied", url: "https://static.anaf.ro/static/3/Ploiesti/20260123091053_comunicat%20ajfp%20arges%20-%20sume%20neimpozitate%20site%20.pdf" },
  ],
  caveats: [
    "The personal deduction is the basic one for a person with no dependants and only applies to pay up to RON 2,000 above the minimum wage; the minimum wage is taken as RON 4,050 to June and RON 4,325 from July.",
    "The temporary relief for full-time minimum-wage earners (RON 300 a month to June, RON 200 from July, free of income tax and of CAS and CASS) is applied in a half-year only when monthly pay equals that half's minimum wage, which stands in for a contractual basic salary at the minimum wage. A worker paid the minimum all year (RON 50,250 over the year) gets both.",
    "Construction, agriculture and similar sector exemptions, voluntary pension and meal vouchers are not modelled. There is no cap on the pension contribution for pay from employment (art. 139 sets none).",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const m = g / 12;
    // Monthly gross pay in each half of the year. Equal pay all year, except that the full-year minimum wage is not equal pay.
    const pay = Math.abs(g - MINIMUM_WAGE_YEAR) < 12 * MONTH_TOLERANCE ? [MIN_WAGE[0], MIN_WAGE[1]] : [m, m];
    let cas = 0;
    let cass = 0;
    let deduction = 0;
    let base = 0;
    let relieved = false;
    for (const h of [0, 1] as const) {
      const p = pay[h]!;
      const eligible = Math.abs(p - MIN_WAGE[h]) <= MONTH_TOLERANCE && p <= RELIEF_GROSS_CAP[h];
      const r = eligible ? RELIEF[h] : 0;
      if (eligible) relieved = true;
      const d = personalDeduction(p, MIN_WAGE[h]);
      const c = (p - r) * CAS;
      const h2 = (p - r) * CASS;
      cas += 6 * c;
      cass += 6 * h2;
      deduction += 6 * d;
      base += 6 * (p - r - c - h2 - d);
    }
    const approximations: string[] = [];
    const maybeEligible = pay.some((p, h) => p >= MIN_WAGE[h]! && p <= RELIEF_GROSS_CAP[h]!);
    if (maybeEligible) {
      approximations.push(
        relieved
          ? "The minimum-wage relief (RON 300 a month to June, RON 200 from July) is applied because pay equals the minimum wage; it needs a contractual basic salary at the minimum wage, full-time at the main job."
          : "Pay is within the range where the minimum-wage relief (RON 300 a month to June, RON 200 from July) can apply, but only for a contractual basic salary at the minimum wage with the rest as bonus; it is not applied, so take-home may be up to RON 124.50 a month higher.",
      );
    }
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: incomeTax(Math.max(0, base), input.tweak, (t) => t * TAX) },
        { label: "CAS pension contribution", amount: cas },
        { label: "CASS health contribution", amount: cass },
      ],
      tweakCaveats(input.tweak),
      completenessOf([], approximations),
    );
  },
};
