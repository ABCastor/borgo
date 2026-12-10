import { canvasPoint, canvasBuffer, scoreShade } from "./map-geometry.ts";
import { candidateScorer, criteriaFor, weightOf, type CityResult } from "../core/engine.ts";
import { project } from "../core/equal-earth.ts";
import { rightToLiveWork } from "../core/rights.ts";
import type { City } from "../core/types.ts";
import { countryLineScores, tileLand, weightedLand } from "../core/land-score.ts";
import { monthsInRange, tileCount, type WorldMap } from "../core/world-map.ts";
import { rangeButton } from "./cards.ts";
import { html, raw, type Raw } from "./dom.ts";
import { local as localText } from "./format.ts";
import { shortLabel } from "./glance.ts";
import { CLOSE } from "./results.ts";
import type { AppState } from "./state.ts";
import { cardFor, pinAfterClick, rightsShort, sameTarget as same, type Target } from "./map-card.ts";

// The Map: the whole world coloured by what the person values. Land tiles carry what is known everywhere (the
// average afternoon high of each month, from a global grid; who in the household may live in each country); city
// points carry everything else, each scored as it would be if the person added it. Their own cities are ringed and
// numbered, and the list beside the map ranks them by whatever the map is coloured by. Under every value but the
// right to live, the land says how many months of its year are in the person's nice-day range. Pointing at a place
// reads it; clicking pins its card (src/ui/map-card.ts), and only the card's button adds it.

import { lensSpan, stretched } from "./map-scale.ts";

interface Palette { lo: number[]; mid: number[]; hi: number[]; land: number[]; landHi: number[]; faint: number[]; ink: string; sheet: string; quiet: string }

const ui = {
  map: null as WorldMap | null,
  loading: null as Promise<void> | null,
  failed: "",
  byCell: new Map<number, number>(),
  view: { k: 1, cx: 0, cy: 0 },
  fitted: false,
  hover: null as Target | null,
  pinned: null as Target | null,
  /** What had the focus when the card was pinned, to give it back when the card closes. */
  opener: null as HTMLElement | null,
  lens: "score",
  /** 0 to 1: places below this share of the colour scale fade. */
  fade: 0,
  results: new Map<string, CityResult>(),
  /** The lowest and highest city on the current lens, which the colour scale spans. */
  span: null as { lo: CityResult; hi: CityResult; min: number; max: number } | null,
  /** The current value's worst and best ends, in its raw unit. */
  scale: null as [number, number] | null,
  palette: null as Palette | null,
  landSpan: [0, 1] as [number, number],
  colourKey: "",
  W: 0,
  H: 0,
  frame: 0,
  cardKey: "",
  drag: null as { x: number; y: number; cx: number; cy: number; moved: boolean } | null,
  pointers: new Map<number, { x: number; y: number }>(),
  pinch: null as { d: number; k: number } | null,
  state: null as AppState | null,
};

const cell = (col: number, row: number) => row * 1000 + col;

// ---------- Data ----------

