import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { addBeacon, BEACON, withBeacon } from "../scripts/beacon.ts";

test("the beacon is a deferred script from Cloudflare's own host, with the site's public token", () => {
  assert.match(BEACON, /^<script defer src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js" data-cf-beacon='\{"token": "[0-9a-f]{32}"\}'><\/script>$/);
});

test("withBeacon puts it once, last in the head, and leaves a page without a head alone", () => {
  const page = "<!doctype html><html><head><title>x</title></head><body></body></html>";
  const once = withBeacon(page);
  assert.equal(once, `<!doctype html><html><head><title>x</title>${BEACON}\n</head><body></body></html>`);
  assert.equal(withBeacon(once), once);
  assert.equal(withBeacon("<p>fragment</p>"), "<p>fragment</p>");
});

test("addBeacon reaches every .html file in the tree and nothing else", async () => {
  const dir = mkdtempSync(join(tmpdir(), "borgo-beacon-"));
  try {
    mkdirSync(join(dir, "a/b"), { recursive: true });
    const head = "<html><head></head><body></body></html>";
    for (const f of ["index.html", "404.html", "a/index.html", "a/b/index.html"]) writeFileSync(join(dir, f), head);
    writeFileSync(join(dir, "a/index.md"), "# plain");
    writeFileSync(join(dir, "data.txt"), "</head>");
    assert.equal(await addBeacon(dir), 4);
    for (const f of ["index.html", "404.html", "a/index.html", "a/b/index.html"]) assert.ok(readFileSync(join(dir, f), "utf8").includes(BEACON), f);
    assert.equal(readFileSync(join(dir, "a/index.md"), "utf8"), "# plain");
    assert.equal(readFileSync(join(dir, "data.txt"), "utf8"), "</head>");
    assert.equal(await addBeacon(dir), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
