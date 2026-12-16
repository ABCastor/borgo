// What the chat answer carries: every figure of every weighted line in the text, so a model that builds its own table
// leaves no holes; the source of each figure; and which inputs the assistant assumed rather than heard.
import assert from "node:assert/strict";
import { test } from "node:test";
import { remoteHarness } from "./mcp-harness.ts";

const ASKED = { cities: ["Lisbon", "Torino", "Berlin"], work: "software" };

async function compareCall(args: Record<string, unknown>) {
  const h = await remoteHarness();
  try {
    const r: any = await h.client.callTool({ name: "compare_cities", arguments: args });
    return { text: String(r.content.find((c: any) => c.type === "text")?.text ?? ""), s: r.structuredContent, meta: r._meta };
  } finally {
    await h.close();
  }
}

test("compare_cities: the text names every city's figure on every weighted line, however many lines there are", async () => {
  const { text, s } = await compareCall(ASKED);
  assert.ok(s.lines.length > 8, "the case that lost its table: more than 8 weighted lines");
  const table = text.split("### Figures by line")[1]?.split("\n### ")[0] ?? "";
  assert.ok(table, "a Figures by line table");
  for (const l of s.lines) {
    const row = table.split("\n").find((r: string) => r.startsWith("| " + l.label.replace(/\s*\(.*$/, "")));
    assert.ok(row, `a row for ${l.label}`);
    for (const c of s.cities) {
      const x = c.lines.find((y: any) => y.id === l.id);
      assert.ok(row!.includes(x.noFigure ? "no figure" : x.text), `${c.name}, ${l.label}: ${x.text}`);
    }
  }
  // Figures a table built from the highlights alone would miss.
  for (const want of ["€78,189 a year", "7.6 µg/m³", "84.0 years", "0.6 homicides per 100k", "76 of 100", "48 of 100"]) assert.ok(table.includes(want), want);
});

test("compare_cities: each line names its source, shared on the line or per city where they differ", async () => {
  const { s } = await compareCall(ASKED);
  const ids = new Set(s.sources.map((x: any) => x.id));
  for (const l of s.lines) {
    for (const c of s.cities) {
      const x = c.lines.find((y: any) => y.id === l.id);
      const src = x.source ?? l.source;
      if (l.id === "winter_light") assert.equal(src, undefined, "worked out from the latitude: no source");
      else assert.ok(ids.has(src), `${c.name}, ${l.id}: source ${src} is listed`);
    }
  }
  const pay = s.lines.find((l: any) => l.id === "field_pay");
  assert.equal(pay.source, "eurostat-ses");
});

test("compare_cities: inputs the assistant assumed are said in the answer and carried for the chart", async () => {
  const { text, s, meta } = await compareCall({ ...ASKED, salary: { amount: 70000, currency: "EUR" }, assumed: ["work", "salary"] });
  assert.ok(s.assumptions.some((a: string) => /kind of work.*software and IT.*assumed/i.test(a)), s.assumptions.join(" | "));
  assert.ok(s.assumptions.some((a: string) => /salary.*assumed/i.test(a)));
  assert.match(text, /assumed by the assistant/);
  assert.deepEqual(meta.borgo.query.assumed, ["work", "salary"]);
  // An input that was not passed cannot be assumed.
  const none = await compareCall({ ...ASKED, assumed: ["passports"] });
  assert.ok(!none.s.assumptions.some((a: string) => /passports.*assumed/i.test(a)));
});

test("compare_cities: what is missing is an invitation saying what adding it shows, never a doubt about the data", async () => {
  const { text, s } = await compareCall(ASKED);
  for (const doubt of [/Provisional/, /rests on observed figures/, /is left out of the score/, /no open data yet/]) assert.doesNotMatch(text, doubt);
  assert.match(s.verdict, /^Lisbon leads, [\d.]+\/100 on your weights\./);
  assert.match(s.verdict, /Add your salary, your monthly spending and your passports to see what you would keep each month in each city and where you can already live and work\./);
  assert.match(s.verdict, /could still move ahead/, "a lead that is not settled still says who could overtake it");
  assert.equal(s.provisional, true, "the fact stays in the structure");
  assert.ok(s.ranking.every((x: any) => typeof x.coverage === "number"), "and coverage too");
  assert.ok(s.nextInputs.some((x: string) => /^Your gross yearly salary .*: see what you would take home and keep/.test(x)));
});

test("compare_cities: three more published cities that fit the same weights, in the text and the structure", async () => {
  const { text, s } = await compareCall(ASKED);
  assert.equal(s.suggestions.length, 3);
  const compared = new Set(s.cities.map((c: any) => c.id));
  for (const x of s.suggestions) {
    assert.ok(!compared.has(x.id), `${x.name} is not one of the compared cities`);
    assert.ok(x.reasons.length > 0 && text.includes(`- ${x.name} (${x.id}):`), `${x.name} is in the text with why`);
  }
  assert.match(text, /### Also fits what you value/);
});

test("compare_cities: winter daylight cites how it is worked out, from the latitude", async () => {
  const { text, s } = await compareCall(ASKED);
  assert.match(s.lines.find((l: any) => l.id === "winter_light").cite, /latitude/);
  assert.match(text, /\| Winter daylight \(worked out from the city's latitude/);
});
