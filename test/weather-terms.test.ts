// Every weather word the site shows has its exact definition one hover, focus or tap away, and each definition names
// the numbers the engine counts with (src/core/weather-days.ts RULES), so the words cannot drift from the counts.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "../pipeline/lib.ts";
import { CRITERIA, DEFAULT_COMFORT } from "../src/core/criteria.ts";
import { evaluate } from "../src/core/engine.ts";
import { METRICS } from "../src/core/metrics.ts";
import type { Dataset, Profile } from "../src/core/types.ts";
import { DAY_SCORES, DEW_BANDS, dewBand, dewMetric, RULES, toDays, type Day, type Hourly } from "../src/core/weather-days.ts";
import { clock, CRITERION_TERM, DAY_TERMS, HUMIDITY_TERMS, weatherDefinition, WEATHER_TERMS } from "../src/core/weather-terms.ts";
import { loadPublishedDataset } from "../src/registry/load.ts";
import { DAY_METRICS } from "../src/ui/climate.ts";
import { cityView } from "../src/ui/detail.ts";
import { compareView } from "../src/ui/results.ts";
import { defaultProfile, type AppState } from "../src/ui/state.ts";
import { era5Period, termText } from "../src/ui/terms.ts";
import { valuesSheet } from "../src/ui/values.ts";

const data = loadPublishedDataset(join(ROOT, "public/data/dataset.json")) as Dataset;
const period = era5Period(data);
const R = RULES;
const DAY = [R.daytime.from, R.daytime.to];

/** The numbers each definition must name: read from RULES here, not from the definitions. */
const NUMBERS: Record<string, { n: number[]; hours?: number[] }> = {
  beach_days: { n: [R.dryMm, R.beach.cloud, R.beach.min, R.beach.max], hours: DAY },
  active_days: { n: [R.active.hours, R.active.min, R.active.max, R.active.windKmh, R.active.rainMm], hours: [R.active.from, R.active.to] },
  muggy_days: { n: [R.muggyDew] },
  grey_days: { n: [R.greyCloud], hours: DAY },
  hot_nights: { n: [R.hotNight] },
  hot_days: { n: [R.hotDay], hours: DAY },
  snow_days: { n: [R.snowCm] },
  windy_days: { n: [R.windyKmh], hours: DAY },
  comfortable: { n: [R.dryMm, R.niceCloud, R.comfort.min, R.comfort.max, R.muggyDew, R.calmKmh], hours: DAY },
  dry: { n: [R.dryMm], hours: DAY },
  clear: { n: [R.niceCloud], hours: DAY },
  notMuggy: { n: [R.muggyDew] },
  calm: { n: [R.calmKmh], hours: DAY },
  wet: { n: [R.wetMm] },
  ...Object.fromEntries(DEW_BANDS.map((b, i) => [dewMetric(b.id), { n: [DEW_BANDS[i - 1]?.below, b.below].filter((x): x is number => x !== undefined && Number.isFinite(x)) }])),
};
const says = (text: string, n: number) => new RegExp(`(^|[^\\d.])${String(n).replace(".", "\\.")}([^\\d]|$)`).test(text);

test("weather terms: each definition names the engine's numbers, its hours, and where and when its figures come from", () => {
  assert.deepEqual(Object.keys(DAY_TERMS).sort(), DAY_SCORES.map((s) => s.metric).sort(), "a definition for every day the engine counts");
  for (const [key, want] of Object.entries(NUMBERS)) {
    const def = weatherDefinition(key, period)!;
    assert.ok(def, `${key} has a definition`);
    for (const n of want.n) assert.ok(says(def, n), `${key} names ${n}: ${def}`);
    for (const h of want.hours ?? []) assert.ok(def.includes(clock(h)), `${key} names ${clock(h)}: ${def}`);
    assert.match(def, new RegExp(`ERA5[^.]*${period}`), `${key} says its source and years`);
    assert.match(def, /feels-like|air|dew point|cloud|rain|snow|wind/, `${key} says what it reads`);
  }
  assert.match(period, /^\d{4}-\d{4}$/);
  assert.deepEqual(DEFAULT_COMFORT.min, R.comfort.min, "the starting range the definition names is the app's");
  assert.deepEqual(DEFAULT_COMFORT.max, R.comfort.max);
  // The metric descriptions (the MCP tools and the Data page read them) are the same words.
  for (const id of [...DAY_SCORES.map((s) => s.metric), ...DEW_BANDS.map((b) => dewMetric(b.id))]) assert.equal(METRICS[id]!.description, WEATHER_TERMS[id]!.what, id);
});