function ensureMap(onReady: () => void): void {
  if (ui.map || ui.loading) return;
  ui.loading = fetch("data/map.json")
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status}`);
      return r.json() as Promise<WorldMap>;
    })
    .then((m) => {
      ui.map = m;
      for (let i = 0; i < tileCount(m); i++) ui.byCell.set(cell(m.tiles[i * 3]!, m.tiles[i * 3 + 1]!), i);
      onReady();
    })
    .catch(() => {
      ui.failed = "The map's data did not load. Reload the page to try again.";
      onReady();
    });
}

// ---------- Lenses: what the map is coloured by ----------

interface Lens { id: string; label: string; unit?: string }

const FIXED = ["score", "nice_days", "right_to_live", "money_left"];

function lensLabel(id: string, s: AppState): string {
  if (id === "score") return "Your score";
  const c = criteriaFor(s.profile).find((x) => x.id === id);
  return c ? shortLabel(c) : id;
}

/** Every value the map can be coloured by: the four fixed ones, then each dial, the ones that count first. */
function lenses(s: AppState): Lens[] {
  const crit = criteriaFor(s.profile).filter((c) => !FIXED.includes(c.id));
  crit.sort((a, b) => weightOf(s.profile, b) - weightOf(s.profile, a) || shortLabel(a).localeCompare(shortLabel(b)));
  return [...FIXED.map((id) => ({ id, label: lensLabel(id, s) })), ...crit.map((c) => ({ id: c.id, label: shortLabel(c) }))];
}

/**
 * A city's position on the current lens: its score out of 100, or for one value its raw figure placed along that
 * value's own worst-to-best scale (not cut off at either end, so two cities past the worst end still differ).
 * Null where the value has no real data, or for a ruled-out city on the score.
 */
function lensValue(r: CityResult | undefined): number | null {
  if (!r) return null;
  if (ui.lens === "score") return r.ruledOut.length ? null : scoreShade(r.total);
  const l = r.lines.find((x) => x.id === ui.lens);
  if (!l || l.score === null || l.imputed || l.raw.value === null) return null;
  const sc = ui.scale;
  if (!sc || sc[0] === sc[1]) return l.score;
  return (l.raw.value - sc[0]) / (sc[1] - sc[0]);
}

/** A city's shade: its value stretched over the lowest to highest city on the map, so differences show. */
function shade(v: number | null): number | null {
  if (v === null || !ui.span) return v;
  return stretched(v, [ui.span.min, ui.span.max]);
}

function measureSpan(s: AppState): void {
  let lo: CityResult | null = null;
  let hi: CityResult | null = null;
  for (const c of s.data.cities) {
    if (ui.map && ui.W) {
      const [x,y] = toScreen(ui.map, ...project(c.lon, c.lat));
      if (x < 0 || x > ui.W || y < 0 || y > ui.H) continue;
    }
    const r = ui.results.get(c.id);
    const v = lensValue(r);
    if (v === null) continue;
    if (!lo || v < lensValue(lo)!) lo = r!;
    if (!hi || v > lensValue(hi)!) hi = r!;
  }
  const values = [...ui.results.values()].filter(r => {
    if (!ui.map || !ui.W) return true;
    const [x,y] = toScreen(ui.map, ...project(r.city.lon,r.city.lat));
    return x >= 0 && x <= ui.W && y >= 0 && y <= ui.H;
  }).map(lensValue).filter((v): v is number => v !== null);
  const span = lensSpan(ui.lens, values);
  ui.span = lo && hi && span ? {lo,hi,min:span[0],max:span[1]} : null;
}

function lensText(r: CityResult): string {
  if (ui.lens === "score") return r.ruledOut.length ? "ruled out" : `${Math.round(r.total)} / 100`;
  const l = r.lines.find((x) => x.id === ui.lens);
  if (!l) return "";
  if (l.raw.value === null) return localText(l.raw.text || "no data");
  return l.imputed || l.score === null ? "no data" : localText(l.raw.text);
}

/** The person's cities, best first on the current lens. */
function ranked(s: AppState): CityResult[] {
  const mine = s.profile.cities.map((id) => ui.results.get(id)).filter((r): r is CityResult => !!r);
  if (ui.lens === "score") return mine.sort((a, b) => a.rank - b.rank);
  return mine.sort((a, b) => (lensValue(b) ?? -1) - (lensValue(a) ?? -1) || a.rank - b.rank);
}

function hasPassports(s: AppState): boolean {
  return s.profile.household.some((p) => p.citizenships.length > 0);
}

/** How many of the household may live and work in a country without a visa, or null when nobody has said. */
function allowedIn(s: AppState, cc: string): { yes: number; of: number } | null {
  const people = s.profile.household.filter((p) => p.citizenships.length > 0);
  if (!people.length || !cc) return null;
  return { yes: people.filter((p) => rightToLiveWork(s.data, p, cc).allowed).length, of: people.length };
}

// ---------- Colour ----------

/** A CSS colour as sRGB numbers. A colour the page mixes (color-mix, oklab) is read back through a one-pixel canvas. */
function rgbOf(probe: HTMLElement, v: string): number[] {
  probe.style.color = v;
  const c = getComputedStyle(probe).color;
  const m = /^rgba?\(/.test(c) ? c.match(/[\d.]+/g) : null;
  if (m) return m.slice(0, 3).map(Number);
  const px = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!px) return [128, 128, 128];
  px.fillStyle = c;
  px.fillRect(0, 0, 1, 1);
  return [...px.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

function readPalette(host: HTMLElement): Palette {
  const probe = document.createElement("span");
  probe.style.display = "none";
  host.append(probe);
  const css = (v: string) => `rgb(${rgbOf(probe, v).join(" ")})`;
  const p: Palette = {
    lo: rgbOf(probe, "var(--map-lo)"),
    mid: rgbOf(probe, "var(--map-mid)"),
    hi: rgbOf(probe, "var(--map-hi)"),
    land: rgbOf(probe, "var(--map-land)"),
    landHi: rgbOf(probe, "var(--map-land-hi)"),
    faint: rgbOf(probe, "var(--map-faint)"),
    ink: css("var(--ink)"),
    sheet: css("var(--sheet)"),
    quiet: css("var(--quiet)"),
  };
  probe.remove();
  return p;
}

const mix = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i]! - x) * t));
const rgb = (c: number[]) => `rgb(${c[0]} ${c[1]} ${c[2]})`;
const ramp = (p: Palette, t: number) => {
  const v = Math.max(0, Math.min(1, t));
  return rgb(v < 0.5 ? mix(p.lo, p.mid, v * 2) : mix(p.mid, p.hi, (v - 0.5) * 2));
};
/** The land's own scale, lighter than the cities' so their dots stay on top of it: one hue, darker with more months. */
const landRamp = (p: Palette, t: number) => ramp(p, t);

/**
 * Each tile's colour key: "r" and a share for the score, the right to live or a value with a country figure, "m" and a
 * share of the twelve months in the person's range for nice days, or "land" (no figure on land) or "faint" (a country a
 * must-pass right to live rules out).
 */
const scoreMapCities = candidateScorer();
let landLines = new Map<string, Map<string, number>>();
let landContext = "";
let landData: AppState['data'] | null = null;
let landValues = new Map<string, ReturnType<typeof weightedLand>>();

function tileValue(s: AppState, map: WorldMap, i: number): { k: "r" | "m"; v: number } | "land" | "faint" {
  const cc = map.countries[map.tiles[i * 3 + 2]!] ?? "";
  if (ui.lens === "right_to_live") {
    const a = allowedIn(s, cc);
    return a ? { k: "r", v: a.yes / a.of } : "land";
  }
  if (s.profile.dealBreakers.includes("right_to_live")) {
    const a = allowedIn(s, cc);
    if (a && a.yes < a.of) return "faint";
  }
  const k = s.profile.prefs.comfort;
  if (ui.lens === "score") {
    const value = tileLand(landValues.get(cc), monthsInRange(map, i, k.min, k.max) / 12).score;
    return value == null ? "land" : { k: "r", v: value };
  }
  if (ui.lens === "nice_days") return { k: "m", v: monthsInRange(map, i, k.min, k.max) / 12 };
  // Any other value: the country's own figure on it, where one exists; values measured only at cities (money kept,
  // rent) leave the land neutral, so the city dots alone carry them.
  const v = landLines.get(cc)?.get(ui.lens);
  return v == null ? "land" : { k: "r", v };
}

/** Whether the land carries the current lens: the score, the right to live, nice days, or a value with country figures. */
function landCarries(): boolean {
  if (ui.lens === "score" || ui.lens === "right_to_live" || ui.lens === "nice_days") return true;
  for (const m of landLines.values()) if (m.has(ui.lens)) return true;
  return false;
}

// ---------- View: zoom and centre, in projection units ----------

function worldBox(map: WorldMap) {
  return { x0: map.x0, x1: map.x0 + map.cols * map.pitch, y0: map.y0, y1: map.y0 - map.rows * map.pitch };
}

function scale(map: WorldMap): number {
  return (ui.W / (map.cols * map.pitch)) * ui.view.k;
}

function toScreen(map: WorldMap, X: number, Y: number): [number, number] {
  const s = scale(map);
  return [(X - ui.view.cx) * s + ui.W / 2, (ui.view.cy - Y) * s + ui.H / 2];
}

function toWorld(map: WorldMap, x: number, y: number): [number, number] {
  const s = scale(map);
  return [(x - ui.W / 2) / s + ui.view.cx, ui.view.cy - (y - ui.H / 2) / s];
}

/** Zoom stops when a tile is about 44 pixels: closer than that the grid has nothing more to say. */
function maxZoom(map: WorldMap): number {
  return Math.max(1, 44 / (ui.W / map.cols));
}

function clampView(map: WorldMap): void {
  const b = worldBox(map);
  const s = scale(map);
  const hw = ui.W / 2 / s;
  const hh = ui.H / 2 / s;
  ui.view.k = Math.max(1, Math.min(maxZoom(map), ui.view.k));
  ui.view.cx = b.x1 - b.x0 > 2 * hw ? Math.max(b.x0 + hw, Math.min(b.x1 - hw, ui.view.cx)) : (b.x0 + b.x1) / 2;
  ui.view.cy = b.y0 - b.y1 > 2 * hh ? Math.min(b.y0 - hh, Math.max(b.y1 + hh, ui.view.cy)) : (b.y0 + b.y1) / 2;
}

/** Frames the person's cities; the whole world when there are none, or when asked. */
function fit(s: AppState, map: WorldMap, to: "cities" | "world"): void {
  const b = worldBox(map);
  const pts = to === "world" ? [] : s.profile.cities.map((id) => s.data.cities.find((c) => c.id === id)).filter((c): c is City => !!c).map((c) => project(c.lon, c.lat));
  if (!pts.length) {
    ui.view = { k: 1, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 };
    return clampView(map);
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = 0.18; // the least ground shown around a lone city, in projection units (about 1,100 km)
  const bw = Math.max(maxX - minX, span) * 1.5;
  const bh = Math.max(maxY - minY, span) * 1.6;
  const s1 = ui.W / (map.cols * map.pitch);
  // Close enough to tell the cities apart, never so close that a tile grows past about 15 pixels (10 on a phone).
  const tileCap = (ui.W < 600 ? 10 : 15) / (ui.W / map.cols);
  ui.view = { k: Math.min(ui.W / s1 / bw, ui.H / s1 / bh, tileCap), cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  clampView(map);
}

// ---------- Painting ----------

function canvas(): HTMLCanvasElement | null {
  return document.getElementById("map-canvas") as HTMLCanvasElement | null;
}

export function paintMap(): void {
  cancelAnimationFrame(ui.frame);
  ui.frame = requestAnimationFrame(draw);
}

function draw(): void {
  const s = ui.state;
  const map = ui.map;
  const cv = canvas();
  if (!s || !map || !cv) return;
  const stage = cv.parentElement!;
  const W = stage.clientWidth;
  const H = Math.round(W < 600 ? W * 0.92 : W / 2.05);
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (W !== ui.W || H !== ui.H) {
    ui.W = W;
    ui.H = H;
    cv.style.height = `${H}px`;

    if (!ui.fitted) {
      fit(s, map, "cities");
      ui.fitted = true;
    }
    clampView(map);
  }
  const [bw, bh] = canvasBuffer(W, H, dpr);
  if (cv.width !== bw || cv.height !== bh) {
    cv.width = bw;
    cv.height = bh;
  }
  measureSpan(s);
  const landValues: number[] = [];
  for (let i = 0; i < tileCount(map); i++) {
    const [x,y] = toScreen(map,map.x0 + map.tiles[i*3]! * map.pitch,map.y0 - map.tiles[i*3+1]! * map.pitch);
    if (x < 0 || x > W || y < 0 || y > H) continue;
    const v = tileValue(s,map,i);
    if (typeof v !== "string") landValues.push(v.v);
  }
  ui.landSpan = lensSpan(ui.lens, landValues) ?? [0,1];
  const colourKey = JSON.stringify([ui.lens, ui.span?.min, ui.span?.max, ui.landSpan]);
  if (colourKey !== ui.colourKey) {
    ui.colourKey = colourKey;
    swap("map-legend", legend(s));
    swap("map-list", lists(s));
  }
  if (!ui.palette) ui.palette = readPalette(stage);
  const p = ui.palette;
  const ctx = cv.getContext("2d")!;
  ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Land tiles, grouped by colour so each colour is one fill. A wider gap where two countries meet.
  const size = map.pitch * scale(map);
  const base = size >= 4 ? size * 0.1 : Math.min(0.6, size * 0.15);
  const border = size >= 4 ? size * 0.24 : base;
  const radius = Math.min(3, size * 0.22);
  const paths = new Map<string, Path2D>();
  const n = tileCount(map);
  for (let i = 0; i < n; i++) {
    const col = map.tiles[i * 3]!;
    const row = map.tiles[i * 3 + 1]!;
    const [x, y] = toScreen(map, map.x0 + col * map.pitch, map.y0 - row * map.pitch);
    if (x > W || y > H || x + size < 0 || y + size < 0) continue;
    const k = map.tiles[i * 3 + 2]!;
    const side = (c: number, r: number) => {
      const j = ui.byCell.get(cell(c, r));
      return j !== undefined && map.tiles[j * 3 + 2] !== k ? border : base;
    };
    const l = side(col - 1, row) / 2;
    const r = side(col + 1, row) / 2;
    const t = side(col, row - 1) / 2;
    const b = side(col, row + 1) / 2;
    const tv = tileValue(s, map, i);
    const key = typeof tv === "string" ? tv : `${tv.k}${tv.v < ui.fade - 1e-9 ? "f" : "v"}${Math.round(stretched(tv.v, ui.landSpan) * 48)}`;
    let path = paths.get(key);
    if (!path) paths.set(key, (path = new Path2D()));
    if (radius >= 0.8) path.roundRect(x + l, y + t, size - l - r, size - t - b, radius);
    else path.rect(x + l, y + t, size - l - r, size - t - b);
  }
  for (const [key, path] of paths) {
    const v = Number(key.slice(2)) / 48;
    ctx.globalAlpha = key[1] === "f" ? 0.28 : 1;
    ctx.fillStyle = key === "land" ? rgb(p.land) : key === "faint" ? rgb(p.faint) : key[0] === "r" ? ramp(p, v) : landRamp(p, v);
    ctx.fill(path);
  }
  ctx.globalAlpha = 1;

  // The pinned or pointed-at land tile and its place.
  const focus = ui.pinned ?? ui.hover;
  if (focus?.kind === "land") {
    const col = map.tiles[focus.tile * 3]!;
    const row = map.tiles[focus.tile * 3 + 1]!;
    const [x, y] = toScreen(map, map.x0 + col * map.pitch, map.y0 - row * map.pitch);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 1, y - 1, size + 2, size + 2, radius + 1);
    ctx.stroke();
    if (focus.place) {
      const [px, py] = toScreen(map, ...project(focus.place[3], focus.place[2]));
      ctx.fillStyle = p.ink;
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
      label(ctx, p, focus.place[0], px, py, 7, true);
    }
  }

  // Cities: everyone else's first, faint where faded, then the person's own, ringed and numbered.
  const mine = ranked(s);
  const order = new Map(mine.map((r, i) => [r.city.id, i + 1]));
  const rd = Math.max(3.5, Math.min(7, 2.6 + ui.view.k * 0.7));
  const others = s.data.cities.filter((c) => !order.has(c.id)).map((c) => ({ c, v: shade(lensValue(ui.results.get(c.id))) }));
  others.sort((a, b) => (a.v ?? -1) - (b.v ?? -1));
  const placed: number[][] = [];
  for (const { c, v } of others) {
    const [x, y] = toScreen(map, ...project(c.lon, c.lat));
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    dot(ctx, p, x, y, rd, v, false);
  }
  for (const r of mine) {
    const [x, y] = toScreen(map, ...project(r.city.lon, r.city.lat));
    dot(ctx, p, x, y, rd + 2.5, shade(lensValue(r)), true);
    // Labels keep off the person's own dots.
    const o = rd + 5;
    placed.push([x - o, y - o, x + o, y + o]);
  }
  // Labels: the person's cities always, the others once there is room; never on top of each other.
  for (const r of mine) {
    const [x, y] = toScreen(map, ...project(r.city.lon, r.city.lat));
    const box = label(ctx, p, `${order.get(r.city.id)}  ${r.city.name}`, x, y, rd + 7, true, placed, true);
    if (box) placed.push(box);
  }
  if (ui.view.k >= 2.2) {
    for (const { c, v } of [...others].reverse()) {
      if (v !== null && v < ui.fade) continue;
      const [x, y] = toScreen(map, ...project(c.lon, c.lat));
      if (x < 0 || y < 0 || x > W || y > H) continue;
      const box = label(ctx, p, c.name, x, y, rd + 4, false, placed);
      if (box) placed.push(box);
    }
  }
  const hc = focus?.kind === "city" ? s.data.cities.find((c) => c.id === focus.id) : null;
  if (hc) {
    const [x, y] = toScreen(map, ...project(hc.lon, hc.lat));
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, rd + (order.has(hc.id) ? 7 : 4.5), 0, Math.PI * 2);
    ctx.stroke();
  }
  if (cv.matches(":focus-visible")) {
    // The keyboard's pointer: a cross in the middle of the map, which Enter pins.
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      ctx.moveTo(W / 2 + dx * 4, H / 2 + dy * 4);
      ctx.lineTo(W / 2 + dx * 11, H / 2 + dy * 11);
    }
    ctx.stroke();
  }
  placeCard();
}

function dot(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, r: number, v: number | null, mine: boolean): void {
  const faded = v !== null && v < ui.fade;
  ctx.globalAlpha = faded ? 0.3 : 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (v === null) {
    // No real data on this value, or ruled out: an open ring, so a gap never reads as a low score.
    ctx.fillStyle = p.sheet;
    ctx.fill();
    ctx.setLineDash([2, 2]);
    ctx.strokeStyle = p.quiet;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = ramp(p, v);
    ctx.fill();
    ctx.strokeStyle = p.sheet;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  if (mine) {
    ctx.beginPath();
    ctx.arc(x, y, r + 2.2, 0, Math.PI * 2);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * A condensed caps label for a point at (x, y), `gap` pixels from it, with a sheet-coloured halo. It tries the right,
 * the left, above and below, and takes the first spot that overlaps no label already placed; null when none is free.
 * `always` draws it on the right even when every spot is taken (the person's own cities are always named).
 */
function label(ctx: CanvasRenderingContext2D, p: Palette, text: string, x: number, y: number, gap: number, strong: boolean, placed?: number[][], always = false): number[] | null {
  ctx.font = `${strong ? 700 : 600} ${strong ? 14 : 12.5}px Bib, "Barlow Condensed", "Arial Narrow", sans-serif`;
  ctx.letterSpacing = "0.6px";
  const t = text.toUpperCase();
  const w = ctx.measureText(t).width;
  const h = strong ? 14 : 12;
  const spots: [number, number][] = [
    [x + gap, y],
    [x - gap - w, y],
    [x - w / 2, y - gap - h / 2 - 2],
    [x - w / 2, y + gap + h / 2 + 2],
  ];
  const fits = ([lx, ly]: [number, number]) => lx >= 2 && lx + w <= ui.W - 2 && ly - h / 2 >= 0 && ly + h / 2 <= ui.H;
  const box = ([lx, ly]: [number, number]) => [lx - 2, ly - h / 2 - 2, lx + w + 2, ly + h / 2 + 2];
  const free = (b: number[]) => !placed?.some((o) => b[0]! < o[2]! && b[2]! > o[0]! && b[1]! < o[3]! && b[3]! > o[1]!);
  let spot = spots.find((sp) => fits(sp) && free(box(sp)));
  if (!spot && always) spot = spots.find(fits) ?? spots[0]!;
  if (!spot) {
    ctx.letterSpacing = "0px";
    return null;
  }
  const [lx, ly] = spot;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = p.sheet;
  ctx.strokeText(t, lx, ly + 0.5);
  ctx.fillStyle = strong ? p.ink : p.quiet;
  ctx.fillText(t, lx, ly + 0.5);
  ctx.letterSpacing = "0px";
  return box(spot);
}

// ---------- Pointing, dragging, pinching ----------

function at(map: WorldMap, s: AppState, x: number, y: number): Target | null {
  const rd = Math.max(3.5, Math.min(7, 2.6 + ui.view.k * 0.7));
  let best: Target | null = null;
  let bd = Infinity;
  for (const c of s.data.cities) {
    const [cx, cy] = toScreen(map, ...project(c.lon, c.lat));
    const d = Math.hypot(cx - x, cy - y);
    const reach = (s.profile.cities.includes(c.id) ? rd + 5 : rd + 3) + 4;
    if (d < reach && d < bd) [best, bd] = [{ kind: "city", id: c.id }, d];
  }
  // A nearby seed city's generous hit target must not swallow a town directly under the pointer,
  // especially on a zoomed-out phone map (Riyadh used to open Dubai).
  const place = nearestPlace(map, x, y);
  const pp = place ? toScreen(map, ...project(place[3], place[2])) : null;
  if (best && (!pp || bd <= Math.hypot(pp[0] - x, pp[1] - y) + 0.5)) return best;
  const [X, Y] = toWorld(map, x, y);
  const col = Math.floor((X - map.x0) / map.pitch);
  const row = Math.floor((map.y0 - Y) / map.pitch);
  const tile = ui.byCell.get(cell(col, row));
  if (tile === undefined) return null;
  return { kind: "land", tile, place };
}

/** The populated place nearest the pointer, within reach of it on screen (bigger reach when zoomed out). */
function nearestPlace(map: WorldMap, x: number, y: number): WorldMap["places"][number] | null {
  const reach = Math.max(28, 90 / ui.view.k);
  let best: WorldMap["places"][number] | null = null;
  let bd = Infinity;
  for (const pl of map.places) {
    const [px, py] = toScreen(map, ...project(pl[3], pl[2]));
    const d = Math.hypot(px - x, py - y);
    if (d < reach && d < bd) [best, bd] = [pl, d];
  }
  return best;
}

function local(e: PointerEvent): [number, number] {
  const r = canvas()!.getBoundingClientRect();
  return canvasPoint(e.clientX, e.clientY, r, ui.W, ui.H);
}

function onDown(e: PointerEvent): void {
  const map = ui.map;
  if (!map) return;
  const [x, y] = local(e);
  ui.pointers.set(e.pointerId, { x, y });
  try {
    (e.target as Element).setPointerCapture(e.pointerId);
  } catch {
    // a synthetic or already-released pointer: dragging still works while it stays over the map
  }
  if (ui.pointers.size === 2) {
    const [a, b] = [...ui.pointers.values()];
    ui.pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), k: ui.view.k };
    ui.drag = null;
    return;
  }
  ui.drag = { x, y, cx: ui.view.cx, cy: ui.view.cy, moved: false };
}

function onMove(e: PointerEvent): void {
  const map = ui.map;
  const s = ui.state;
  if (!map || !s) return;
  const [x, y] = local(e);
  if (ui.pointers.has(e.pointerId)) ui.pointers.set(e.pointerId, { x, y });
  if (ui.pinch && ui.pointers.size === 2) {
    const [a, b] = [...ui.pointers.values()];
    zoomAt(map, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2, (ui.pinch.k * Math.hypot(a!.x - b!.x, a!.y - b!.y)) / ui.pinch.d / ui.view.k);
    return;
  }
  if (ui.drag) {
    const dx = x - ui.drag.x;
    const dy = y - ui.drag.y;
    if (Math.hypot(dx, dy) > 4) ui.drag.moved = true;
    if (ui.drag.moved) {
      const sc = scale(map);
      ui.view.cx = ui.drag.cx - dx / sc;
      ui.view.cy = ui.drag.cy + dy / sc;
      clampView(map);
      canvas()!.classList.add("is-dragging");
      paintMap();
      return;
    }
  }
  if (e.pointerType !== "mouse") return;
  const t = at(map, s, x, y);
  canvas()!.style.cursor = t ? "pointer" : "grab";
  if (!same(t, ui.hover)) {
    ui.hover = t;
    if (!ui.pinned) renderCard();
    paintMap();
  }
}

function onUp(e: PointerEvent): void {
  const map = ui.map;
  const s = ui.state;
  ui.pointers.delete(e.pointerId);
  if (ui.pointers.size < 2) ui.pinch = null;
  canvas()?.classList.remove("is-dragging");
  const d = ui.drag;
  ui.drag = null;
  if (!map || !s || !d || d.moved || e.type === "pointercancel") return;
  const [x, y] = local(e);
  const next = pinAfterClick(ui.pinned, at(map, s, x, y));
  if (next) pin(next);
  else unpin();
}

/** The map by keyboard: arrows move it, + and − zoom, Enter or Space pins the place under the cross in its middle. */
function onKey(e: KeyboardEvent): void {
  const map = ui.map;
  const s = ui.state;
  if (!map || !s || e.metaKey || e.ctrlKey || e.altKey) return;
  const step = (Math.min(ui.W, ui.H) * 0.12) / scale(map);
  const pan: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
  if (pan[e.key]) {
    ui.view.cx += pan[e.key]![0];
    ui.view.cy += pan[e.key]![1];
    clampView(map);
  } else if (e.key === "+" || e.key === "=") zoomAt(map, ui.W / 2, ui.H / 2, 1.6);
  else if (e.key === "-" || e.key === "_") zoomAt(map, ui.W / 2, ui.H / 2, 1 / 1.6);
  else if (e.key === "Enter" || e.key === " ") {
    const t = at(map, s, ui.W / 2, ui.H / 2);
    if (t) pin(t);
  } else return;
  e.preventDefault();
  if (!ui.pinned) {
    // While moving by keyboard, the card reads whatever is under the cross.
    ui.hover = at(map, s, ui.W / 2, ui.H / 2);
    renderCard();
  }
  paintMap();
}

function onLeave(): void {
  if (!ui.hover) return;
  ui.hover = null;
  if (!ui.pinned) renderCard();
  paintMap();
}

function onWheel(e: WheelEvent): void {
  // Zoom only on a pinch (trackpads send it as ctrl + wheel) or with ⌘/Ctrl held; plain scrolling scrolls the page.
  const map = ui.map;
  if (!map || !(e.ctrlKey || e.metaKey)) return;
  e.preventDefault();
  const r = canvas()!.getBoundingClientRect();
  const [x, y] = canvasPoint(e.clientX, e.clientY, r, ui.W, ui.H);
  zoomAt(map, x, y, Math.exp(-e.deltaY * 0.01));
}

function zoomAt(map: WorldMap, x: number, y: number, f: number): void {
  const [X, Y] = toWorld(map, x, y);
  ui.view.k = Math.max(1, Math.min(maxZoom(map), ui.view.k * f));
  const s = scale(map);
  ui.view.cx = X - (x - ui.W / 2) / s;
  ui.view.cy = Y + (y - ui.H / 2) / s;
  clampView(map);
  paintMap();
}

// ---------- The card: what a pointed-at or pinned place is, and what you can do with it ----------

function placeCard(): void {
  const card = document.getElementById("map-card");
  const map = ui.map;
  const t = ui.pinned ?? ui.hover;
  if (!card || !map || !t || card.hidden) return;
  if (matchMedia("(max-width: 600px)").matches) {
    // On a phone the card is a bottom sheet: the stylesheet places it.
    card.style.left = card.style.top = "";
    return;
  }
  let X: number, Y: number;
  if (t.kind === "city") {
    const c = ui.state!.data.cities.find((x) => x.id === t.id);
    if (!c) return;
    [X, Y] = project(c.lon, c.lat);
  } else {
    X = map.x0 + (map.tiles[t.tile * 3]! + 0.5) * map.pitch;
    Y = map.y0 - (map.tiles[t.tile * 3 + 1]! + 0.5) * map.pitch;
  }
  const [x, y] = toScreen(map, X, Y);
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  const left = Math.max(8, Math.min(ui.W - w - 8, x - w / 2));
  const above = y - h - 18 >= 0;
  card.style.left = `${left}px`;
  card.style.top = `${above ? y - h - 18 : Math.min(ui.H - h - 8, y + 18)}px`;
  card.dataset.side = above ? "above" : "below";
  card.style.setProperty("--arrow", `${Math.max(16, Math.min(w - 16, x - left))}px`);
}

export function renderCard(): void {
  const card = document.getElementById("map-card");
  const s = ui.state;
  const map = ui.map;
  if (!card || !s || !map) return;
  const t = ui.pinned ?? ui.hover;
  if (!t) {
    card.hidden = true;
    ui.cardKey = "";
    return;
  }
  const r = t.kind === "city" ? ui.results.get(t.id) : undefined;
  const lens = r && ui.lens !== "score" && ui.lens !== "nice_days" ? { id: ui.lens, label: lensLabel(ui.lens, s), text: lensText(r) } : null;
  const markup = cardFor(s, t, { map, pinned: !!ui.pinned, result: r, lens }).value;
  const key = `${!!ui.pinned}|${markup}`;
  if (key !== ui.cardKey) {
    const hadFocus = card.contains(document.activeElement);
    card.innerHTML = markup;
    card.classList.toggle("is-pinned", !!ui.pinned);
    // Pinned, the card is a small dialog the keyboard can reach; pointed at, it is read out politely.
    if (ui.pinned) {
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-labelledby", "map-card-name");
      card.removeAttribute("aria-live");
      card.tabIndex = -1;
    } else {
      card.setAttribute("role", "status");
      card.setAttribute("aria-live", "polite");
      card.removeAttribute("aria-labelledby");
      card.removeAttribute("tabindex");
    }
    ui.cardKey = key;
    if (hadFocus && ui.pinned) card.focus({ preventScroll: true });
  }
  card.hidden = false;
  placeCard();
}

/** Pins a place and moves the focus into its card, remembering where the focus was. */
function pin(t: Target | null): void {
  const active = document.activeElement as HTMLElement | null;
  if (t && active && !document.getElementById("map-card")?.contains(active)) ui.opener = active;
  ui.pinned = t;
  ui.hover = null;
  ui.cardKey = "";
  renderCard();
  paintMap();
  if (t) document.getElementById("map-card")?.focus({ preventScroll: true });
}

/** Closes the pinned card and gives the focus back to what opened it. */
function unpin(): void {
  const card = document.getElementById("map-card");
  const back = card?.contains(document.activeElement) || document.activeElement === document.body ? ui.opener : null;
  ui.pinned = null;
  ui.opener = null;
  renderCard();
  paintMap();
  if (back?.isConnected) back.focus({ preventScroll: true });
  else if (back) canvas()?.focus({ preventScroll: true });
}

// ---------- The page around the map: lens pills, legend, fade, ranked lists ----------

function lensPicker(s: AppState): Raw {
  const all = lenses(s);
  const extra = all.filter((l) => !FIXED.includes(l.id));
  const other = !FIXED.includes(ui.lens);
  return html`<div class="ml-row" role="group" aria-label="Colour the map by">
    ${all.filter((l) => FIXED.includes(l.id)).map((l) => html`<button class="pill-btn" data-act="map-lens" data-lens="${l.id}" aria-pressed="${ui.lens === l.id}">${l.label}</button>`)}
    <label class="ml-any ${other ? "is-on" : ""}"><span class="sr">Another value</span><select id="map-lens-any" data-map-lens="1">
      <option value="" ${other ? "" : "selected"}>Any other value…</option>
      ${extra.map((l) => html`<option value="${l.id}" ${ui.lens === l.id ? "selected" : ""}>${l.label}${weightOf(s.profile, criteriaFor(s.profile).find((c) => c.id === l.id)!) === 0 ? " (off)" : ""}</option>`)}
    </select></label>
  </div>`;
}

/** The two ends of the cities' colour scale: the lowest and the highest city on the map, in the value's own words. */
function scaleEnds(): [string, string] {
  if (!ui.span) return ["", ""];
  const raw = (v: number) => ui.lens === "score" ? v * 100 : ui.scale ? ui.scale[0] + v * (ui.scale[1]-ui.scale[0]) : v;
  const ends = [raw(ui.span.min),raw(ui.span.max)];
  return ends.map(v => localText(v.toFixed(1))) as [string,string];
}

function rampBar(lo: string, hi: string, what: Raw | string, land = false): Raw {
  return html`<div class="mlg-row"><span class="mlg-end num">${lo}</span><span class="mlg-ramp ${land ? "is-land" : ""}" aria-hidden="true"></span><span class="mlg-end num">${hi}</span><span class="mlg-what">${what}</span></div>`;
}

function legend(s: AppState): Raw {
  const [lo, hi] = scaleEnds();
  const ends = ui.span ? html` <span class="quiet">(${ui.span.lo.city.name} lowest, ${ui.span.hi.city.name} highest)</span>` : "";
  const rows: Raw[] = [];
  const coverages = [...landValues.values()].map(v => Math.round(tileLand(v, 0).coverage * 100));
  const coverage = coverages.length ? `${Math.min(...coverages)}–${Math.max(...coverages)}%` : "0%";
  const scoreLand = rampBar((ui.landSpan[0]*100).toFixed(0), (ui.landSpan[1]*100).toFixed(0), `Land: ${coverage} of your priorities, depending on country; work and money only at cities; on land, nice days are the months in your temperature range`, true);
  const land = rampBar((ui.landSpan[0]*12).toFixed(1), (ui.landSpan[1]*12).toFixed(1), html`<b>Land:</b> 0 to 12 months in your range ${rangeButton(s, "map")}, by each month's average afternoon high <span class="quiet">(air temperature)</span>`, true);
  if (ui.lens === "nice_days") {
    rows.push(land);
    rows.push(rampBar(lo, hi, html`<b>Cities:</b> nice days a year, dry and mostly clear with the day in your range${ends}`));
  } else if (ui.lens === "right_to_live") {
    rows.push(
      hasPassports(s)
        ? rampBar(`${(ui.landSpan[0]*100).toFixed(0)}%`, `${(ui.landSpan[1]*100).toFixed(0)}%`, "Land: share of your household already allowed, by citizenship and free-movement areas", true)
        : html`<div class="mlg-row"><span class="mlg-what">Add your passports and the map shows where each of you may live and work without a visa.</span><button class="pill-btn" data-act="household">Add passports</button></div>`,
    );
    if (ui.span) rows.push(rampBar(lo, hi, "Cities: existing rights and confirmed entry difficulty, a rough guide, not legal advice"));
  } else {
    rows.push(
      !ui.span
        ? html`<div class="mlg-row"><span class="mlg-what">${ui.lens === "score" ? "Every city on the map is ruled out by a required line. Turn one off in What matters to see them scored." : `No city on the map has data on ${lensLabel(ui.lens, s).toLowerCase()} yet.`}</span></div>`
        : rampBar(lo, hi, ui.lens === "score" ? html`<b>Cities:</b> your score, as each would score among your cities${ends}` : html`<b>Cities:</b> ${lensLabel(ui.lens, s).toLowerCase()}${/ a (year|month)$/.test(lensText(ui.span.hi)) ? lensText(ui.span.hi).match(/ a (year|month)$/)![0] : ""}${ends}`),
    );
    const label = lensLabel(ui.lens, s).toLowerCase();
    rows.push(ui.lens === "score" ? scoreLand : landCarries()
      ? rampBar((ui.landSpan[0]*100).toFixed(0), (ui.landSpan[1]*100).toFixed(0), html`<b>Land:</b> ${label}, scored by each country's own figure`, true)
      : html`<div class="mlg-row"><span class="mlg-sw is-land"></span><span class="mlg-what"><b>Land:</b> ${label} is measured city by city, so only the cities carry it</span></div>`);
    if (s.profile.dealBreakers.includes("right_to_live") && hasPassports(s)) rows.push(html`<div class="mlg-row"><span class="mlg-sw is-faint"></span><span class="mlg-what">Faint land: countries your Required right to live rules out</span></div>`);
  }
  const fadeOut = Math.round(ui.fade * 100);
  return html`<div class="mlg">${rows}
    <p class="hint">The greener, the better the fit. ${ui.lens === "right_to_live" ? "Colour is the share of your household already allowed, 0 to 100%." : "Colour spans the visible 5th–95th percentile, not a fixed score."} Numbers and ranks do not change.</p>
    <div class="mlg-row mlg-keys"><span class="mlg-dot is-mine"></span>your cities, numbered in this order <span class="mlg-dot is-none"></span>${ui.lens === "score" ? "ruled out" : "no data"}</div>
    <label class="mlg-fade"><span>Fade the weakest</span><input type="range" id="map-fade" min="0" max="90" step="5" value="${fadeOut}" style="--fill:${(fadeOut / 90) * 100}%" aria-valuetext="${fadeOut ? `below ${fadeOut}% of the scale` : "nothing faded"}"><output class="num" for="map-fade">${fadeOut ? `below ${fadeOut}%` : "off"}</output></label>
  </div>`;
}

