// How a group's dial shares its weight over its parts: one function the site, the engine's callers and the MCP App view
// (which carries this file as it is, so it imports nothing) all use.

/**
 * New weights for a group's parts when the group's dial moves to `total`. Parts keep their proportions; when every
 * part is at 0, the new weight is shared by their default weights, or equally when those are 0 too. A part that does
 * not apply to the person (`applies: false`: a position line with no stance, childcare without a young child) never
 * takes weight; when none applies, every part stays at 0. The parts add up to exactly `total`, in hundredths (the
 * precision weights are kept at), each rounded by largest remainder.
 */
export function splitGroupWeight(parts: { id: string; weight: number; defaultWeight: number; applies?: boolean }[], total: number): Record<string, number> {
  const t = Math.round(Math.max(0, Number.isFinite(total) ? total : 0) * 100);
  if (!parts.length) return {};
  const live = parts.filter((p) => p.applies !== false);
  const share = (p: { weight: number }) => Math.max(0, p.weight);
  const sum = live.reduce((s, p) => s + share(p), 0);
  const defaults = live.reduce((s, p) => s + Math.max(0, p.defaultWeight), 0);
  const basis = (p: (typeof parts)[number]) =>
    p.applies === false ? 0 : sum > 0 ? share(p) / sum : defaults > 0 ? Math.max(0, p.defaultWeight) / defaults : 1 / live.length;
  const exact = parts.map((p) => (live.length ? t * basis(p) : 0));
  const out = exact.map(Math.floor);
  let left = live.length ? t - out.reduce((a, b) => a + b, 0) : 0;
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).filter(({ i }) => parts[i]!.applies !== false).sort((a, b) => b.r - a.r || exact[b.i]! - exact[a.i]!);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i]!++;
    left--;
  }
  return Object.fromEntries(parts.map((p, i) => [p.id, out[i]! / 100]));
}
