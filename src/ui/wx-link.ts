// Weather you can compare: humidity by the day's dew point, wet days, and one month read across every chart.
// A scope marked .wx-linked (the city's Climate section, Compare's weather sheet) links its charts: every month mark
// carries data-m, and pointing at one, tapping one or picking a month in the row of month buttons highlights that
// month everywhere in the scope and opens a card with its figures (src/ui/main.ts wxShow). The card is the keyboard
// and screen-reader path: the month buttons, then previous and next.
import { DEW_BANDS } from "../core/weather-days.ts";
import type { City } from "../core/types.ts";
import { climateOf, DAYS, MON3, narrow, niceMonthCounts, type Climate } from "./climate.ts";
import { html, type Raw } from "./dom.ts";
import { MONTH_NAMES, num, temp, tempUnit, tempValue } from "./format.ts";
import type { AppState } from "./state.ts";
import { term } from "./terms.ts";

/** Days a month that are muggy or worse: the two bands from RULES.muggyDew up. */
export const muggyOrWorse = (h: number[][]) => h[0]!.map((_, i) => h[3]![i]! + h[4]![i]!);

const bandKey = (i: number) => `humidity_${DEW_BANDS[i]!.id}_days`;

/** A band's dew-point range in the person's units: "under 10°", "18 to 21°", "21° or more". */
export function bandRange(i: number): string {
  const lo = i ? DEW_BANDS[i - 1]!.below : null;
  const hi = DEW_BANDS[i]!.below;
  return lo === null ? `under ${tempValue(hi)}°` : hi === Infinity ? `${tempValue(lo)}° or more` : `${tempValue(lo)} to ${tempValue(hi)}°`;
}

/** Five swatches, each band's name a dotted term with its exact test. */
export function humidityLegend(): Raw {
  return html`<ul class="hlegend" aria-label="Humidity bands by the day's average dew point">${DEW_BANDS.map((b, i) => html`<li><i class="hb-${i}" aria-hidden="true"></i>${term(bandKey(i), b.label)} <span class="quiet">${bandRange(i)}</span></li>`)}</ul>`;
}

/** Each month as a column split by the share of its days in each band; over it, its muggy-or-worse days. */
export function humidityChart(c: Climate, name: string, o: { compact?: boolean } = {}): Raw {
  if (!c.humid) return html``;
  const h = c.humid;
  const W = 400, H = o.compact ? 104 : 176, padL = 30, top = 20, bot = 20, bw = (W - padL) / 12, ih = H - top - bot;
  const bad = muggyOrWorse(h);
  const cols = MON3.map((m, i) => {
    const days = h.map((b) => b[i]!);
    const sum = days.reduce((a, b) => a + b, 0) || DAYS[i]!;
    const x = padL + i * bw + bw * 0.14;
    const w = bw * 0.72;
    let yy = top + ih;
    // Dry at the bottom, oppressive on top: the sticky part of the year reads from the top down.
    const segs = days.map((d, b) => {
      const hh = (ih * d) / sum;
      yy -= hh;
      return hh > 0.2 ? html`<rect class="hb-${b}" x="${x}" y="${yy}" width="${w}" height="${hh}"/>` : "";
    });
    const tip = `${MONTH_NAMES[i]}: ${DEW_BANDS.map((b, k) => `${num(days[k]!, 1)} ${b.label.toLowerCase()}`).join(", ")} days; ${num(bad[i]!, 0)} muggy or worse`;
    return html`<g data-m="${i}"><title>${tip}</title>${segs}<text x="${x + w / 2}" y="${top - 6}" class="v hi" text-anchor="middle">${num(bad[i]!, 0)}</text><text x="${x + w / 2}" y="${H - 5}" class="ax" text-anchor="middle">${narrow() ? m.slice(0, 1) : m}</text></g>`;
  });
  const grid = [0, 50, 100].map((p) => html`<line class="grid" x1="${padL}" x2="${W}" y1="${top + ih * (1 - p / 100)}" y2="${top + ih * (1 - p / 100)}"/>${o.compact && p === 50 ? "" : html`<text x="${padL - 6}" y="${top + ih * (1 - p / 100) + 3.5}" class="ax" text-anchor="end">${p}%</text>`}`);
  const total = Math.round(bad.reduce((a, b) => a + b, 0));
  return html`<svg class="chart small humid ${narrow() ? "is-narrow" : ""}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name}: share of each month's days by humidity, ${total} muggy or worse days a year. ${bad.map((d, i) => `${MON3[i]} ${num(d, 0)}`).join(", ")}">${grid}${cols}</svg>`;
}