function sourcesLine(map: WorldMap | null): Raw {
  const power = map?.sources.find((x) => x.id === "nasa-power");
  const api = power?.what.match(/API (v[\d.]+)/)?.[1] ?? "";
  const period = power?.period.replace("-", "–") ?? "2001–2025";
  return html`<p class="msrc">Land climate: NASA Langley Research Center's <a href="https://power.larc.nasa.gov/" target="_blank" rel="noopener">POWER</a> project (Climatology API ${api}, MERRA-2, ${period}, read ${power?.retrieved ?? ""}); each tile averages about 150 km of ground. Cities: the same open sources as their sheets. Countries and towns: <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>. In the spirit of Nick Winans' <a href="https://github.com/Nicell/where-to-live" target="_blank" rel="noopener">Where to Live</a> map of the US.</p>`;
}

/** A city's figure in the list beside the map: the right to live in a few words (its card has the detail). */
function listText(r: CityResult): string {
  return ui.lens === "right_to_live" ? rightsShort(r.rights) : lensText(r);
}

function lists(s: AppState): Raw {
  const mine = ranked(s);
  const mineIds = new Set(s.profile.cities);
  const rest = s.data.cities
    .filter((c) => !mineIds.has(c.id))
    .map((c) => ({ r: ui.results.get(c.id), v: lensValue(ui.results.get(c.id)) }))
    .filter((x): x is { r: CityResult; v: number } => !!x.r && x.v !== null)
    .sort((a, b) => b.v - a.v)
    .slice(0, 5);
  const label = lensLabel(ui.lens, s);
  return html`<h3 class="sh mr-h">Your cities</h3>
    <p class="vs-lede">${ui.lens === "score" ? "By your score" : `By ${label.toLowerCase()}`}</p>
    ${mine.length
      ? html`<ol class="mrank">${mine.map((r, i) => {
          const v = lensValue(r);
          return html`<li class="${ui.pinned?.kind === "city" && ui.pinned.id === r.city.id ? "is-on" : ""}"><button class="mr-go" data-act="map-pin" data-city="${r.city.id}" aria-haspopup="dialog"><b class="mr-n num">${i + 1}</b><span class="mr-name">${r.city.name}</span><span class="mr-v num">${listText(r)}</span><span class="mr-bar"><i style="width:${v === null ? 0 : Math.max(3, Math.round(100 * shade(v)!))}%"></i></span></button><button class="chip-x" data-act="remove-city" data-city="${r.city.id}" aria-label="Remove ${r.city.name}">${CLOSE}</button></li>`;
        })}</ol>`
      : html`<p class="vs-lede">None yet. Click a city or a town on the map, then add it from its card.</p>`}
    ${rest.length
      ? html`<h3 class="vs-h">Not on your list yet</h3><p class="vs-lede">The best of the rest on ${ui.lens === "score" ? "your score" : label.toLowerCase()}. Pick one to read its card and add it.</p>
      <ol class="mrank is-rest">${rest.map(({ r }) => html`<li class="${ui.pinned?.kind === "city" && ui.pinned.id === r.city.id ? "is-on" : ""}"><button class="mr-go" data-act="map-pin" data-city="${r.city.id}" aria-haspopup="dialog"><span class="mr-name">${r.city.name}</span><span class="mr-v num">${listText(r)}</span></button></li>`)}</ol>`
      : ""}`;
}

