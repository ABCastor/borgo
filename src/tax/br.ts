import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// Brazil, employee under the CLT, 2026. Federal income tax (IRRF) under the monthly table in force from January 2026
// and the reduction of Lei 15.270/2025, and the employee's INSS contribution. Pay is worked out monthly (a twelfth of
// the annual pay) because every table is monthly. Annual pay is taken as thirteen equal payments: twelve monthly salaries and
// the 13th salary, which the INSS table (note 3) and Lei 15.270/2025 (art. 3-A, §3) both work out on its own, with the same
// contribution table and the same monthly withholding table and reduction.
const PAYMENTS = 13;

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
  scope: "Employee under the CLT, 2026: federal income tax withheld (IRRF) under the 2026 table with the income-tax reduction for pay up to R$ 7,350 a payment, and the employee's INSS contribution up to the ceiling, on twelve monthly salaries and a 13th salary worked out separately.",
  sources: [
    { label: "Receita Federal: 2026 income tax tables, including the Lei 15.270/2025 reduction", url: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026" },
    { label: "Receita Federal: worked examples of the Lei 15.270/2025 reduction", url: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/exemplos-de-aplicacao-da-lei-15-270-2025" },
    { label: "INSS: monthly contribution table for employees, 2026", url: "https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal" },
  ],
  caveats: [
    "Annual pay is taken as thirteen equal payments: twelve monthly salaries and the 13th salary, each worked out on its own with the INSS table and the IRRF table and reduction (INSS note 3; Lei 15.270/2025, art. 3-A, §3). A package that pays the 13th or bonuses unevenly, or that adds the holiday third, would be taxed differently.",
    "The yearly minimum tax on very high incomes (Lei 15.270/2025, from R$ 600,000 a year) and dividend withholding are not modelled.",
    "Only the INSS contribution is deducted (or the simplified discount of R$ 607.20 a payment where larger); dependants, private pension and other deductions are not in the figure. FGTS is paid by the employer.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const salary = g / PAYMENTS;
    const inss = inssMonthly(salary);
    return finish(
      this,
      g,
      [
        { label: "Income tax (IRRF, salary and 13th salary)", amount: incomeTax(g, input.tweak, (t) => PAYMENTS * irrfMonthly(t / PAYMENTS, inss)) },
        { label: "INSS", amount: PAYMENTS * inss },
      ],
      tweakCaveats(input.tweak),
      completenessOf([], ["Annual pay is taken as thirteen equal payments (twelve salaries and the 13th); unequal payments, the holiday third and annual-return adjustments are not modelled, and the minimum tax on incomes above R$ 600,000 a year is not applied."]),
    );
  },
};