/** Wet days a month as columns with their count, for a row of Compare. */
function wetMini(c: Climate, name: string, max: number): Raw {
  if (!c.wet) return html``;
  const W = 400, H = 96, padL = 30, top = 16, bot = 20, bw = (W - padL) / 12, ih = H - top - bot;
  const y = (v: number) => top + ih * (1 - Math.min(1, v / max));
  const total = Math.round(c.wet.reduce((a, b) => a + b, 0));
  return html`<svg class="chart small ${narrow() ? "is-narrow" : ""}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${name}: ${total} wet days a year. ${c.wet.map((d, i) => `${MON3[i]} ${num(d, 0)}`).join(", ")}">
    <line class="grid" x1="${padL}" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>${c.wet.map((v, i) => {
      const x = padL + i * bw + bw * 0.2, w = bw * 0.6;
      return html`<g data-m="${i}"><title>${MONTH_NAMES[i]}: ${num(v, 1)} wet days, a ${num((100 * v) / DAYS[i]!, 0)}% chance any day is wet</title><rect class="wetbar" x="${x}" y="${y(v)}" width="${w}" height="${Math.max(1, y(0) - y(v))}" rx="2"/><text x="${x + w / 2}" y="${y(v) - 4}" class="v" text-anchor="middle">${num(v, 0)}</text><text x="${x + w / 2}" y="${H - 5}" class="ax" text-anchor="middle">${narrow() ? MON3[i]!.slice(0, 1) : MON3[i]}</text></g>`;
    })}</svg>`;
}

/** The wettest and driest months in words, with the chance that any one day is wet. */
export function wetSummary(wet: number[]): string {
  const chance = wet.map((v, i) => (100 * v) / DAYS[i]!);
  const hi = chance.indexOf(Math.max(...chance)), lo = chance.indexOf(Math.min(...chance));
  return `Any day in ${MONTH_NAMES[hi]} has a ${num(chance[hi]!, 0)}% chance of being wet; in ${MONTH_NAMES[lo]}, ${num(chance[lo]!, 0)}%.`;
}

/** The row of month buttons that pick one month across the scope's charts. */
export function monthPicker(what: string): Raw {
  return html`<div class="wx-pick" role="group" aria-label="${what}">${MON3.map((m, i) => html`<button type="button" class="wx-m" data-act="wx-month" data-m="${i}" aria-pressed="false" aria-label="${MONTH_NAMES[i]}">${m}</button>`)}</div><p class="sr wx-say" aria-live="polite"></p>`;
}

/** The month card: one paragraph per month, shown for the month in focus, with previous, next and close. */
function monthCard(paras: Raw[]): Raw {
  return html`<div class="wx-card" hidden><div class="wx-nav"><button type="button" class="wx-step" data-act="wx-step" data-d="-1" aria-label="Previous month">‹</button><button type="button" class="wx-step" data-act="wx-step" data-d="1" aria-label="Next month">›</button><button type="button" class="wx-step" data-act="wx-close" aria-label="Close the month">×</button></div>
    <div class="wx-read">${paras.map((p, i) => html`<div data-read="${i}" hidden>${p}</div>`)}</div></div>`;
}

const days1 = (n: number) => `${num(n, n < 10 && n % 1 ? 1 : 0)}`;

/** What one month holds in one city, in words: the city sheet's card. */
function cityMonth(c: Climate, i: number, nice: number[] | null): Raw {
  const parts: string[] = [`${temp(c.lo[i]!, { short: true })} to ${temp(c.hi[i]!, { short: true })}${nice ? `, ${nice[i]} nice days` : ""}`];
  if (c.humid) parts.push(`Humidity, days: ${DEW_BANDS.map((b, k) => `${days1(c.humid![k]![i]!)} ${b.label.toLowerCase()}`).join(", ")}`);
  if (c.wet) parts.push(`${days1(c.wet[i]!)} wet days (a ${num((100 * c.wet[i]!) / DAYS[i]!, 0)}% chance a day)`);
  parts.push(`${c.cloud ? `Sky ${num(c.cloud[i]!, 0)}% clouded, ` : ""}${c.sun ? `${num(c.sun[i]! / DAYS[i]!, 1)} h of sun in ${num(c.daylight[i]!, 1)} h of daylight` : `${num(c.daylight[i]!, 1)} h of daylight`}`);
  return html`<p><b>${MONTH_NAMES[i]}.</b> ${parts.join(". ")}.</p>`;
}