function mapLabel(s: AppState): string {
  const land = ui.lens === "right_to_live" ? "" : ui.lens === "score" ? ", land by your scored country-level priorities" : ", the land by months in your nice-day range";
  return `World map: cities coloured by ${lensLabel(ui.lens, s).toLowerCase()}${land}. Arrows move, plus and minus zoom, Enter opens the card of the place in the middle. Your cities are listed under the map.`;
}

/** The map page's main column. The canvas is created once; refreshMap() redraws everything around it. */
export function mapShell(s: AppState): Raw {
  ui.state = s;
  return html`<section class="sheet msheet" aria-label="Map">
    <div class="mhead">
      <h2 class="sh">Colour the world by</h2>
      <div id="map-lens" class="ml">${lensPicker(s)}</div>
    </div>
    <details class="map-help"><summary>Map help</summary><p class="mhow">City dots follow the selected lens. On Your score, land follows your priorities with country-level figures and household rights, renormalised over the lines known there. Work and money figures exist only at cities; on land, nice days are read as the months whose afternoon high sits in your range, since the land tiles hold monthly temperature, not daily rain, cloud or wind. The rights lens colours land by eligibility instead. <span class="for-mouse">Point at a place to read it; click to pin its card, and add it to your cities from there. Drag to move; pinch or ⌘ + scroll to zoom. By keyboard: arrows move, + and − zoom, Enter pins the place under the cross.</span><span class="for-touch">Tap a place to open its card, and add it to your cities from there. Drag sideways or pinch to move.</span></p></details>
    <div class="mstage" id="map-stage">
      <canvas id="map-canvas" tabindex="0" role="application" aria-roledescription="map" aria-label="${mapLabel(s)}"></canvas>
      <div class="mzoom" role="group" aria-label="Zoom">
        <button data-act="map-zoom" data-d="1" aria-label="Zoom in">${raw('<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v9M1.5 6h9"/></svg>')}</button>
        <button data-act="map-zoom" data-d="-1" aria-label="Zoom out">${raw('<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 6h9"/></svg>')}</button>
        <button class="mz-txt" data-act="map-fit" data-to="cities">Your cities</button>
        <button class="mz-txt" data-act="map-fit" data-to="world">World</button>
      </div>
      <div class="mcard" id="map-card" hidden role="status" aria-live="polite"></div>
      <p class="mload" id="map-load">${ui.failed || "Loading the map…"}</p>
    </div>
    <div class="mfoot">
      <div class="mkey"><div id="map-legend">${legend(s)}</div><div id="map-src">${sourcesLine(ui.map)}</div></div>
      <div class="mlist" id="map-list" role="region" aria-label="Your cities on this map">${lists(s)}</div>
    </div>
  </section>`;
}

