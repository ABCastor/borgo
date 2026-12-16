import { buildProfile, type QueryArgs } from "./profile.ts";
import { suggestCities } from "../core/suggest.ts";
import type { Dataset } from "../core/types.ts";

export function suggest(data: Dataset, args: Omit<QueryArgs, "cities"> & { cities?: string[] }) {
  const { profile, assumptions } = buildProfile(data, { ...args, cities: args.cities?.length ? args.cities : [data.cities[0]!.id] });
  if (!args.cities?.length) profile.cities = [];
  return { assumptions, cities: suggestCities(data, profile, undefined, { anywhere: args.suggestAnywhere }), note: "Top published cities not already chosen, near the chosen ones first (same region, and within reach: already allowed, a straightforward route, or the same free-movement area as a chosen city when no passports are given) unless suggestAnywhere. Up to two biggest observed point contributions per city; fewer means fewer scored lines have figures. Missing lines do not count there. Entry difficulty is a rough guide, not legal advice." };
}
export function suggestionsMarkdown(result: ReturnType<typeof suggest>): string {
  return `${result.note}\n\n${result.cities.map((r, i) => `${i + 1}. ${r.name} (${r.id}): ${r.score.toFixed(1)}/100\n   ${r.reasons.map((x) => `${x.line}: ${x.figure}${x.sources.length ? ` (${x.sources.map((s) => `${s.publisher}, ${s.period}`).join("; ")})` : ""}`).join("; ") || "No scored figures."}`).join("\n")}\n\n${result.assumptions.join("\n")}`;
}
