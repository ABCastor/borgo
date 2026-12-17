// What a comparison page says to a search for "A vs B", "cost of living A vs B" or "moving from A to B", how the
// pages link to each other so a crawler reaches every one, and the sitemap's lastmod.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { datePages, pageHash, prerender, type Manifest } from "../scripts/prerender.ts";
import { SITE_ORIGIN } from "../scripts/site.ts";
import type { Dataset } from "../src/core/types.ts";
import { compareFacts, comparisonPairs, headlinePairs, pageData } from "../src/site/facts.ts";
import { loadPublishedDataset } from "../src/registry/load.ts";
import { money as fmtMoney } from "../src/ui/format.ts";

const ROOT = join(import.meta.dirname, "..");
const data = loadPublishedDataset(join(ROOT, "public/data/dataset.json")) as Dataset;
const pages = pageData(data); // only the cities with a page of their own (City.page) are paired and listed
const pairs = comparisonPairs(data);
const dist = mkdtempSync(join(tmpdir(), "borgo-intent-"));
let manifest: Manifest;
const read = (rel: string) => readFileSync(join(dist, rel), "utf8");
const unesc = (s: string) => s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const meta = (page: string) => ({
  title: unesc(page.match(/<title>([^<]*)<\/title>/)![1]!),
  description: unesc(page.match(/<meta name="description" content="([^"]*)"/)![1]!),
  h1: unesc(page.match(/<h1>([^<]*)<\/h1>/)![1]!),
  lede: unesc(page.match(/<p class="lede">([\s\S]*?)<\/p>/)![1]!.replace(/<[^>]+>/g, "")),
});

const APP = `<!doctype html><html><head><title>app</title></head><body><div class="site"><div id="page"></div>\n</div>\n<aside id="sheet" hidden></aside></body></html>`;

before(async () => {
  writeFileSync(join(dist, "index.html"), APP);
  cpSync(join(ROOT, "public/data"), join(dist, "data"), { recursive: true });
  manifest = await prerender(dist, data, { today: "2026-11-15" });
});

after(() => rmSync(dist, { recursive: true, force: true }));

test("a comparison's title, H1 and opening answer 'A vs B' and 'cost of living A vs B' with the pair's own numbers", () => {
  const c = compareFacts(data, "bristol-gb", "edinburgh-gb", pairs);
  const m = meta(read("compare/bristol-gb-vs-edinburgh-gb/index.html"));
  assert.match(m.title, /^Bristol vs Edinburgh: cost of living, take-home pay and weather/);
  assert.match(m.h1, /^Bristol vs Edinburgh: cost of living/);
  // Both cities share pounds, so the numbers are in pounds; the take-home figures are the page's own.
  assert.equal(c.intent.currency, "GBP");
  for (const v of [c.intent.a.takeHome!, c.intent.b.takeHome!]) {
    assert.ok(m.description.includes(fmtMoney(v, "GBP")), `description lacks ${fmtMoney(v, "GBP")}`);
    assert.ok(m.lede.includes(fmtMoney(v, "GBP")), `lede lacks ${fmtMoney(v, "GBP")}`);
  }
  // Both cities have an official rent (ONS for Bristol, the Scottish Government for Edinburgh): both are set side by side.
  assert.ok(c.intent.a.rent !== null && c.intent.b.rent !== null);
  assert.ok(m.description.includes(`One-bedroom rent: ${fmtMoney(c.intent.a.rent!, "GBP")} vs ${fmtMoney(c.intent.b.rent!, "GBP")}`), m.description);
  // ONS counts every tenancy, so Bristol's rent says newcomers pay more; Edinburgh's (homes let that year) does not.
  assert.match(m.lede, /A one-bedroom home rents for about £[\d,]+ a month in Bristol \(all tenancies; newcomers usually pay more\) and £[\d,]+ in Edinburgh\./);
  assert.match(m.lede, /nice days a year/);
});

