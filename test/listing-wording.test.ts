// What Claude's directory review reads (plugin.json, README.md, the server's tool descriptions) says what Borgo is not,
// which tools write, and keeps no privacy claim the tools contradict. Findings of the automatic review, 13 Dec 2026.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { remoteHarness } from "./mcp-harness.ts";

const NOT_ADVICE = "It is not immigration, tax, legal or financial advice";
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const plugin = JSON.parse(readFileSync(new URL("../plugin/plugin.json", import.meta.url), "utf8"));
const listing: string = plugin.extensions["com.openai"].interface.longDescription;

test("README: not advice, the two writing tools, the hosted server only, no unqualified 'keeps nothing'", () => {
  assert.ok(readme.includes(NOT_ADVICE));
  assert.match(readme, /`submit_figures` sends figures the person gives/);
  assert.match(readme, /`remove_figures` deletes a submission/);
  assert.ok(!readme.includes("@abcastor/borgo mcp"), "the local npx server is in docs/agents.md, not the README");
  assert.ok(!/keeps nothing about you\./i.test(readme) && !/keeps none of what you send/.test(readme));
});

test("plugin.json: the same not-advice, writing-tools and privacy wording as the README", () => {
  assert.ok(listing.includes(NOT_ADVICE));
  assert.match(listing, /submit_figures sends figures you give/);
  assert.match(listing, /remove_figures deletes a submission/);
  assert.match(listing, /keeps nothing about you, except figures you choose to send with submit_figures/);
});

test("tools: the writing tools say they write or delete; compare_cities and net_pay say they are not advice", async () => {
  const h = await remoteHarness();
  try {
    const { tools } = await h.client.listTools();
    const d = (n: string) => tools.find((t) => t.name === n)!.description!;
    assert.match(d("submit_figures"), /^This tool writes/);
    assert.match(d("remove_figures"), /^This tool deletes data/);
    for (const n of ["compare_cities", "net_pay"]) assert.ok(d(n).includes(NOT_ADVICE), n);
  } finally {
    await h.close();
  }
});
