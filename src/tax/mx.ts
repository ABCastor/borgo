import { completenessOf, finish, incomeTax, taxedBase, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

// Mexico, employee resident for tax, calendar year 2026. Income tax on the annual table for 2026 (Anexo 8 of the
// Resolución Miscelánea Fiscal para 2026, section C.II), and the employee's share of IMSS social security.

// [lower limit, fixed fee, rate on the excess of the lower limit]
export const ANNUAL_TABLE_2026: readonly (readonly [number, number, number])[] = [
  [0.01, 0, 0.0192],
  [10_135.12, 194.59, 0.064],
  [86_022.12, 5_051.37, 0.1088],
  [151_176.2, 12_140.13, 0.16],
  [175_735.67, 16_069.64, 0.1792],
  [210_403.7, 22_282.14, 0.2136],
  [424_353.98, 67_981.92, 0.2352],
  [668_840.15, 125_485.07, 0.3],
  [1_276_925.99, 307_910.81, 0.32],
  [1_702_567.98, 444_116.23, 0.34],
  [5_107_703.93, 1_601_862.46, 0.35],
];

/** ISR on a year's taxable income from the annual table: fixed fee plus the rate on the excess of the bracket's lower limit. */
export function annualIsr(income: number): number {
  if (income <= 0) return 0;
  let row = ANNUAL_TABLE_2026[0]!;
  for (const r of ANNUAL_TABLE_2026) if (income >= r[0]) row = r;
  return row[1] + (income - row[0]) * row[2];
}

// IMSS, employee share (Ley del Seguro Social). The wage base (SBC) is capped at 25 UMA a day. The UMA changes on 1 February
// each year (Ley para determinar el valor de la UMA, art. 5): January 2026 still runs on the 2025 value, which is why the
// employment-subsidy decree gives January its own percentage.
const UMA_DAILY_JAN_2026 = 113.14; // the 2025 value, in force through 31 January 2026 (INEGI)
const UMA_DAILY_2026 = 117.31; // valid from 1 February 2026 (INEGI)
const JANUARY_DAYS = 31;
const YEAR_DAYS = 365;
const SICKNESS_EXCESS_RATE = 0.004; // sickness and maternity, on the part of the wage above 3 UMA
const ON_WAGE_RATE = 0.0025 + 0.00375 + 0.00625 + 0.01125; // cash benefits, pensioners' medical care, disability and life, old age

/** One day's employee IMSS at a daily wage, with that period's UMA: the cap and the 3-UMA threshold move with it. */
function imssPerDay(daily: number, uma: number): number {
  const base = Math.min(daily, 25 * uma);
  return base * ON_WAGE_RATE + Math.max(0, base - 3 * uma) * SICKNESS_EXCESS_RATE;
}

/** The daily statutory minimum wage of the general zone from 1 January 2026 (CONASAMI, decree of 30 December 2025). */
export const MINIMUM_WAGE_DAILY_2026 = 315.04;

/**
 * The employee's yearly IMSS contributions for a year of equal daily wages: 31 days of January on the 2025 UMA, the rest on
 * the 2026 one. A worker whose daily wage is the statutory minimum pays nothing: art. 36 puts the employee's share on the employer.
 */
export function imssEmployee(gross: number): number {
  const daily = gross / YEAR_DAYS;
  if (daily <= MINIMUM_WAGE_DAILY_2026 + 1e-9) return 0;
  return JANUARY_DAYS * imssPerDay(daily, UMA_DAILY_JAN_2026) + (YEAR_DAYS - JANUARY_DAYS) * imssPerDay(daily, UMA_DAILY_2026);
}

// Employment subsidy (Decreto que otorga el subsidio para el empleo, as amended on 31 December 2025): a monthly credit against
// the ISR for pay up to MXN 11,492.66 a month, 15.02% of the monthly UMA (the daily value times 30.4), and in January 15.59%
// of the 2025 UMA. It cannot exceed the tax due.
const SUBSIDY_PAY_LIMIT_MONTHLY = 11_492.66;
const UMA_MONTH_DAYS = 30.4;
const SUBSIDY_JANUARY = 0.1559 * UMA_DAILY_JAN_2026 * UMA_MONTH_DAYS;
const SUBSIDY_REST = 0.1502 * UMA_DAILY_2026 * UMA_MONTH_DAYS;

/** The year's employment subsidy for a year of equal monthly pay, before the limit of the tax due: zero above MXN 11,492.66 a month. */
export function employmentSubsidy(taxedPay: number): number {
  return taxedPay / 12 <= SUBSIDY_PAY_LIMIT_MONTHLY ? SUBSIDY_JANUARY + 11 * SUBSIDY_REST : 0;
}

export const mexico: TaxModel = {
  country: "MX",
  year: 2026,
  reviewBy: "2027-01-01",
  currency: "MXN",
  scope: "Employee: income tax (ISR) on the 2026 annual table with no personal deductions and the employment subsidy for low pay, and the employee's IMSS contributions (nil at the statutory minimum wage).",
  sources: [
    { label: "DOF 28 Dec 2025: Anexo 8 of the Resolución Miscelánea Fiscal para 2026 (annual ISR table for 2026, section C.II)", url: "https://dof.gob.mx/nota_detalle.php?codigo=5777219&fecha=28%2F12%2F2025" },
    { label: "DOF 31 Dec 2025: decree amending the employment subsidy (15.02% of the monthly UMA up to MXN 11,492.66 a month; 15.59% in January)", url: "https://dof.gob.mx/nota_detalle.php?codigo=5777649&fecha=31%2F12%2F2025" },
    { label: "INEGI: Unidad de Medida y Actualización (UMA), values from 1 February 2026", url: "https://www.inegi.org.mx/temas/uma/" },
    { label: "Ley del Seguro Social (arts. 25, 36, 106, 107, 147, 168: employee shares; art. 36: the employer pays the employee's share at the minimum wage)", url: "https://www.diputados.gob.mx/LeyesBiblio/pdf/LSS.pdf" },
  ],
  caveats: [
    "Gross pay stands in for two figures the law reads differently: taxable salary and the integrated daily wage (SBC) that IMSS is worked out on. The year-end bonus (aguinaldo, at least 15 days), holiday premium and profit share raise the integrated wage and are partly exempt from tax up to set multiples of the UMA; that split is not modelled, so the figure is approximate.",
    "The employment subsidy is counted for pay up to MXN 11,492.66 a month (15.02% of the monthly UMA, 15.59% in January, never more than the tax due). No personal deductions (medical fees, mortgage interest, school fees, retirement savings).",
    "IMSS is worked out from the daily wage, equal through the year, capped at 25 UMA a day, with the UMA of January 2026 (113.14) for the first 31 days and 117.31 after. A worker on the statutory daily minimum wage of the general zone (MXN 315.04) pays no IMSS: the employer bears the employee's share (art. 36). The northern border zone's higher minimum is not modelled.",
    "Employer contributions, the INFONAVIT housing fund and state payroll taxes are paid by the employer.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const isr = incomeTax(g, input.tweak, annualIsr);
    // The subsidy is a credit against the ISR for the pay that is taxed; a flat rate the person set replaces the Mexican schedule.
    const subsidy = input.tweak?.flatRate === undefined ? Math.min(isr, employmentSubsidy(taxedBase(g, input.tweak))) : 0;
    const lines = [
      { label: "Income tax (ISR)", amount: isr },
      ...(subsidy > 0 ? [{ label: "Employment subsidy (received)", amount: -subsidy }] : []),
      { label: "Social security (IMSS, employee)", amount: imssEmployee(g) },
    ];
    return finish(
      this,
      g,
      lines,
      tweakCaveats(input.tweak),
      completenessOf([], ["Gross pay stands in for integrated insured earnings and taxable salary; the year-end bonus and holiday premium are not separated out."]),
    );
  },
};