test("weather terms: the numbers named are the ones the engine's tests turn on", () => {
  const base: Day = { date: "2025-07-01", month: 6, tmax: 26, tmin: 18, fmax: 26, fmin: 18, dayAir: 26, dayFeels: 26, dayFeelsMax: 27, dayCloud: 30, dayWind: 10, dayPrecip: 0, precip: 0, snow: 0, dew: 12, active: false };
  const test = (metric: string, d: Partial<Day>) => DAY_SCORES.find((s) => s.metric === metric)!.test({ ...base, ...d });
  const edge: [string, Partial<Day>, Partial<Day>][] = [
    ["muggy_days", { dew: R.muggyDew }, { dew: R.muggyDew - 0.01 }],
    ["grey_days", { dayCloud: R.greyCloud }, { dayCloud: R.greyCloud - 0.01 }],
    ["hot_nights", { tmin: R.hotNight + 0.01 }, { tmin: R.hotNight }],
    ["hot_days", { dayFeelsMax: R.hotDay }, { dayFeelsMax: R.hotDay - 0.01 }],
    ["snow_days", { snow: R.snowCm }, { snow: R.snowCm - 0.01 }],
    ["windy_days", { dayWind: R.windyKmh }, { dayWind: R.windyKmh - 0.01 }],
    ["beach_days", { dayCloud: R.beach.cloud, dayFeels: R.beach.min }, { dayCloud: R.beach.cloud + 0.01, dayFeels: R.beach.min }],
    ["beach_days", { dayFeels: R.beach.max, dayCloud: 0 }, { dayFeels: R.beach.max + 0.01, dayCloud: 0 }],
    ["beach_days", { dayPrecip: R.dryMm - 0.01, dayFeels: 28, dayCloud: 0 }, { dayPrecip: R.dryMm, dayFeels: 28, dayCloud: 0 }],
  ];
  for (const [metric, pass, fail] of edge) {
    assert.equal(test(metric, pass), true, `${metric} passes at ${JSON.stringify(pass)}`);
    assert.equal(test(metric, fail), false, `${metric} fails at ${JSON.stringify(fail)}`);
  }
  // Run or ride: the window's hours, feels-like range, wind and rain, from synthetic hours.
  const hours = (at: (h: number) => { feels?: number; wind?: number; precip?: number }): Hourly => {
    const o: Hourly = { time: [], temperature_2m: [], apparent_temperature: [], dew_point_2m: [], precipitation: [], snowfall: [], cloud_cover: [], wind_speed_10m: [] };
    for (let h = 0; h < 24; h++) {
      const v = { feels: 30, wind: 10, precip: 0, ...at(h) };
      o.time.push(`2025-04-01T${String(h).padStart(2, "0")}:00`);
      o.temperature_2m.push(v.feels); o.apparent_temperature.push(v.feels); o.dew_point_2m.push(5); o.precipitation.push(v.precip); o.snowfall.push(0); o.cloud_cover.push(20); o.wind_speed_10m.push(v.wind);
    }
    return o;
  };
  const active = (at: Parameters<typeof hours>[0]) => toDays(hours(at))[0]!.active;
  const a = R.active;
  const window = (h: number) => h >= 10 && h < 10 + a.hours;
  assert.equal(active((h) => (window(h) ? { feels: a.max } : {})), true, "feels at the top of the range");
  assert.equal(active((h) => (window(h) ? { feels: a.max + 0.1 } : {})), false);
  assert.equal(active((h) => (window(h) ? { feels: a.min } : {})), true);
  assert.equal(active((h) => (window(h) ? { feels: 15, wind: a.windKmh } : {})), false, "wind at the limit fails");
  assert.equal(active((h) => (window(h) ? { feels: 15, ...(h === 11 ? { precip: a.rainMm } : {}) } : {})), false, "rain in the window fails");
  assert.equal(active((h) => (window(h) ? { feels: 15, ...(h === 11 ? { precip: a.rainMm - 0.01 } : {}) } : {})), true, "a trace under the limit passes");
  assert.equal(active((h) => (h >= a.from - a.hours && h < a.from ? { feels: 15 } : {})), false, "a window before the first hour does not count");
  assert.equal(active((h) => (h >= a.to - a.hours && h < a.to ? { feels: 15 } : {})), true, "the last window ends at the last hour");
  // Humidity bands meet where the muggy test starts.
  assert.equal(DEW_BANDS[dewBand(R.muggyDew)]!.id, "muggy");
  assert.equal(DEW_BANDS[dewBand(R.muggyDew - 0.01)]!.id, "humid");
  assert.ok(Object.keys(HUMIDITY_TERMS).length === DEW_BANDS.length);
});

