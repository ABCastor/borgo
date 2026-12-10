// "Top 20 of 57 known cities" led an assistant to tell a person Borgo is "not the world". Any real place can be fetched
// on demand, so rank_cities' description, its result and the view say so, and nothing calls the list "known cities".
import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { loadDataset } from "../src/agent/dataset.ts";
import { rankCities, rankingMarkdown } from "../src/agent/rank.ts";
import { createServer } from "../src/mcp/server.ts";
import { coverageText } from "../src/mcp/view-draw.ts";
import { remoteHarness } from "./mcp-harness.ts";

const CLOSED = /known cit|not a worldwide|not the world|(?<!compare_)cities only/i;
const OPEN = /any other (real place|city)[^.]*fetched on demand/i;

test("rank_cities: description, result and view say any other city can be fetched on demand, never 'known cities'", async () => {
  const data = loadDataset(undefined, { cache: false });
  const remote = await remoteHarness();
  const [a, b] = InMemoryTransport.createLinkedPair();
  const server = createServer(data);
  await server.connect(b);
  const local = new Client({ name: "wording", version: "1" });
  await local.connect(a);
  try {
    for (const [where, client] of [["local", local], ["remote", remote.client]] as const) {
      const tool = (await client.listTools()).tools.find((t) => t.name === "rank_cities")!;
      for (const s of [tool.title ?? "", tool.annotations?.title ?? "", tool.description ?? ""]) assert.doesNotMatch(s, CLOSED, `${where}: ${s}`);
      assert.match(tool.description ?? "", OPEN, `${where} description`);
      const instructions = client.getInstructions() ?? "";
      assert.doesNotMatch(instructions, CLOSED, `${where} instructions`);
      const result = await client.callTool({ name: "rank_cities", arguments: { criterion: "nice_days", limit: 20 } });
      const text = (result.content as { text: string }[]).map((c) => c.text).join("\n");
      assert.doesNotMatch(text, CLOSED, `${where} result text`);
      assert.match(text, OPEN, `${where} result text`);
      const notes = (result.structuredContent as { notes: string[] }).notes.join(" ");
      assert.match(notes, OPEN);
      assert.doesNotMatch(notes, CLOSED);
    }
  } finally { await remote.close(); await local.close(); await server.close(); }
  const r = rankCities(data, { criterion: "nice_days", limit: 20 });
  assert.match(rankingMarkdown(r), new RegExp(`Showing 20 of the ${r.coverage.known} cities ranked so far`));
  assert.doesNotMatch(coverageText(r.coverage), CLOSED);
  assert.match(coverageText(r.coverage), OPEN);
});
