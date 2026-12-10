import { CRITERION_TERM, era5Period, WEATHER_TERMS, weatherDefinition } from "../core/weather-terms.ts";

export { era5Period };
import { html, type Raw } from "./dom.ts";

// Every term the interface uses, defined once in plain words. A dotted underline marks a defined term;
// pointing at it, focusing it or tapping it shows the definition (main.ts owns the one floating tip). Weather terms
// come from src/core/weather-terms.ts, built from the numbers the engine counts with.

export const TERMS: Record<string, string> = {
  score: "Score out of 100: each line's result from 0 to 1, multiplied by your share for that line, added up.",
  share: "Share: how much of the 100-point score a line controls. Shares always add up to 100%; move one and the others make room.",
  real: "Real data: the part of the score that rests on figures for this city, among the lines that count for your cities. A line with no figure here scores as the lowest of your other cities on it, so a gap can cost a city a place but never win it one.",
  kept: "Kept: take-home pay minus rent, everyday spending, childcare and health, each month. \"At most\" marks a figure that leaves out a cost that is due (a premium, childcare with no figure): add it and the figure is whole.",
  net: "Take-home pay: everyone's salary after income tax, employee social contributions and what goes into a pension.",
  everyday: "Everyday spending: what you spend in a month on everything except housing, childcare and health, scaled from where you live now by each country's price level (World Bank).",
  pension: "Pension: the share of gross pay you put into a pension, the same share in every city. It leaves take-home pay but stays yours. Each country's plan (a 401(k), a pillar 3a, a fondo pensione) and its tax relief are modelled where the money sheet names them; elsewhere the share is counted as saving, with no relief.",
  breakeven: "Break-even pay: the gross salary you would need in this city to keep the same each month as where you live now, after its tax, rent, spending, childcare and health. Found by trying salaries until the two match.",
  childcare: "Childcare: full-time care for children under 6, after childcare benefits and tax breaks, from the OECD's tax-benefit model for a two-earner couple or a single parent. A country figure, priced in one reference place.",
  health: "Health: what people pay for care themselves (deductibles, co-payments, care not covered), the country's average per person (WHO via the World Bank). Insurance bought outside pay (US, Swiss, Dutch) is yours to add.",
  leave: "Paid days off: the paid holiday the law guarantees a full-time employee, plus public holidays that fall on a weekday this year. Contracts often give more.",
  joint: "Joint filing: a married couple taxed together. Used where the law requires it, or where the couple may choose it and it costs less.",
  regime: "Newcomer regime: a tax arrangement for people moving into a country. Counted only when you switch it on: as established when your answers meet every condition, as a scenario while some are yours to confirm.",
  wins: "Where it wins and loses: the lines where this city earns more (or fewer) points than the average of your other cities, in points of the 100-point score.",
  ruler: "The points ruler: one segment per value, as wide as your share of it, filled as far as this city scores on it. The filled length adds up to the score.",
  mustpass: "Required: rule out cities that fail this line. A requirement takes no score share; turning it off restores its weight.",
};

/** A line's name: a dotted term opening its exact definition when it is a weather line, plain text otherwise. */
export function lineTerm(id: string, label: string | Raw): Raw {
  const key = CRITERION_TERM[id];
  return key ? term(key, label) : html`${label}`;
}

export function term(key: string, label: string | Raw): Raw {
  return html`<button type="button" class="term" data-term="${key}">${label}</button>`;
}

/** What a dotted term says: a weather term with the period its figures cover, any other from TERMS. */
export function termText(key: string, period: string): string | undefined {
  return weatherDefinition(key, period) ?? TERMS[key];
}

/** True for every key a dotted term can carry. */
export const isTerm = (key: string) => key in TERMS || key in WEATHER_TERMS;