/** Recomputes the scores the map shows and redraws it with the lists and the legend. */
export function refreshMap(s: AppState): void {
  ui.state = s;
  if (!ui.map) {
    ensureMap(() => refreshMap(ui.state!));
    const load = document.getElementById("map-load");
    if (load) load.textContent = ui.failed || "Loading the map…";
    return;
  }
  document.getElementById("map-load")?.remove();
  if (!lenses(s).some((l) => l.id === ui.lens)) ui.lens = "score";
  const { weights: _weights, cities: _cities, overrides: _overrides, ...landProfile } = s.profile;
  const context = JSON.stringify(landProfile);
  if (context !== landContext || landData !== s.data) {
    landLines = countryLineScores(s.data, s.profile);
    landContext = context;
    landData = s.data;
  }
  landValues = new Map(ui.map.countries.map(cc => [cc, weightedLand(landLines.get(cc), s.profile)]));
  ui.results = scoreMapCities(s.data, s.profile, s.data.cities.map((c) => c.id));
  const crit = criteriaFor(s.profile).find((c) => c.id === ui.lens);
  ui.scale = crit ? crit.scale(s.profile, s.data) : null;
  measureSpan(s);
  if (ui.pinned?.kind === "city" && !s.data.cities.some((c) => c.id === (ui.pinned as { id: string }).id)) ui.pinned = null;
  swap("map-lens", lensPicker(s));
  swap("map-list", lists(s));
  swap("map-legend", legend(s));
  swap("map-src", sourcesLine(ui.map));
  canvas()?.setAttribute("aria-label", mapLabel(s));
  ui.cardKey = "";
  renderCard();
  paintMap();
}

