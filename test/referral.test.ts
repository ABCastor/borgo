import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { handle } from "../src/site/worker.ts";

test("tagged links keep the destination and strip the referral without an external redirect", async () => {
  const request = (path: string) => handle(new Request("https://borgo.abcastor.com/go/hn-test/" + path), { ASSETS: { fetch: async () => new Response(null, {status: 404}) } });
  const result = await request("city/rome-it/?ref=hn-test&cities=a,b");
  assert.equal(result.status, 302);
  assert.equal(result.headers.get("location"), "https://borgo.abcastor.com/city/rome-it/?cities=a%2Cb");
  for (const path of ["/example.org", "go/loop/"]) assert.equal((await request(path)).status, 404);
});

test("agent guides point only to hosted MCP", () => {
  for (const file of ["AGENTS.md", "docs/agents.md", "scripts/prerender.ts"]) {
    const source = readFileSync(new URL("../" + file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /npx .*borgo mcp|local MCP server|listed in the Claude directory/i);
    assert.ok(source.includes(file.endsWith(".ts") ? 'abs("/mcp")' : "https://borgo.abcastor.com/mcp"));
  }
});
