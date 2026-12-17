import { finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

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

// IMSS, employee share (Ley del Seguro Social). The wage base (SBC) is capped at 25 UMA a day.
const UMA_DAILY_2026 = 117.31; // valid from 1 February 2026
const SBC_CAP_DAILY = 25 * UMA_DAILY_2026;
const SICKNESS_EXCESS_FROM_DAILY = 3 * UMA_DAILY_2026;
const SICKNESS_EXCESS_RATE = 0.004; // sickness and maternity, on the part of the wage above 3 UMA
const ON_WAGE_RATE = 0.0025 + 0.00375 + 0.00625 + 0.01125; // cash benefits, pensioners' medical care, disability and life, old age

/** The employee's yearly IMSS contributions for a year of equal daily wages. */
export function imssEmployee(gross: number): number {
  const daily = Math.min(gross / 365, SBC_CAP_DAILY);
  const perDay = daily * ON_WAGE_RATE + Math.max(0, daily - SICKNESS_EXCESS_FROM_DAILY) * SICKNESS_EXCESS_RATE;
  return perDay * 365;
}

export const mexico: TaxModel = {
  country: "MX",
  year: 2026,
  reviewBy: "2027-01-01",
  currency: "MXN",
  scope: "Employee: income tax (ISR) on the 2026 annual table with no personal deductions, and the employee's IMSS contributions.",
  sources: [
    { label: "DOF 28 Dec 2025: Anexo 8 of the Resolución Miscelánea Fiscal para 2026 (annual ISR table for 2026, section C.II)", url: "https://dof.gob.mx/nota_detalle.php?codigo=5777219&fecha=28%2F12%2F2025" },
    { label: "INEGI: Unidad de Medida y Actualización (UMA), values from 1 February 2026", url: "https://www.inegi.org.mx/temas/uma/" },
    { label: "Ley del Seguro Social (arts. 25, 106, 107, 147, 168: employee shares)", url: "https://www.diputados.gob.mx/LeyesBiblio/pdf/LSS.pdf" },
  ],
  caveats: [
    "Gross pay is taxed as ordinary salary. The year-end bonus (aguinaldo), holiday premium and profit share are partly exempt up to set multiples of the UMA; that exemption is not modelled.",
    "No personal deductions (medical fees, mortgage interest, school fees, retirement savings) and no employment subsidy, which only applies to low earners.",
    "IMSS is worked out from the daily wage, equal through the year, capped at 25 UMA a day. Employer contributions, the INFONAVIT housing fund and state payroll taxes are paid by the employer.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    return finish(
      this,
      g,
      [
        { label: "Income tax (ISR)", amount: incomeTax(g, input.tweak, annualIsr) },
        { label: "Social security (IMSS, employee)", amount: imssEmployee(g) },
      ],
      tweakCaveats(input.tweak),
    );
  },
};