const app = (p: Profile, o: Partial<AppState> = {}): AppState => ({ data, profile: p, view: "city", city: null, measure: "air", valuesOpen: true, openGroups: [], live: null, fetchedHere: [], taxOpen: [], moreOpen: false, shareInclude: [], ...o });
const termKeys = (h: string) => [...h.matchAll(/class="term" data-term="([^"]+)"/g)].map((m) => m[1]!);

test("weather terms: every weather word on the city sheet, What matters and Compare opens its definition", () => {
  const weather = CRITERIA.filter((c) => c.category === "climate");
  for (const c of weather) assert.ok(CRITERION_TERM[c.id], `the weather line ${c.id} has a definition`);
  const p: Profile = { ...defaultProfile(data), cities: ["lisbon-pt", "dublin-ie", "singapore-sg"] };
  for (const c of weather) p.weights[c.id] = 5;
  const e = evaluate(data, p);
  const sheet = cityView(app(p), e, "lisbon-pt").value;
  const at = sheet.indexOf('id="climate"');
  assert.ok(at > 0, "the city sheet has its Climate section");
  const climate = sheet.slice(at, sheet.indexOf("</section>", at));
  const values = valuesSheet(app(p, { view: "cities", openGroups: ["climate"] })).value;
  const closed = valuesSheet(app(p, { view: "cities" })).value;
  const compare = compareView(app(p, { view: "compare" }), e).value;
  for (const [where, h] of [["climate", climate], ["values", values], ["values closed", closed], ["compare", compare]] as const) {
    const keys = termKeys(h);
    assert.ok(keys.length, `${where} has terms`);
    for (const k of keys) assert.ok(termText(k, period), `${where}: "${k}" has a definition`);
  }
  // The weather-day cells: each name is a term button (focusable, tappable), not a hover-only title.
  const shown = DAY_METRICS.filter((id) => climate.includes(`data-term="${id}"`));
  assert.ok(shown.length >= 6, `weather days shown as terms: ${shown}`);
  assert.doesNotMatch(climate, /class="dcell" title=/);
  // Every weather line in What matters and Compare names its definition; no button sits inside a label.
  assert.doesNotMatch(values, /<label[^>]*>(?:(?!<\/label>).)*<button type="button" class="term"/s);
  for (const c of weather) {
    assert.match(values, new RegExp(`<span class="val-n"><button type="button" class="term" data-term="${CRITERION_TERM[c.id]}">[^<]*</button></span>[\\s\\S]{0,400}?id="w-${c.id}"`), `${c.id} in What matters`);
    assert.match(compare, new RegExp(`<th scope="row"><button type="button" class="term" data-term="${CRITERION_TERM[c.id]}"`), `${c.id} in Compare`);
  }
  // The section's help: what it is, how a nice day is counted, how to change it, in a disclosure.
  const help = climate.slice(climate.indexOf('<details class="wx-help">'), climate.indexOf("</details>"));
  assert.match(help, /What this is\.[\s\S]*ERA5[\s\S]*2021-2025|What this is\.[\s\S]*ERA5/);
  assert.ok(help.includes(period));
  assert.match(help, /How a nice day is counted\./);
  for (const n of [R.dryMm, R.niceCloud]) assert.ok(says(help, n), `the help names ${n}`);
  assert.match(help, /How to change it\.[\s\S]*data-act="comfort"/);
});

test("weather terms: the MCP view carries every definition, and a weather ranking names its own", async () => {
  const { viewHtml } = await import("../src/mcp/view.ts");
  const h = viewHtml();
  const m = /const BORGO_TERMS = (\{.*?\});\n/.exec(h);
  assert.ok(m, "the view carries the definitions");
  const t = JSON.parse(m![1]!) as { period: string; defs: Record<string, string>; what: Record<string, string>; byMeasure: Record<string, string> };
  assert.equal(t.period, period);
  for (const k of Object.keys(WEATHER_TERMS)) assert.equal(t.defs[k], weatherDefinition(k, period), k);
  for (const id of ["nice_days", "muggy_days", "active_days", "grey_days", "wet_days", "dry_days", "beach", "humidity_muggy_days"]) assert.ok(t.byMeasure[id], `${id} has a definition in the view`);
  assert.doesNotMatch(h, /what: "under 1 mm of rain from 8 am to 8 pm"/, "the view's tests are not hand-written");
});
