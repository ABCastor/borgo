import { completenessOf, finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";
import { holdsGccPassport } from "./gcc.ts";

// Saudi Arabia, employee who is not a citizen of a Gulf Cooperation Council (GCC) state, 2026. No income tax on employment
// income; the 2% occupational hazards contribution is paid by the employer. Saudis pay GOSI annuities and unemployment
// insurance out of pay, and GCC citizens working there are covered by the extension of their home scheme, so a passport from
// one of those states makes the figure partial.

export const saudiArabia: TaxModel = {
  country: "SA",
  year: 2026,
  currency: "SAR",
  scope: "Employee who is not a GCC citizen: no income tax on salary and no employee social contribution, so take-home pay equals gross pay.",
  sources: [
    { label: "ZATCA: Income Tax Regulations (the law applies to non-Saudi shareholders of resident capital companies, non-residents with Saudi-source income and the hydrocarbons sector, not to employment pay)", url: "https://zatca.gov.sa/en/Pages/IncomeTax.aspx" },
    { label: "ZATCA: tax bulletin on the income tax liability of resident natural persons (Arabic)", url: "https://zatca.gov.sa/ar/MediaCenter/Publications/Documents/Income-Tax-Liability-for-Resident-Natural-Persons.pdf" },
    { label: "GOSI: occupational hazards branch, 2% paid fully by the employer", url: "https://www.gosi.gov.sa/GOSIOnline/Occupational_Hazards_Branch&locale=en_US" },
    { label: "GOSI: social insurance law, arts. 4 and 18 (annuities for Saudis; GCC citizens covered by the extension of their home scheme)", url: "https://beta.gosi.gov.sa/en/insurance-protection" },
  ],
  caveats: [
    "This figure assumes an employee who is not a citizen of a Gulf Cooperation Council state (Bahrain, Kuwait, Oman, Qatar, Saudi Arabia, United Arab Emirates): such a worker pays no tax and no employee social contribution on salary here. Saudi nationals pay a GOSI contribution (annuities and unemployment insurance) out of pay, and other GCC citizens are covered by the extension of their home scheme; with a passport from one of those states the figure is marked partial and that contribution is left out.",
    "Saudi nationals and Saudi-owned businesses owe zakat, which is not a tax on salary and is not modelled.",
    "The 2% occupational hazards contribution and the end-of-service award are paid by the employer and are not part of the employee's pay here.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const gcc = holdsGccPassport(input.citizenships);
    return finish(
      this,
      g,
      [{ label: "Income tax", amount: incomeTax(g, input.tweak, () => 0) }],
      tweakCaveats(input.tweak),
      completenessOf(gcc ? ["The employee's GOSI contribution as a Saudi or other GCC citizen (annuities and unemployment insurance, or the home scheme extended to GCC workers): rates and ceilings are not modelled."] : []),
    );
  },
};