test("a city without an open rent figure is said to have none, and the description never sets a rent beside nothing", () => {
  // Athens against a city that has an official rent (Athens vs Málaga before brief XXI kept only searched pairs).
  const other = pairs.filter((p) => p.includes("athens-gr")).map((p) => p.find((id) => id !== "athens-gr")!).find((id) => compareFacts(data, "athens-gr", id, pairs).intent.b.rent !== null)!;
  assert.ok(other, "a kept pair of Athens with a city that has an open rent");
  const c = compareFacts(data, "athens-gr", other, pairs);
  const m = meta(read(`compare/${["athens-gr", other].sort().join("-vs-")}/index.html`));
  assert.ok(c.intent.b.rent !== null, `${other} has an open rent`);
  assert.equal(c.intent.a.rent, null);
  assert.match(m.lede, /Athens has no open rent figure yet/);
  assert.ok(!/rent/i.test(m.description), m.description);
});

test("cities in different currencies are compared in euros; the take-home numbers match the money table", () => {
  const c = compareFacts(data, "montreal-ca", "new-york-us", pairs);
  assert.equal(c.intent.currency, "EUR");
  const [ra] = c.results;
  assert.equal(Math.round(c.intent.a.takeHome!), Math.round(ra.money.display.net! / 12));
  assert.ok(c.intent.a.rent !== null && c.intent.b.rent !== null);
  assert.match(c.intent.description, /One-bedroom rent: €[\d,]+ vs €[\d,]+/);
});

test("'moving from A to B' and 'from B to A' are both answered on the one page, with differences that mirror", () => {
  const c = compareFacts(data, "bristol-gb", "edinburgh-gb", pairs);
  assert.ok(c.intent.moving);
  const [ab, ba] = c.intent.moving!;
  assert.match(ab, /^Moving from Bristol to Edinburgh/);
  assert.match(ba, /^Moving from Edinburgh to Bristol/);
  const d = Math.abs(c.intent.a.takeHome! - c.intent.b.takeHome!);
  const said = fmtMoney(d, "GBP");
  assert.ok(ab.includes(`${said} less`) && ba.includes(`${said} more`), `${ab} / ${ba}`);
  const page = read("compare/bristol-gb-vs-edinburgh-gb/index.html");
  assert.ok(page.includes("<h2>Moving between Bristol and Edinburgh</h2>"));
  // Across a border, the page says whether a citizen of the first country needs a visa in the second.
  const x = compareFacts(data, "dubai-ae", "singapore-sg", pairs);
  assert.match(x.intent.moving![0], /citizen of the United Arab Emirates needs a visa or permit/);
});

test("every comparison has its own title and a description of at most 160 characters that carries a number", () => {
  const seen = new Set<string>();
  for (const [a, b] of pairs) {
    const m = meta(read(`compare/${a}-vs-${b}/index.html`));
    assert.ok(!seen.has(m.description), `duplicate description ${m.description}`);
    seen.add(m.description);
    assert.ok(m.description.length <= 160, m.description);
    assert.match(m.description, /\d/, `no number in the description of ${a} vs ${b}`);
    for (const t of [m.title, m.description, m.lede]) assert.ok(!t.includes("\u2014"), `em dash in ${t}`);
  }
});

test("every comparison links to every other comparison of its two cities, and each is reached from several pages", () => {
  const inbound = new Map<string, number>();
  for (const p of manifest.pages) {
    const page = read(`${p.slice(1)}index.html`);
    for (const m of page.matchAll(/href="(?:\.\.\/)*compare\/([a-z0-9-]+-vs-[a-z0-9-]+)\/"/g)) inbound.set(m[1]!, (inbound.get(m[1]!) ?? 0) + 1);
  }
  for (const [a, b] of pairs) {
    const page = read(`compare/${a}-vs-${b}/index.html`);
    for (const [x, y] of pairs.filter(([x, y]) => (x === a || y === a || x === b || y === b) && !(x === a && y === b)))
      assert.ok(page.includes(`href="../../compare/${x}-vs-${y}/"`), `${a}-vs-${b} does not link ${x}-vs-${y}`);
    assert.ok((inbound.get(`${a}-vs-${b}`) ?? 0) >= 5, `${a}-vs-${b} is linked from only ${inbound.get(`${a}-vs-${b}`)} pages`);
  }
  // The hub lists each pair under both of its cities.
  const hub = read("compare/index.html");
  for (const [a, b] of pairs) assert.equal(hub.split(`href="${a}-vs-${b}/"`).length - 1, 2, `${a}-vs-${b} on the hub`);
});

