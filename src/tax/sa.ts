import { finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

// Saudi Arabia, non-Saudi employee, 2026. No income tax on employment income; the 2% occupational hazards
// contribution is paid by the employer.

export const saudiArabia: TaxModel = {
  country: "SA",
  year: 2026,
  currency: "SAR",
  scope: "Non-Saudi employee: no income tax on salary and no employee social contribution, so take-home pay equals gross pay.",
  sources: [
    { label: "ZATCA: Income Tax Regulations (the law applies to non-Saudi shareholders of resident capital companies, non-residents with Saudi-source income and the hydrocarbons sector, not to employment pay)", url: "https://zatca.gov.sa/en/Pages/IncomeTax.aspx" },
    { label: "ZATCA: tax bulletin on the income tax liability of resident natural persons (Arabic)", url: "https://zatca.gov.sa/ar/MediaCenter/Publications/Documents/Income-Tax-Liability-for-Resident-Natural-Persons.pdf" },
    { label: "GOSI: occupational hazards branch, 2% paid fully by the employer", url: "https://www.gosi.gov.sa/GOSIOnline/Occupational_Hazards_Branch&locale=en_US" },
  ],
  caveats: [
    "Assumes a non-Saudi employee. Saudi nationals pay a GOSI contribution (annuities and unemployment insurance) out of their pay; that is not modelled.",
    "Saudi nationals and Saudi-owned businesses owe zakat, which is not a tax on salary and is not modelled.",
    "The 2% occupational hazards contribution and the end-of-service award are paid by the employer and are not part of the employee's pay here.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    return finish(this, g, [{ label: "Income tax", amount: incomeTax(g, input.tweak, () => 0) }], tweakCaveats(input.tweak));
  },
};
