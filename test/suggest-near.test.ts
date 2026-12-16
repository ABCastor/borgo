// Cities that also fit are suggested near what the person chose and within their reach first. Before 0.6.3 a comparison
// of Lisbon, Torino and Berlin with no passports given suggested San Francisco, Seattle and Zurich (live test, 16 Dec
// 2026): places in another continent whose right to live is unknown and, for most people, hard.
import assert from "node:assert/strict";
import { test } from "node:test";
import { remoteHarness } from "./mcp-harness.ts";

const EUROPE = ["Lisbon", "Torino", "Berlin"];

async function calls(list: { tool: string; args: Record<string, unknown> }[]) {
  const h = await remoteHarness();
  try {
    const out: any[] = [];
    for (const c of list) out.push(((await h.client.callTool({ name: c.tool, arguments: c.args })) as any).structuredContent);
    return out;
  } finally {
    await h.close();
  }
}

test("suggestions: a European comparison with no passports suggests European cities under the same free-movement rules", async () => {
  const [founder, plain, five] = await calls([
    { tool: "compare_cities", args: { cities: EUROPE, work: "software", preset: "founder" } },
    { tool: "compare_cities", args: { cities: EUROPE, work: "software" } },
    { tool: "suggest_cities", args: { cities: EUROPE, work: "software", preset: "founder" } },
  ]);
  for (const s of [founder, plain]) {
    assert.equal(s.suggestions.length, 3);
    for (const x of s.suggestions) assert.ok(!["US", "CA", "AU", "SG", "JP", "AE", "GB"].includes(x.country), `${x.name} (${x.country}) is not in the EU, EEA or Switzerland`);
  }
  // The live case: the founder weights put San Francisco and Seattle top across the world; they no longer lead.
  assert.ok(!founder.suggestions.some((x: any) => x.name === "San Francisco" || x.name === "Seattle"), founder.suggestions.map((x: any) => x.name).join(", "));
  assert.ok(five.cities.every((x: any) => x.near && x.open), "suggest_cities says why each one comes first");
});

test("suggestions: a household's own passports decide reach, and suggestAnywhere drops only the region preference", async () => {
  const us = [{ passports: ["US"] }];
  const [near, anywhere, it, northAmerica] = await calls([
    { tool: "suggest_cities", args: { cities: ["Lisbon", "Berlin"], work: "software", preset: "founder", household: us } },
    { tool: "suggest_cities", args: { cities: ["Lisbon", "Berlin"], work: "software", preset: "founder", household: us, suggestAnywhere: true } },
    { tool: "suggest_cities", args: { cities: EUROPE, work: "software", preset: "founder", household: [{ passports: ["IT"] }] } },
    { tool: "suggest_cities", args: { cities: ["Austin", "Boston"], work: "software" } },
  ]);
  // A US citizen comparing Lisbon and Berlin still sees Europe first: that is where they are looking.
  assert.ok(near.cities[0].near && near.cities.slice(0, 3).every((x: any) => x.near), near.cities.map((x: any) => x.name).join(", "));
  // Asked for anywhere, the places they can already live lead: US cities, which an EU-only rule would never offer.
  assert.equal(anywhere.cities[0].country, "US", anywhere.cities.map((x: any) => x.name).join(", "));
  assert.ok(anywhere.cities[0].open);
  // An Italian passport reaches Switzerland through the Swiss-EU agreement.
  assert.ok(it.cities.every((x: any) => x.open), it.cities.map((x: any) => `${x.name} ${x.open}`).join(", "));
  assert.ok(northAmerica.cities.slice(0, 3).every((x: any) => x.country === "US"), northAmerica.cities.map((x: any) => x.name).join(", "));
});

test("the answer tells the model to name the suggestions in one line and not to redraw the chart", async () => {
  const h = await remoteHarness();
  try {
    const r: any = await h.client.callTool({ name: "compare_cities", arguments: { cities: EUROPE, work: "software" } });
    const text = String(r.content.find((c: any) => c.type === "text")?.text ?? "");
    assert.match(text, /do not redraw it as a table/);
    assert.match(text, /name the cities that also fit in one line/);
    const init = h.client.getInstructions() ?? "";
    assert.match(init, /the chart is the table: never write a table/);
    assert.match(init, /one line naming the suggested cities/);
    assert.match(init, /not immigration, tax, legal or financial advice/);
  } finally {
    await h.close();
  }
});
