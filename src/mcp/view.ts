// Borgo's answers as an MCP App view (extension io.modelcontextprotocol/ui): one HTML document the host renders in a
// sandboxed iframe, fed the result of rank_cities, compare_cities, get_city or net_pay over postMessage, and, where the
// host allows it, asking Borgo's tools again from a click (the program is src/mcp/view-client.ts, what it draws
// src/mcp/view-draw.ts). It looks like the site because its CSS is built from the site's (src/mcp/view-style.ts) and it
// carries the site's fonts as bytes. It needs no network, so it declares no CSP domains.
import { readFileSync } from "node:fs";
import { DATASET_PATH } from "../agent/dataset.ts";
import { CRITERIA } from "../core/criteria.ts";
import { METRICS } from "../core/metrics.ts";
import { project } from "../core/equal-earth.ts";
import { GROUPS, groupOf } from "../core/groups.ts";
import { WORK_KINDS } from "../core/work.ts";
import { CRITERION_TERM, era5Period, measureTerm, WEATHER_TERMS, weatherDefinition } from "../core/weather-terms.ts";
import { chartSource, clientSource, literal, styleSource } from "./chart-source.ts";
import { CARD_METRICS, CLIMATE_METRICS, LIMIT_CHOICES, measures, REGION_CHOICES } from "./measures.ts";
import { SERVER_VERSION } from "./tools.ts";
import { APPS_PROTOCOL } from "./view-id.ts";

export { APPS_PROTOCOL, VIEW_MIME, VIEW_URI } from "./view-id.ts";

// The weather definitions the view shows (src/core/weather-terms.ts), with the years the published figures cover.
const TERMS = (() => {
  const period = era5Period(JSON.parse(readFileSync(DATASET_PATH, "utf8")) as { observations: Record<string, { source: string; period: string }[]> });
  const keys = Object.keys(WEATHER_TERMS);
  const measuresWith = [...Object.keys(METRICS), ...CRITERIA.map((c) => c.id)].map((id) => [id, measureTerm(id)] as const).filter((e): e is readonly [string, string] => !!e[1]);
  return {
    period,
    defs: Object.fromEntries(keys.map((k) => [k, weatherDefinition(k, period)!])),
    what: Object.fromEntries(keys.map((k) => [k, WEATHER_TERMS[k]!.what.replace(/^[^:]+: /, "").replace(/\.$/, "")])),
    byMeasure: Object.fromEntries(measuresWith),
  };
})();

/**
 * The priorities as the site groups them (src/core/groups.ts) and what each line means, from the one place the site
 * reads it: a weather line's term (src/core/weather-terms.ts, with the years its figures cover), any other line's question.
 */
const PRIORITIES = (() => {
  const data = JSON.parse(readFileSync(DATASET_PATH, "utf8")) as { cities: { id: string; name: string; country: string; lat: number; lon: number }[]; fx: { base: string; rates: Record<string, number> } };
  return {
    groups: GROUPS.map((g) => ({ id: g.id, label: g.label, question: g.question })),
    lineGroup: Object.fromEntries(CRITERIA.map((c) => [c.id, groupOf(c)])),
    lineDefs: Object.fromEntries(CRITERIA.map((c) => [c.id, CRITERION_TERM[c.id] ? weatherDefinition(CRITERION_TERM[c.id]!, TERMS.period)! : c.question])),
    defaults: Object.fromEntries(CRITERIA.map((c) => [c.id, c.defaultWeight])),
    work: WORK_KINDS.map((k) => ({ id: k.id, label: k.label })),
    currencies: [data.fx.base, ...Object.keys(data.fx.rates)].sort(),
    // Every published city on the Equal Earth map: the chat's map shows them all, the ones in the answer highlighted.
    places: data.cities.map((c) => { const [x, y] = project(c.lon, c.lat); return [c.id, c.name, c.country, Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4] as const; }),
  };
})();

// What the view's program is told about Borgo at build time.
const BORGO = { protocol: APPS_PROTOCOL, version: SERVER_VERSION, measures: measures(), regions: REGION_CHOICES, limits: LIMIT_CHOICES, cardMetrics: CARD_METRICS, climateMetrics: CLIMATE_METRICS, ...PRIORITIES, castor: "https://abcastor.com" };

let cached: string | null = null;

/** The view document. The chart and client code are the sources themselves, with their types stripped. */
export function viewHtml(): string {
  if (cached) return cached;
  const { css, fonts, signature } = styleSource();
  cached = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Borgo</title><style>${css}</style></head><body><div id="app"><p class="wait">Waiting for the answer…</p></div><script type="module">\nconst BORGO_FONTS = ${literal(fonts)};\nconst BORGO_TERMS = ${literal(TERMS)};\nconst BORGO_SIGNATURE = ${literal(signature)};\n${chartSource()}\nconst BORGO = ${literal(BORGO)};\n${clientSource()}</script></body></html>`;
  return cached;
}
