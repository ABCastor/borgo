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

// Finding of 17 Dec 2026 (automatic review, twice): the Claude package is read as a small plugin. Its .mcp.json never reached the repo
// (ignored, and the publish audit blocks that file name), so the package named a server it did not declare; the manifest now carries it. Nothing it links may tell anyone to add another.
const pkgDir = new URL("../claude-plugin/", import.meta.url);
const pkgText = (f: string) => readFileSync(new URL(f, pkgDir), "utf8");
const NO_OTHER_SERVER = /npx|mcp add|local (mcp )?server|"command"|stdio|claude mcp|custom connector/i;

test("claude-plugin: the manifest declares exactly the hosted https server (a tracked .mcp.json is blocked by the publish audit)", () => {
  const manifest = JSON.parse(pkgText(".claude-plugin/plugin.json"));
  assert.deepEqual(Object.keys(manifest.mcpServers), ["borgo"]);
  assert.deepEqual(manifest.mcpServers.borgo, { type: "http", url: "https://borgo.abcastor.com/mcp" });
});

test("claude-plugin: manifest links stay inside the package and nothing in it adds another server", () => {
  const manifest = JSON.parse(pkgText(".claude-plugin/plugin.json"));
  assert.equal(manifest.name, "borgo");
  assert.equal(manifest.version, JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
  assert.equal(manifest.repository, "https://github.com/ABCastor/borgo/tree/main/claude-plugin");
  assert.doesNotMatch(JSON.stringify({ ...manifest, mcpServers: undefined }), NO_OTHER_SERVER);
  assert.doesNotMatch(pkgText("README.md"), NO_OTHER_SERVER);
  assert.ok(pkgText("README.md").includes("https://borgo.abcastor.com/mcp"));
});

test("claude-plugin: the pages it links (home page assistant card, privacy page) name no other server", async () => {
  const { aiSetup, AI_PROMPT } = await import("../src/ui/onboarding.ts");
  assert.doesNotMatch(aiSetup().value + AI_PROMPT, NO_OTHER_SERVER);
  assert.doesNotMatch(readFileSync(new URL("../src/site/render.ts", import.meta.url), "utf8"), /local MCP server/, "the privacy page the manifest links");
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