/** Replaces a region's HTML, keeping focus on the control that had it. */
function swap(id: string, markup: Raw): void {
  const el = document.getElementById(id);
  if (!el) return;
  const active = document.activeElement as HTMLElement | null;
  const keep = active && el.contains(active) ? (active.id || (active.dataset.lens ? `[data-lens="${active.dataset.lens}"]` : active.dataset.city ? `[data-act="${active.dataset.act}"][data-city="${active.dataset.city}"]` : "")) : "";
  el.innerHTML = markup.value;
  if (keep) (keep.startsWith("[") ? el.querySelector<HTMLElement>(keep) : document.getElementById(keep))?.focus({ preventScroll: true });
}

/** Wires the canvas once it is in the page. */
export function mountMap(s: AppState): void {
  ui.state = s;
  ui.W = ui.H = 0;
  ui.palette = null;
  ui.hover = null;
  const cv = canvas();
  if (!cv) return;
  cv.addEventListener("pointerdown", onDown);
  cv.addEventListener("pointermove", onMove);
  cv.addEventListener("pointerup", onUp);
  cv.addEventListener("pointercancel", onUp);
  cv.addEventListener("pointerleave", onLeave);
  cv.addEventListener("wheel", onWheel, { passive: false });
  cv.addEventListener("keydown", onKey);
  cv.addEventListener("focus", paintMap);
  cv.addEventListener("blur", paintMap);
  refreshMap(s);
  document.fonts?.ready.then(paintMap);
}

