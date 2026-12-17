import { completenessOf, finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";
import { holdsGccPassport } from "./gcc.ts";

// Qatar, expatriate employee who is not a citizen of a Gulf Cooperation Council (GCC) state, 2026. No personal income tax on
// salaries and no employee social contribution. A GCC citizen is under a pension scheme (Qatar's own for Qataris, the home
// scheme extended to GCC citizens working in Qatar otherwise), so a passport from one of those states makes the figure partial.

export const qatar: TaxModel = {
  country: "QA",
  year: 2026,
  currency: "QAR",
  scope: "Expatriate employee who is not a GCC citizen: no income tax and no social contribution on salary, so take-home pay equals gross pay.",
  sources: [
    { label: "General Tax Authority: no personal income tax on salaries, wages or personal income", url: "https://gta.gov.qa/en/investors" },
    { label: "General Tax Authority: Income Tax Law No. 24 of 2018 (taxable income of businesses and non-residents' Qatar-source income)", url: "https://www.gta.gov.qa/en/laws" },
    { label: "General Retirement and Social Insurance Authority (Daman): GCC citizens working in Qatar stay under their own country's scheme (Law No. 4 of 2007); contribution differences are the worker's", url: "https://www.daman.gov.qa/English/Pensions/InsuranceProtection/Pages/default.aspx" },
    { label: "Social Insurance Law No. 1 of 2022, art. 2: the scheme covers Qatari workers", url: "https://daman.gov.qa/Regulations%20and%20Policies/Law-1-2022.pdf" },
  ],
  caveats: [
    "This figure assumes an expatriate who is not a citizen of a Gulf Cooperation Council state (Bahrain, Kuwait, Oman, Qatar, Saudi Arabia, United Arab Emirates): such a worker pays no tax and no social contribution on salary here. Citizens of those states, Qataris included, contribute to a pension scheme out of pay; with a passport from one of them the figure is marked partial and its pension contribution is left out.",
    "Qatar levies no tax on an individual's salary; the General Tax Authority's income tax applies to business income and to some Qatar-source income of non-residents.",
    "The employer's end-of-service gratuity is a lump sum on leaving, not part of yearly pay.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    const gcc = holdsGccPassport(input.citizenships);
    // Zero unless the person sets a flat rate (for example their home country's tax on worldwide income).
    return finish(
      this,
      g,
      [{ label: "Income tax", amount: incomeTax(g, input.tweak, () => 0) }],
      tweakCaveats(input.tweak),
      completenessOf(gcc ? ["The employee's pension contribution as a GCC citizen (Qatar's retirement scheme for Qataris, or the home scheme extended to GCC citizens working in Qatar): rates and ceilings are not modelled."] : []),
    );
  },
};
