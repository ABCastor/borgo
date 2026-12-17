import { completenessOf, finish, incomeTax, progressive, tweakCaveats, type Bands, type TaxInput, type TaxModel } from "./common.ts";

// Turkey, employee, 2026. Income tax on the wage schedule (Gelir Vergisi Genel Tebliği, Seri No. 332), the employee's SGK
// and unemployment-insurance contributions, stamp tax, and the minimum-wage exemptions from income tax and stamp tax.

/** The 2026 income tax schedule for wage income: the third band runs to TRY 1,500,000. */
export const WAGE_RATES: Bands = [
  [190_000, 0.15],
  [400_000, 0.2],
  [1_500_000, 0.27],
  [5_300_000, 0.35],
  [Infinity, 0.4],
];

const MIN_WAGE_GROSS = 33_030; // a month, from 1 January 2026
const SGK_EMPLOYEE = 0.14 + 0.01; // pension, sickness and invalidity 14%, unemployment insurance 1%
const SGK_CEILING = 297_270; // a month: the upper limit of earnings the premium is paid on
const STAMP_TAX = 0.00759;

const MIN_WAGE_YEAR = MIN_WAGE_GROSS * 12;
/** Income tax on a year of minimum wage: what the exemption removes, TRY 57,881.20 (the tariff applied to 12 × 28,075.50 of base; the payslip of the Ministry of Labour shows 28,075.50 net a month). */
const MIN_WAGE_INCOME_TAX_EXEMPT = progressive(MIN_WAGE_YEAR * (1 - SGK_EMPLOYEE), WAGE_RATES);
const MIN_WAGE_STAMP_EXEMPT = MIN_WAGE_YEAR * STAMP_TAX;

export const turkey: TaxModel = {
  country: "TR",
  year: 2026,
  currency: "TRY",
  scope: "Employee, 2026: income tax on the wage schedule, SGK and unemployment-insurance contributions up to the monthly ceiling, stamp tax, less the minimum-wage exemptions from income tax and stamp tax.",
  sources: [
    { label: "Gelir İdaresi Başkanlığı: 2026 income tax schedule (wage income band to TRY 1,500,000)", url: "https://cdn.gib.gov.tr/api/gibportal-file/file/getFileResources?objectKey=arsiv%2Fyardim-kaynaklar%2Fyararli-bilgiler%2Fgelir-vergisi-tarifeleri%2Fgelir-vergisi-tarifesi-2026.pdf" },
    { label: "Resmî Gazete, 19 December 2025: 2026 SGK premium earnings limits", url: "https://www.resmigazete.gov.tr/eskiler/2025/12/20251219-1.htm" },
    { label: "Law 5510, arts. 81-82: employee premium rates", url: "https://www.mevzuat.gov.tr/mevzuatmetin/1.5.5510.pdf" },
    { label: "Law 488, Stamp Tax: rate on wages (7.59 per thousand) and its minimum-wage exemption", url: "https://www.mevzuat.gov.tr/mevzuatmetin/1.5.488.pdf" },
    { label: "Resmî Gazete, 26 December 2025: 2026 minimum wage decision", url: "https://www.resmigazete.gov.tr/eskiler/2025/12/20251226-6.pdf" },
    { label: "SGK: 2026 premium earnings amounts for private-sector employees (minimum TRY 33,030, ceiling TRY 297,270 a month)", url: "https://www.sgk.gov.tr/Content/Post/2e0c9e1a-2cfe-4456-af10-49d3de0c58ba/Prime-Esas-Kazanc-Miktarlari-2026-01-14-10-35-39" },
    { label: "Ministry of Labour and Social Security: 2026 minimum wage payslip (premiums 14% and 1%, net TRY 28,075.50 a month)", url: "https://csgb.gov.tr/Media/gm2fekds/asgari-%C3%BCcret-2026.pdf" },
    { label: "Income Tax General Communiqué no. 319: the minimum-wage exemptions from income tax and stamp tax", url: "https://cdn.gib.gov.tr/api/gibportal-file/file/getFileResources?objectKey=arsiv%2Ffileadmin%2Fuser_upload%2FTebligler%2FGelir_Vergisi%2F319_serno_gelverteb.pdf" },
  ],
  caveats: [
    "Tax is worked out on the year as a whole; in practice it accumulates month by month, so a mid-year change or an uneven year (bonuses) changes when the higher bands start, not the year's total.",
    "The minimum-wage exemptions from income tax and stamp tax are applied in full to every employee who earns at least the minimum wage, as the law gives them.",
    "No meal, transport or other exempt allowances, no family or disability deduction, no private pension relief.",
    "The employer's premium share is paid on top of gross pay and is not in the figure.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const sgk = Math.min(g / 12, SGK_CEILING) * 12 * SGK_EMPLOYEE;
    const base = g - sgk;
    const tax = incomeTax(base, input.tweak, (t) => Math.max(0, progressive(t, WAGE_RATES) - MIN_WAGE_INCOME_TAX_EXEMPT));
    const stamp = Math.max(0, g * STAMP_TAX - MIN_WAGE_STAMP_EXEMPT);
    return finish(
      this,
      g,
      [
        { label: "Income tax", amount: tax },
        { label: "SGK and unemployment insurance", amount: sgk },
        { label: "Stamp tax", amount: stamp },
      ],
      tweakCaveats(input.tweak),
      completenessOf(),
    );
  },
};
