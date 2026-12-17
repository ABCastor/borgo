// Per-city coverage of the published snapshot: the share of scoring lines (src/core/criteria.ts, balanced weights)
// that have an observed figure, counted the way suggest_cities counts it (only lines some city has a figure for), plus
// how many raw observations and which catalogue metrics each city holds. Run after `npm run data`:
//   node pipeline/city-coverage.ts [--json]
import { join } from "node:path";
import { ROOT } from "./lib.ts";
import { loadPublishedDataset } from "../src/registry/load.ts";
import { scoreCandidates } from "../src/core/engine.ts";
import { SUGGEST_MIN_COVERAGE } from "../src/core/suggest.ts";
import { emptyProfile } from "../src/ui/state.ts";
import { PRESETS } from "../src/core/presets.ts";
import { CRITERIA } from "../src/core/criteria.ts";

const ds = loadPublishedDataset(join(ROOT, "public/data/dataset.json"));
const p = emptyProfile(ds);
p.weights = { ...PRESETS.find((x) => x.id === "balanced")!.weights };
const ids = ds.cities.map((c) => c.id);
const res = scoreCandidates(ds, p, ids);
const known = new Set([...res.values()].flatMap((r) => r.lines.filter((l) => l.weight > 0 && l.observed).map((l) => l.id)));
// Every scoring line at the same weight: the share of the whole catalogue that has an observed figure for the city.
const pAll = emptyProfile(ds);
pAll.weights = Object.fromEntries(CRITERIA.map((c) => [c.id, 1]));
const resAll = scoreCandidates(ds, pAll, ids);
const knownAll = new Set([...resAll.values()].flatMap((r) => r.lines.filter((l) => l.weight > 0 && l.observed).map((l) => l.id)));
const rows = ids.map((id) => {
  const r = res.get(id)!;
  const lines = r.lines.filter((l) => l.weight > 0 && known.has(l.id));
  const all = lines.reduce((t, l) => t + l.weight, 0);
  const cov = all === 0 ? 0 : lines.filter((l) => l.observed).reduce((t, l) => t + l.weight, 0) / all;
  const every = resAll.get(id)!.lines.filter((l) => knownAll.has(l.id));
  const whole = every.length === 0 ? 0 : every.filter((l) => l.observed).length / every.length;
  const obs = ds.observations[id] ?? [];
  return { id, name: r.city.name, country: r.city.country, coverage: cov, whole, wholeLines: `${every.filter((l) => l.observed).length}/${every.length}`, lines: `${lines.filter((l) => l.observed).length}/${lines.length}`, metrics: new Set(obs.map((o) => o.metric)).size, observations: obs.length, missing: lines.filter((l) => !l.observed).map((l) => l.id) };
});
if (process.argv.includes("--json")) console.log(JSON.stringify({ min: SUGGEST_MIN_COVERAGE, rows }, null, 1));
else {
  rows.sort((a, b) => a.coverage - b.coverage);
  for (const r of rows) console.log(`${r.id.padEnd(26)} ${(r.coverage * 100).toFixed(0).padStart(3)}%  lines ${r.lines.padEnd(6)} all ${(r.whole * 100).toFixed(0).padStart(3)}% (${r.wholeLines}) metrics ${String(r.metrics).padStart(3)}  missing: ${r.missing.join(",")}`);
  const mean = rows.reduce((t, r) => t + r.coverage, 0) / rows.length;
  console.log(`\n${rows.length} cities, mean whole-catalogue ${(rows.reduce((t, r) => t + r.whole, 0) / rows.length * 100).toFixed(1)}%, mean ${(mean * 100).toFixed(1)}%, min ${(rows[0]!.coverage * 100).toFixed(0)}%, below ${SUGGEST_MIN_COVERAGE * 100}%: ${rows.filter((r) => r.coverage < SUGGEST_MIN_COVERAGE).length}`);
}
