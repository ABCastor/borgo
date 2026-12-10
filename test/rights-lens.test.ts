// The right to live and work lens: its colours, its list of cities and the sidebar once passports are set
// (found while filming v7: one EU passport painted the land one flat colour, the list printed one letter per line,
// and the sidebar offered "Passport not given" with two passports set).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { lensSpan, stretched } from "../src/ui/map-scale.ts";
import { rightsShort } from "../src/ui/map-card.ts";
import { emptyProfile, type AppState } from "../src/ui/state.ts";
import { valuesSheet } from "../src/ui/values.ts";
import { fixture } from "./fixture.ts";

const root = join(import.meta.dirname, "..");

test("rights lens: allowed and not allowed land differ, even when almost all the land on screen is one or the other", () => {
  // One EU passport, the whole world on screen: about 3% of the land is allowed.
  const world = [...Array(97).fill(0), ...Array(3).fill(1)];
  // Zoomed on Europe: almost all of it is allowed.
  const europe = [...Array(2).fill(0), ...Array(98).fill(1)];
  for (const values of [world, europe, Array(50).fill(1)]) {
    const span = lensSpan("right_to_live", values)!;
    assert.deepEqual(span, [0, 1], "the share of the household allowed is read on its own 0 to 100% scale");
    assert.equal(stretched(0, span), 0);
    assert.equal(stretched(1, span), 1);
    assert.equal(stretched(0.5, span), 0.5, "half the household is halfway");
  }
  // Other lenses keep the visible 5th to 95th percentile.
  assert.deepEqual(lensSpan("nice_days", [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((x) => x * 10)), [0.5, 9.5]);
  assert.equal(lensSpan("right_to_live", []), null);
});

test("rights lens: the list under the map says each city's answer in a few words, the detail stays in its card", () => {
  const r = (status: "yes" | "no" | "unknown", person = "You") => ({ person, allowed: status === "yes", status, via: "", text: "", sources: [] });
  assert.equal(rightsShort([r("yes")]), "allowed");
  assert.equal(rightsShort([r("no")]), "needs a visa");
  assert.equal(rightsShort([r("unknown")]), "not checked");
  assert.equal(rightsShort([r("yes"), r("no", "Anna")]), "1 of 2 allowed");
  assert.equal(rightsShort([r("yes"), r("unknown", "Anna")]), "1 of 2 allowed, 1 not checked");
  assert.equal(rightsShort([]), "no passports given");
  for (const x of [[r("yes")], [r("no")], [r("yes"), r("no", "Anna")]]) assert.ok(rightsShort(x).length <= 24, "short enough to sit beside a city's name");
  // The city's name always keeps room: never a zero-width column that wraps it one letter per line.
  const css = readFileSync(join(root, "src/ui/map.css"), "utf8");
  const cols = css.match(/\.mr-go \{[^}]*grid-template-columns: ([^;]+);/)![1]!;
  assert.doesNotMatch(cols.split(/\s+(?![^(]*\))/)[1]!, /^minmax\(0,/, `the name column has a floor: ${cols}`);
});

test("rights lens: the sidebar shows every passport given, and never offers 'Passport not given' once one is", () => {
  const data = fixture();
  const p = emptyProfile(data);
  p.household = [{ label: "You", citizenships: ["DE", "US"] }];
  const s: AppState = { data, profile: p, view: "cities", city: null, measure: "air", valuesOpen: true, openGroups: [], live: null, fetchedHere: [], taxOpen: [], moreOpen: false, shareInclude: [] };
  const ui = valuesSheet(s).value;
  const elig = ui.slice(ui.indexOf('<section class="elig"'), ui.indexOf("</section>", ui.indexOf('<section class="elig"')));
  assert.doesNotMatch(elig, /Passport not given/);
  assert.match(elig, /<span class="elig-pass">Germany, United States<\/span>/);
  assert.match(elig, /data-act="household"[^>]*>Edit passports and rights</);
  // With no passport, the quick picker is there.
  p.household = [{ label: "You", citizenships: [] }];
  assert.match(valuesSheet(s).value, /<option value="">Passport not given<\/option>/);
});
