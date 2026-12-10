// Weather you can compare (brief XXI part 3): humidity by dew-point band, wet days with their chance, the same charts
// for each compared city on one scale, and one month read across every chart of the city sheet and of Compare.
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "../pipeline/lib.ts";
import { evaluate } from "../src/core/engine.ts";
import type { Dataset, Profile } from "../src/core/types.ts";
import { DEW_BANDS, dewBand, dewMetric, RULES } from "../src/core/weather-days.ts";
import { WEATHER_TERMS } from "../src/core/weather-terms.ts";
import { loadPublishedDataset } from "../src/registry/load.ts";
import { climateOf, DAYS } from "../src/ui/climate.ts";
import { cityView } from "../src/ui/detail.ts";
import { compareView } from "../src/ui/results.ts";
import { defaultProfile, type AppState } from "../src/ui/state.ts";
import { bandRange, muggyOrWorse } from "../src/ui/wx-link.ts";

const data = loadPublishedDataset(join(ROOT, "public/data/dataset.json")) as Dataset;
const app = (p: Profile, view: AppState["view"] = "city"): AppState => ({ data, profile: p, view, city: null, measure: "air", valuesOpen: false, openGroups: [], live: null, fetchedHere: [], taxOpen: [], moreOpen: false, shareInclude: [] });
const withHumidity = data.cities.filter((c) => data.observations[c.id]?.some((o) => o.metric === dewMetric("muggy"))).map((c) => c.id);
const profileOf = (cities: string[]): Profile => ({ ...defaultProfile(data), cities });

test("humidity bands: the muggy line is the nice-day test's, the bands cover every dew point once", () => {
  assert.equal(DEW_BANDS[3]!.id, "muggy");
  assert.equal(DEW_BANDS[2]!.below, RULES.muggyDew, "muggy or worse starts where 'not muggy' ends");
  for (const [dew, band] of [[-30, 0], [9.99, 0], [10, 1], [14.9, 1], [15, 2], [17.99, 2], [18, 3], [20.9, 3], [21, 4], [35, 4]] as const) assert.equal(dewBand(dew), band, `${dew} °C`);
  assert.deepEqual(muggyOrWorse([[1], [2], [3], [4], [5]]), [9]);
  assert.equal(bandRange(0), "under 10°");
  assert.equal(bandRange(3), "18 to 21°");
  assert.equal(bandRange(4), "21° or more");
  for (const b of DEW_BANDS) assert.match(WEATHER_TERMS[dewMetric(b.id)]!.what, /dew point, averaged over the whole local day/);
});

test("humidity data: each city that has it holds about every day of each month across the five bands", () => {
  assert.ok(withHumidity.length >= 3, `cities with humidity: ${withHumidity.length}`);
  for (const id of withHumidity) {
    const c = climateOf(app(profileOf([id])), data.cities.find((x) => x.id === id)!)!;
    assert.ok(c.humid, id);
    for (let m = 0; m < 12; m++) {
      const sum: number = c.humid!.reduce((a: number, b: number[]) => a + b[m]!, 0);
      assert.ok(Math.abs(sum - DAYS[m]!) < 0.6, `${id} month ${m + 1}: ${sum} days`);
    }
  }
});

test("city sheet: the humidity chart, its band terms, wet-day chances, and one month linked across every chart", () => {
  const id = withHumidity[0]!;
  const p = profileOf([id]);
  const h = cityView(app(p), evaluate(data, p), id).value;
  const climate = h.slice(h.indexOf('id="climate"'), h.indexOf('id="money"'));
  assert.match(h, /class="part wx-linked" id="climate"/);
  assert.match(climate, /class="chart small humid/);
  // Each band's name opens its exact test.
  for (const b of DEW_BANDS) assert.match(climate, new RegExp(`data-term="${dewMetric(b.id)}">${b.label}</button>`));
  assert.match(climate, /muggy or oppressive days: \d+ a year/);
  assert.match(climate, /a \d+% chance any day is wet/, "each wet-day column says the chance");
  assert.match(climate, /has a \d+% chance of being wet/);
  // Twelve month buttons, a card with twelve readouts, and every chart's months marked so one month links them.
  assert.equal(climate.match(/data-act="wx-month"/g)?.length, 12);
  assert.equal(climate.match(/data-read="\d+"/g)?.length, 12);
  for (const cls of ["chart monthchart", "chart small humid", 'class="wetbar"', 'class="cloud"', 'class="sunlen"']) {
    const at = climate.indexOf(cls);
    assert.ok(at > 0, cls);
    const svg = climate.slice(climate.lastIndexOf("<svg", at), climate.indexOf("</svg>", at));
    assert.equal(new Set(svg.match(/data-m="(\d+)"/g)).size, 12, `${cls}: twelve linked months`);
  }
  assert.match(climate, /<b>July\.<\/b>[^<]*Humidity, days: [\d.]+ dry, [\d.]+ comfortable, [\d.]+ humid, [\d.]+ muggy, [\d.]+ oppressive\. [\d.]+ wet days \(a \d+% chance a day\)/);
});

test("Compare: each city's humidity and rain on one scale, linked months, a month table for every city", () => {
  const ids = withHumidity.slice(0, 4);
  const p = profileOf(ids);
  const h = compareView(app(p, "compare"), evaluate(data, p)).value;
  const sheet = h.slice(h.indexOf('class="sheet wx-sheet wx-linked"'));
  assert.ok(sheet.length > 0, "the weather sheet is drawn");
  assert.equal(sheet.match(/class="chart small humid/g)?.length, ids.length);
  assert.equal(sheet.match(/wet days a year<\/span>/g)?.length, ids.length);
  // One scale: the tallest wet-day column of all the cities reaches the same height in each chart's frame.
  const tops = [...sheet.matchAll(/<rect class="wetbar" x="[\d.]+" y="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(Math.min(...tops) >= 16 - 1e-6, "no column above the frame");
  assert.equal(sheet.match(/data-act="wx-month"/g)?.length, 12);
  const aug = sheet.slice(sheet.indexOf('data-read="7"'), sheet.indexOf('data-read="8"'));
  for (const id of ids) assert.match(aug, new RegExp(`<th scope="row">${data.cities.find((c) => c.id === id)!.name}</th>`));
  // A single city has nothing to compare.
  const one = profileOf(ids.slice(0, 1));
  assert.doesNotMatch(compareView(app(one, "compare"), evaluate(data, one)).value, /wx-sheet/);
});
