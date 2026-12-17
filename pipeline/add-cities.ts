// Adds seed cities without touching the ones already published: for each entry of a candidates file (the shape of
// data/cities.seed.json) not yet in the seed list, resolves its GeoNames identity exactly as pipeline/sources/geonames.ts
// does (cities15000 dump, CC BY 4.0, the most populous name match in the country), appends it to data/cities.seed.json
// and data/cities.json, and leaves every existing entry as it is. A candidate with no match is reported and skipped.
//   node pipeline/add-cities.ts <candidates.json> [--only id,id,...]
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJson, ROOT, UA, writeJson, type SeedCity } from "./lib.ts";
import type { City } from "../src/core/types.ts";

const [file, ...rest] = process.argv.slice(2);
if (!file) throw new Error("usage: node pipeline/add-cities.ts <candidates.json> [--only id,id,...]");
const only = rest[0] === "--only" ? new Set(rest[1]!.split(",")) : null;

const dir = mkdtempSync(join(tmpdir(), "geonames-"));
const zip = join(dir, "cities15000.zip");
execFileSync("curl", ["-sSL", "-A", UA, "-o", zip, "https://download.geonames.org/export/dump/cities15000.zip"]);
execFileSync("unzip", ["-q", "-o", zip, "-d", dir]);
const rows = readFileSync(join(dir, "cities15000.txt"), "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const candidates = JSON.parse(readFileSync(file, "utf8")) as SeedCity[];
const seeds = await readJson<SeedCity[]>("data/cities.seed.json");
const cities = await readJson<City[]>("data/cities.json");
const have = new Set(seeds.map((s) => s.id));
const before = have.size;
const haveGeo = new Set(cities.map((c) => (c as City & { geonames?: string }).geonames));
let added = 0;
for (const s of candidates) {
  if (have.has(s.id) || (only && !only.has(s.id))) continue;
  const names = new Set([s.name, ...(s.aliases ?? [])].map(fold));
  const match = rows
    .filter((r) => r[8] === s.country && (names.has(fold(r[1]!)) || names.has(fold(r[2]!)) || (r[3] ?? "").split(",").some((a) => names.has(fold(a)))))
    .sort((a, b) => Number(b[14]) - Number(a[14]))[0];
  if (!match) { console.error(`${s.id}: no GeoNames match in ${s.country}`); continue; }
  if (haveGeo.has(match[0]!)) { console.error(`${s.id}: GeoNames ${match[0]} is already a seed city`); continue; }
  const city: City & { geonames?: string } = { id: s.id, name: s.name, country: s.country, lat: Number(match[4]), lon: Number(match[5]), population: Number(match[14]) };
  if (s.region) city.region = s.region;
  if (s.aliases) city.aliases = s.aliases;
  if (s.page === false) city.page = false;
  city.geonames = match[0]!;
  if (match[17]) city.tz = match[17];
  const elevation = Number(match[15] || match[16]);
  if (Number.isFinite(elevation) && elevation > -500) city.elevation = elevation;
  seeds.push(s);
  cities.push(city);
  haveGeo.add(match[0]!);
  added++;
  console.log(`${s.id}: ${match[1]} (GeoNames ${match[0]}, ${city.population} people)`);
}
// The seed file keeps one city a line: new lines are appended, so existing ones stay byte for byte.
const line = (s: SeedCity) => `  { ${Object.entries(s).map(([k, v]) => `"${k}": ${JSON.stringify(v).replace(/,/g, ", ")}`).join(", ")} }`;
const raw = readFileSync(join(ROOT, "data/cities.seed.json"), "utf8").trimEnd();
const fresh = seeds.slice(before).map(line);
if (fresh.length) writeFileSync(join(ROOT, "data/cities.seed.json"), raw.replace(/\n\]$/, "") + ",\n" + fresh.join(",\n") + "\n]\n");
await writeJson("data/cities.json", cities);
console.log(`${added} cities added; ${seeds.length} seed cities`);