/** The city sheet's humidity block, the month row and its card (the card closes the Climate section). */
export function cityHumidity(c: Climate, name: string): Raw {
  if (!c.humid) return html``;
  const bad = muggyOrWorse(c.humid);
  const total = Math.round(bad.reduce((a, b) => a + b, 0));
  const peak = bad.indexOf(Math.max(...bad));
  const season = MON3.filter((_, i) => bad[i]! >= DAYS[i]! / 10);
  return html`<div class="sub"><h3>${term("dew", "Humidity")}</h3>
    <p class="note">Each month's days by how humid they feel, from the day's average ${term("dew", "dew point")}. The number over each month is its muggy or oppressive days: ${total} a year${total ? `, most in ${MONTH_NAMES[peak]} (${num(bad[peak]!, 0)})` : ""}.${season.length ? ` At least one day in ten is muggy or worse in ${season.length === 12 ? "every month" : season.join(", ")}.` : " Under one day in ten is muggy or worse in every month."}</p>
    ${humidityChart(c, name)}${humidityLegend()}</div>`;
}

export function cityMonths(c: Climate): { picker: Raw; card: Raw } {
  const nice = c.nice ? niceMonthCounts(c.nice) : null;
  return { picker: monthPicker("Read one month in every chart"), card: monthCard(MON3.map((_, i) => cityMonth(c, i, nice))) };
}

// ---------- Compare: the same charts for each city, one above the other, on one scale ----------

export function compareWeather(s: AppState, cities: City[]): Raw {
  const rows = cities.map((city) => ({ city, c: climateOf(s, city) })).filter((r): r is { city: City; c: Climate } => !!r.c);
  const humid = rows.filter((r) => r.c.humid);
  const wet = rows.filter((r) => r.c.wet);
  if (rows.length < 2 || (!humid.length && !wet.length)) return html``;
  const wetMax = Math.max(10, ...wet.flatMap((r) => r.c.wet!));
  const card = monthCard(MON3.map((_, i) => html`<p><b>${MONTH_NAMES[i]}.</b></p><table class="wx-mt"><thead><tr><th scope="col">City</th><th scope="col">Usual day</th><th scope="col">Nice</th><th scope="col">Muggy or worse</th><th scope="col">Wet days</th></tr></thead><tbody>${rows.map(({ city, c }) => {
    const nice = c.nice ? niceMonthCounts(c.nice)[i] : null;
    return html`<tr><th scope="row">${city.name}</th><td class="num">${tempValue(c.lo[i]!)} to ${tempValue(c.hi[i]!)}${tempUnit()}</td><td class="num">${nice ?? "–"}</td><td class="num">${c.humid ? days1(muggyOrWorse(c.humid)[i]!) : "–"}</td><td class="num">${c.wet ? `${days1(c.wet[i]!)} (${num((100 * c.wet[i]!) / DAYS[i]!, 0)}%)` : "–"}</td></tr>`;
  })}</tbody></table>`));
  const total = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0));
  return html`<section class="sheet wx-sheet wx-linked" aria-labelledby="wx-cmp-h">
    <h2 class="ph" id="wx-cmp-h">Weather side by side</h2>
    <p class="note">The same charts for each city, on the same scale. Point at or tap a month, or pick one here, to read it in every city.</p>
    ${monthPicker("Read one month in every city")}
    <div class="pair">${humid.length ? html`<div class="sub"><h3>${term("dew", "Humidity")}</h3><p class="note">Each month's days by how humid they feel; the number over each month is its muggy or oppressive days.</p>${humidityLegend()}
      ${humid.map(({ city, c }) => html`<div class="wx-sm"><p class="wx-sn"><b>${city.name}</b><span>${total(muggyOrWorse(c.humid!))} muggy or worse days a year</span></p>${humidityChart(c, city.name, { compact: true })}</div>`)}</div>` : ""}
    ${wet.length ? html`<div class="sub"><h3>Rain</h3><p class="note">${term("wet", "Wet days")} a month; the share of days that are wet is the chance any day is.</p>
      ${wet.map(({ city, c }) => html`<div class="wx-sm"><p class="wx-sn"><b>${city.name}</b><span>${total(c.wet!)} wet days a year</span></p>${wetMini(c, city.name, wetMax)}</div>`)}</div>` : ""}</div>
    ${card}
  </section>`;
}