/** A theme change: colours are read again from the page. */
export function repaletteMap(): void {
  ui.palette = null;
  paintMap();
}

/** Clicks on the map's own controls. True when handled. */
export function mapAction(s: AppState, act: string, el: HTMLElement): boolean {
  const map = ui.map;
  switch (act) {
    case "map-lens":
      ui.lens = el.dataset.lens ?? "score";
      refreshMap(s);
      return true;
    case "map-zoom":
      if (map) zoomAt(map, ui.W / 2, ui.H / 2, Number(el.dataset.d) > 0 ? 1.6 : 1 / 1.6);
      return true;
    case "map-fit":
      if (map) {
        fit(s, map, el.dataset.to === "world" ? "world" : "cities");
        paintMap();
      }
      return true;
    case "map-pin": {
      const id = el.dataset.city!;
      const next = pinAfterClick(ui.pinned, { kind: "city", id });
      const c = s.data.cities.find((x) => x.id === id);
      if (map && c && next) {
        // Bring the pinned city into view if it is off the map.
        const [x, y] = toScreen(map, ...project(c.lon, c.lat));
        if (x < 20 || y < 20 || x > ui.W - 20 || y > ui.H - 20) {
          [ui.view.cx, ui.view.cy] = project(c.lon, c.lat);
          clampView(map);
        }
      }
      if (next) {
        ui.pinned = next;
        swap("map-list", lists(s));
        pin(next);
      } else {
        unpin();
        swap("map-list", lists(s));
      }
      return true;
    }
    case "map-unpin":
      unpin();
      swap("map-list", lists(s));
      return true;
  }
  return false;
}

/** The lens select and the fade slider. True when handled. */
export function mapInput(s: AppState, el: HTMLInputElement | HTMLSelectElement): boolean {
  if (el.dataset.mapLens) {
    ui.lens = el.value || "score";
    refreshMap(s);
    document.getElementById("map-lens-any")?.focus();
    return true;
  }
  if (el.id === "map-fade") {
    ui.fade = Number(el.value) / 100;
    el.style.setProperty("--fill", `${(Number(el.value) / 90) * 100}%`);
    el.setAttribute("aria-valuetext", ui.fade ? `below ${el.value}% of the scale` : "nothing faded");
    const out = el.parentElement?.querySelector("output");
    if (out) out.textContent = ui.fade ? `below ${el.value}%` : "off";
    paintMap();
    return true;
  }
  return false;
}

/** After a place is added from the map: pin it, so the card shows it among the person's cities. */
export function pinCity(id: string): void {
  ui.pinned = { kind: "city", id };
  ui.cardKey = "";
}

/** Escape closes the pinned card. True when there was one. */
export function unpinMap(): boolean {
  if (!ui.pinned) return false;
  unpin();
  if (ui.state) swap("map-list", lists(ui.state));
  return true;
}

