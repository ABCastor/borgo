import { finish, incomeTax, tweakCaveats, type TaxInput, type TaxModel } from "./common.ts";

// Qatar, expatriate employee, 2026. No personal income tax on salaries and no employee social contribution.

export const qatar: TaxModel = {
  country: "QA",
  year: 2026,
  currency: "QAR",
  scope: "Expatriate employee: no income tax and no social contribution on salary, so take-home pay equals gross pay.",
  sources: [
    { label: "General Tax Authority: no personal income tax on salaries, wages or personal income", url: "https://gta.gov.qa/en/investors" },
    { label: "General Tax Authority: Income Tax Law No. 24 of 2018 (taxable income of businesses and non-residents' Qatar-source income)", url: "https://www.gta.gov.qa/en/laws" },
  ],
  caveats: [
    "Qatar levies no tax on an individual's salary; the General Tax Authority's income tax applies to business income and to some Qatar-source income of non-residents.",
    "Assumes an expatriate. Qatari nationals contribute to the state retirement scheme; that is not modelled.",
    "The employer's end-of-service gratuity is a lump sum on leaving, not part of yearly pay.",
  ],
  compute(input: TaxInput) {
    const g = input.gross;
    // Zero unless the person sets a flat rate (for example their home country's tax on worldwide income).
    return finish(this, g, [{ label: "Income tax", amount: incomeTax(g, input.tweak, () => 0) }], tweakCaveats(input.tweak));
  },
};