test("llms.txt names work by kind, the quality-of-life index and community figures, and links the work doc it publishes", () => {
  const txt = read("llms.txt");
  assert.match(txt, /^## Work and quality of life$/m);
  assert.match(txt, /--work software/);
  assert.match(txt, /qualityOfLife/);
  assert.match(txt, /quality-of-life index \d+ of 100/);
  assert.match(txt, /^## Community figures \(live\)$/m);
  assert.ok(txt.includes(`${SITE_ORIGIN}/docs/work.md`));
  assert.ok(read("docs/work.md").startsWith("# Work and ambition"));
});

test("lastmod is the day a page's content last changed", () => {
  assert.deepEqual(
    datePages({ "/a/": { hash: "1", lastmod: "2026-11-01" }, "/b/": { hash: "2", lastmod: "2026-11-01" }, "/gone/": { hash: "3", lastmod: "2026-11-01" } }, { "/a/": "1", "/b/": "changed", "/new/": "4" }, "2026-11-15"),
    { "/a/": { hash: "1", lastmod: "2026-11-01" }, "/b/": { hash: "changed", lastmod: "2026-11-15" }, "/new/": { hash: "4", lastmod: "2026-11-15" } },
  );
  assert.equal(pageHash("a", "b"), pageHash("a", "b"));
  assert.notEqual(pageHash("a", "b"), pageHash("ab", ""));
  // Without earlier dates every page is new today; with them, an unchanged page keeps its day in the sitemap.
  const lastmods = [...read("sitemap.xml").matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
  const listed = [...read("sitemap.xml").matchAll(/<loc>/g)].length; // the indexable pages: noindex comparisons are not in the sitemap
  assert.ok(lastmods.length === listed && listed <= manifest.pages.length && lastmods.every((d) => d === "2026-11-15"));
});

test("an unchanged page keeps its earlier lastmod on the next build", async () => {
  const again = mkdtempSync(join(tmpdir(), "borgo-intent-2-"));
  try {
    writeFileSync(join(again, "index.html"), APP);
    cpSync(join(ROOT, "public/data"), join(again, "data"), { recursive: true });
    const earlier = Object.fromEntries(Object.entries(manifest.dates).map(([p, d]) => [p, { ...d, lastmod: "2026-11-01" }]));
    earlier["/cities/"] = { hash: "stale", lastmod: "2026-11-01" };
    const m2 = await prerender(again, data, { dates: earlier, today: "2026-11-20" });
    assert.equal(m2.dates["/compare/bristol-gb-vs-edinburgh-gb/"]!.lastmod, "2026-11-01");
    assert.equal(m2.dates["/cities/"]!.lastmod, "2026-11-20");
    assert.match(readFileSync(join(again, "sitemap.xml"), "utf8"), new RegExp(`<loc>${SITE_ORIGIN}/cities/</loc><lastmod>2026-11-20</lastmod>`));
  } finally {
    rmSync(again, { recursive: true, force: true });
  }
});

test("a new dataset build that changes nothing on a page moves no lastmod, and the page dates its figures by its own day", async () => {
  // Brief XXI: a fix to Greek law (3ab240f) moved all 429 lastmods, because every page printed the dataset's build day.
  const again = mkdtempSync(join(tmpdir(), "borgo-intent-3-"));
  try {
    writeFileSync(join(again, "index.html"), APP);
    cpSync(join(ROOT, "public/data"), join(again, "data"), { recursive: true });
    const earlier = Object.fromEntries(Object.entries(manifest.dates).map(([p, d]) => [p, { ...d, lastmod: "2026-11-01" }]));
    const m2 = await prerender(again, { ...data, version: "2099-01-01" }, { dates: earlier, today: "2026-11-20" });
    const moved = Object.keys(m2.dates).filter((p) => p !== "/" && m2.dates[p]!.lastmod !== "2026-11-01");
    assert.deepEqual(moved, [], "pages whose content did not change keep their day");
    const page = readFileSync(join(again, "city/turin-it/index.html"), "utf8");
    assert.doesNotMatch(page, /2099-01-01/);
    assert.match(page, /figures as of 2026-11-01/);
    assert.match(page, /"dateModified":"2026-11-01"/);
    assert.match(readFileSync(join(again, "city/turin-it/index.md"), "utf8"), /Figures as of 2026-11-01/);
    // No placeholder is left anywhere the build writes text.
    for (const f of ["llms.txt", "llms-full.txt", "sitemap.xml", "compare/index.html", "cities/index.md"]) assert.doesNotMatch(readFileSync(join(again, f), "utf8"), /BORGO-PAGE-AS-OF/, f);
  } finally {
    rmSync(again, { recursive: true, force: true });
  }
});

test("the sitemap lists only the pairs people search: every same-country pair, near and big neighbours, no far strangers", () => {
  const keys = new Set(pairs.map(([a, b]) => `${a}|${b}`));
  const country = new Map(pages.cities.map((c) => [c.id, c.country]));
  for (const a of pages.cities) for (const b of pages.cities) if (a.id < b.id && a.country === b.country) assert.ok(keys.has(`${a.id}|${b.id}`), `${a.id} and ${b.id} share a country`);
  for (const k of ["dublin-ie|london-gb", "amsterdam-nl|berlin-de", "geneva-ch|lyon-fr", "melbourne-au|sydney-au"]) assert.ok(keys.has(k), k);
  // Brief XXI: 366 pairs flooded the sitemap (128 "Discovered, currently not indexed"); far pairs of strangers go.
  for (const k of ["athens-gr|malaga-es", "madrid-es|turin-it"]) assert.ok(!keys.has(k), k);
  assert.ok(pairs.length <= 240, `${pairs.length} pairs`);
  for (const c of pages.cities) assert.ok(pairs.filter((p) => p.includes(c.id)).length >= 3, `${c.id} has at least three pairs`);
  // Every pair has its page; the sitemap lists only the headline pairs (both cities among the HEADLINE_CITIES largest), and the
  // other pages say noindex (17 Dec 2026: 67 sitemap pages crawled in 21 days, none indexed).
  const headline = headlinePairs(data, pairs);
  assert.ok(headline.size > 0 && headline.size < pairs.length / 2, `${headline.size} headline pairs`);
  const locs = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  const compare = locs.filter((l) => /\/compare\/.+-vs-/.test(l));
  assert.equal(compare.length, headline.size);
  assert.ok(compare.every((l) => country.has(l.split("/compare/")[1]!.split("-vs-")[0]!)), "each listed pair is built");
  for (const [a, b] of pairs) {
    const page = read(`compare/${a}-vs-${b}/index.html`);
    assert.equal(/<meta name="robots" content="noindex,follow">/.test(page), !headline.has(`${a}|${b}`), `${a} vs ${b}`);
    assert.equal(locs.includes(`${SITE_ORIGIN}/compare/${a}-vs-${b}/`), headline.has(`${a}|${b}`), `${a} vs ${b} in the sitemap`);
  }
});

test("a city page says how it compares with its own ranks, each with links to the two cities nearest on that figure", () => {
  const page = read("city/dublin-ie/index.html");
  const at = page.indexOf("<h2>How Dublin compares</h2>");
  assert.ok(at > 0);
  const part = page.slice(at, page.indexOf("<h2>", at + 10));
  assert.match(part, /rents for about €[\d,]+ a month: (tied with \d+ other cit(y|ies) for )?the (\d+(st|nd|rd|th) )?(highest|lowest) of \d+ cities\./);
  assert.match(part, /nice days a year: (tied with \d+ other cit(y|ies) for )?the (\d+(st|nd|rd|th) )?(most|fewest) of \d+ cities\./);
  assert.ok((part.match(/<a href="\.\.\/\.\.\/city\/[a-z-]+\/">/g) ?? []).length >= 10, "links to the nearest cities");
  assert.doesNotMatch(part, /city\/dublin-ie\//, "never itself");
  // Different cities, different sentences: the section is each page's own.
  const other = read("city/lisbon-pt/index.html");
  const op = other.slice(other.indexOf("<h2>How Lisbon compares</h2>"));
  assert.notEqual(part.replace(/Dublin/g, "X"), op.slice(0, part.length).replace(/Lisbon/g, "X"));
  assert.match(read("city/dublin-ie/index.md"), /^## How Dublin compares$/m);
});
