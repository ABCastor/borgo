import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// Brazil, employee under the CLT, 2026. Federal income tax (IRRF) under the monthly table in force from January 2026
// and the reduction of Lei 15.270/2025, and the employee's INSS contribution. Pay is worked out monthly (a twelfth of
// the annual figure) because every table is monthly.

/** INSS employee rates by slice of the monthly salary of contribution, 2026 (Portaria Interministerial MPS/MF 13/2026). */
export const INSS_BANDS: Bands = [
  [1_621, 0.075],
  [2_902.84, 0.09],
  [4_354.27, 0.12],
  [8_475.55, 0.14],
];

/** Monthly IRRF table from January 2026: [upper bound of the base, rate, amount to deduct]. */
const TABLE: readonly (readonly [number, number, number])[] = [
  [2_428.8, 0, 0],
  [2_826.65, 0.075, 182.16],
  [3_751.05, 0.15, 394.16],
  [4_664.68, 0.225, 675.49],
  [Infinity, 0.275, 908.73],
];
const SIMPLIFIED_DISCOUNT = 607.2; // 25% of the first table limit, replaces the legal deductions when larger

export function inssMonthly(salary: number): number {
  return progressive(Math.min(salary, 8_475.55), INSS_BANDS);
}

/** Monthly IRRF on a salary with the contribution `inss` as the only legal deduction, with the Lei 15.270 reduction. */
export function irrfMonthly(salary: number, inss: number): number {
  const base = Math.max(0, salary - Math.max(inss, SIMPLIFIED_DISCOUNT));
  const [, rate, deduct] = TABLE.find(([upper]) => base <= upper)!;
  const tax = Math.max(0, base * rate - deduct);
  // Lei 15.270, art. 3-A of Lei 9.250: up to R$ 5,000 the reduction takes the tax to zero (at most R$ 312.89); from R$ 5,000.01
  // to R$ 7,350 it is R$ 978.62 less 0.133145 of the taxable pay, which is the salary and not the base; above, none.
  const reduction = salary <= 5_000 ? Math.min(312.89, tax) : salary < 7_350 ? Math.min(tax, Math.max(0, 978.62 - 0.133145 * salary)) : 0;
  return tax - reduction;
}

export const brazil: TaxModel = {
  country: "BR",
  year: 2026,
  currency: "BRL",
  scope: "Employee under the CLT, 2026: federal income tax withheld monthly (IRRF) under the 2026 table with the income-tax reduction for pay up to R$ 7,350 a month, and the employee's INSS contribution up to the ceiling.",
  sources: [
    { label: "Receita Federal: 2026 income tax tables, including the Lei 15.270/2025 reduction", url: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026" },
    { label: "Receita Federal: worked examples of the Lei 15.270/2025 reduction", url: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/exemplos-de-aplicacao-da-lei-15-270-2025" },
    { label: "INSS: monthly contribution table for employees, 2026", url: "https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal" },
  ],
  caveats: [
    "Annual pay is split into twelve equal months: the 13th salary and the extra third of holiday pay are not modelled separately, and their different withholding is not applied.",
    "The yearly minimum tax on very high incomes (Lei 15.270/2025, from R$ 600,000 a year) and dividend withholding are not modelled.",
    "Only the INSS contribution is deducted (or the simplified discount of R$ 607.20 a month where larger); dependants, private pension and other deductions are not in the figure. FGTS is paid by the employer.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const m = g / 12;
    const inss = inssMonthly(m);
    return finish(
      this,
      g,
      [
        { label: "Income tax (IRRF)", amount: incomeTax(g, input.tweak, (t) => 12 * irrfMonthly(t / 12, inss)) },
        { label: "INSS", amount: 12 * inss },
      ],
      tweakCaveats(input.tweak),
      completenessOf([], ["The 13th salary and holiday pay are spread over twelve months; the minimum tax on incomes above R$ 600,000 a year is not applied."]),
    );
  },
};
