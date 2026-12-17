import { completenessOf, finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

// Romania, employee at the place of the main job, 2026. Fiscal Code (Law 227/2015): the employee pays 25% CAS (pension) and
// 10% CASS (health) on gross pay, and a 10% income tax on gross less those contributions and the personal deduction.
// Everything is monthly in the law, so pay is split into twelve months.

const CAS = 0.25; // art. 138(a)
const CASS = 0.1; // art. 156
const TAX = 0.1; // arts. 64 and 78

/** Gross minimum monthly wage: RON 4,050 in January to June 2026, RON 4,325 from 1 July. */
const MIN_WAGE = [4_050, 4_325] as const;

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
  scope: "Employee at the main job, 2026: the employee's 25% pension (CAS) and 10% health (CASS) contributions and the 10% income tax on pay after them, with the low-pay personal deduction for a person with no dependants.",
  sources: [
    { label: "ANAF: Fiscal Code (Law 227/2015), annotated, art. 138 (CAS 25%), art. 156 (CASS 10%), arts. 64 and 78 (income tax 10%)", url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod%5Ffiscal%5Fnorme%5F2023.htm" },
    { label: "ANAF: Fiscal Code art. 77, personal deduction", url: "https://static.anaf.ro/static/10/Anaf/legislatie/Cod%5Ffiscal%5Fnorme%5F2023.htm" },
    { label: "ANAF Braşov: changes to the Fiscal Code for 2026 (minimum wage, Law 239/2025)", url: "https://static.anaf.ro/static/10/Brasov/Brasov/web_ian_2026.pdf" },
  ],
  caveats: [
    "The pension contribution stops at five times the average gross wage a month (art. 143(2)), a ceiling the social insurance budget sets each year; it is not applied here, so very high pay is shown with slightly too much contribution.",
    "The personal deduction is the basic one for a person with no dependants and only applies to pay up to RON 2,000 above the minimum wage; the minimum wage is taken as RON 4,050 to June and RON 4,325 from July.",
    "The temporary relief for full-time minimum-wage earners (RON 300 a month to June, RON 200 from July) is not applied. Construction, agriculture and similar sector exemptions, voluntary pension and meal vouchers are not modelled.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const m = g / 12;
    const cas = g * CAS;
    const cass = g * CASS;
    const deduction = 6 * personalDeduction(m, MIN_WAGE[0]) + 6 * personalDeduction(m, MIN_WAGE[1]);
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: incomeTax(Math.max(0, g - cas - cass - deduction), input.tweak, (t) => t * TAX) },
        { label: "CAS pension contribution", amount: cas },
        { label: "CASS health contribution", amount: cass },
      ],
      tweakCaveats(input.tweak),
      completenessOf([], ["The pension ceiling of five times the average gross wage is not applied, which only matters for very high pay."]),
    );
  },
};
