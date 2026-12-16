import { scoreCandidates, type CityResult } from "./engine.ts";
import { hasRightsGiven, householdRights } from "./rights.ts";
import type { Dataset, Iso2, Profile } from "./types.ts";
import { regionOf } from "./visit-region.ts";

export interface Suggestion {
  id: string;
  name: string;
  country: string;
  score: number;
  coverage: number;
  requestedCoverage: number;
  missing: string[];
  reasons: { line: string; figure: string; points: number; sources: { publisher: string; period: string; url: string }[] }[];
  /** In one of the regions of the cities already chosen (always true when the person asked for anywhere, or chose none). */
  near: boolean;
  /** Within reach: everyone given can already live and work there or has a straightforward route; for someone with no
   * passports given, the country is one already chosen or under the same free-movement area as one already chosen. */
  open: boolean;
}

/** Where suggestions may come from: near the chosen cities (default) or anywhere, when the person asked for that. */
export interface SuggestScope { anywhere?: boolean }

/**
 * Whether a person could plausibly live in `country`, judged the simple way a person would: their own checked rights
 * when they gave any; otherwise "the same footing as a place they already chose" (that country itself, or one the
 * same free-movement area covers, such as Zurich beside Lisbon). Anything else is unknown and typically hard, so it
 * is not suggested first.
 */
function withinReach(data: Dataset, profile: Profile, country: Iso2, chosen: Set<Iso2>): boolean {
  const footing = chosen.has(country) || (data.rights ?? []).some((a) => a.territory.includes(country) && [...chosen].some((c) => a.territory.includes(c) || a.members.includes(c)));
  const household = profile.household ?? [];
  if (!household.some(hasRightsGiven)) return footing;
  const rights = householdRights(data, household, country);
  return household.every((p, i) => hasRightsGiven(p) ? rights[i]!.allowed || rights[i]!.entryLevel === "straightforward" : footing);
}

/** A suggestion needs figures for most of what the person weighted, or a city with gaps outranks one fully known. */
export const SUGGEST_MIN_COVERAGE = 0.75;

/** Published candidates only, with the same score they receive when added. Unknown requirements are not passes.
 * Coverage counts only lines some candidate has a figure for: a salary not yet given, or a 1-5 line the person has
 * not rated anywhere, is a gap for every city and says nothing about one of them. Cities short of
 * SUGGEST_MIN_COVERAGE come after the well-covered ones, ordered by score times coverage. Before either, place: cities in the
 * region of those already chosen and within reach (withinReach) come first, so a comparison of Lisbon and Berlin with no
 * passports given suggests European cities, not San Francisco; `scope.anywhere` drops the region preference. */
export function suggestCities(data: Dataset, profile: Profile, published = data.publishedCityIds ?? data.cities.map((c) => c.id), scope: SuggestScope = {}): Suggestion[] {
  const candidates = published.filter((id) => !profile.cities.includes(id));
  const chosenCountries = new Set(profile.cities.map((id) => data.cities.find((c) => c.id === id)?.country).filter((c): c is Iso2 => !!c));
  const regions = new Set([...chosenCountries].map((c) => regionOf(c)));
  const near = (country: Iso2) => scope.anywhere || !regions.size || regions.has(regionOf(country));
  const open = (country: Iso2) => !chosenCountries.size && !(profile.household ?? []).some(hasRightsGiven) ? true : withinReach(data, profile, country, chosenCountries);
  const eligible = [...scoreCandidates(data, profile, candidates).values()]
    .filter((r) => candidates.includes(r.city.id) && !r.ruledOut.length && !r.unresolved.length);
  const known = new Set(eligible.flatMap((r) => r.lines.filter((l) => l.weight > 0 && l.observed).map((l) => l.id)));
  const cover = (r: CityResult): number => {
    const lines = r.lines.filter((l) => l.weight > 0 && known.has(l.id));
    const all = lines.reduce((t, l) => t + l.weight, 0);
    return all === 0 ? 0 : lines.filter((l) => l.observed).reduce((t, l) => t + l.weight, 0) / all;
  };
  const scored = eligible.map((r) => ({ r, c: cover(r), near: near(r.city.country), open: open(r.city.country) }));
  // Near and within reach first, then near, then within reach elsewhere, then the rest; inside each, the score.
  const place = (x: { near: boolean; open: boolean }) => (x.near ? 0 : 2) + (x.open ? 0 : 1);
  const rank = (x: { r: CityResult; c: number }): [number, number] => x.c >= SUGGEST_MIN_COVERAGE ? [1, x.r.total] : [0, x.r.total * x.c];
  const ranked = scored.sort((a, b) => { const [ga, sa] = rank(a), [gb, sb] = rank(b); return place(a) - place(b) || gb - ga || sb - sa || a.r.city.id.localeCompare(b.r.city.id); });
  return ranked.slice(0, 5).map(({ r, near: isNear, open: isOpen }) => ({
    id: r.city.id, name: r.city.name, country: r.city.country, score: r.total,
    coverage: r.coverage, requestedCoverage: r.requestedCoverage,
    missing: r.lines.filter((l) => l.weight > 0 && known.has(l.id) && (l.raw.value === null || l.basis)).map((l) => l.label),
    reasons: r.lines.filter((l) => l.weight > 0 && l.observed)
      .sort((a, b) => b.points - a.points || a.id.localeCompare(b.id)).slice(0, 2)
      .map((l) => ({ line: l.label, figure: l.raw.text, points: l.points, sources: l.raw.sources.map((s) => {
        if (s.origin.kind === "you") return { publisher: "Your figure", period: "yours", url: "" };
        const o = s.origin.observation;
        const source = data.sources[o.source];
        return { publisher: source?.publisher ?? o.source, period: o.period, url: source?.url ?? "" };
      }) })),
    near: isNear, open: isOpen,
  }));
}
