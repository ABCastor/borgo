// The Worker in front of the static files: one address per page for search engines (Search Console's "Page with
// redirect"): http to https for good, the host's temporary clean-address redirects made permanent, files untouched.
import assert from "node:assert/strict";
import { test } from "node:test";
import { handle, type Env } from "../src/site/worker.ts";

/** A stand-in for the static host: /cities and /index.html redirect like Cloudflare's auto-trailing-slash does. */
const env: Env = {
  ASSETS: {
    async fetch(request) {
      const { pathname, origin } = new URL(request.url);
      if (pathname === "/cities") return new Response(null, { status: 307, headers: { location: `${origin}/cities/` } });
      if (pathname === "/index.html") return new Response(null, { status: 307, headers: { location: "/" } });
      if (pathname === "/nope/") return new Response("not found", { status: 404 });
      if (pathname.startsWith("/compare/") && pathname !== "/compare/" && !pathname.startsWith("/compare/dublin-ie-vs-london-gb")) return new Response("not found", { status: 404 });
      if (pathname.startsWith("/api/")) return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
      return new Response("<!doctype html>", { status: 200, headers: { "content-type": "text/html" } });
    },
  },
};

test("plain http moves to the same address on https, permanently", async () => {
  const res = await handle(new Request("http://borgo.abcastor.com/city/turin-it/?x=1"), env);
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("location"), "https://borgo.abcastor.com/city/turin-it/?x=1");
});

test("the host's clean-address redirects become permanent, to the same target", async () => {
  const a = await handle(new Request("https://borgo.abcastor.com/cities"), env);
  assert.equal(a.status, 301);
  assert.equal(a.headers.get("location"), "https://borgo.abcastor.com/cities/");
  const b = await handle(new Request("https://borgo.abcastor.com/index.html", { method: "HEAD" }), env);
  assert.equal(b.status, 301);
  assert.equal(b.headers.get("location"), "/");
  const post = await handle(new Request("https://borgo.abcastor.com/cities", { method: "POST" }), env);
  assert.equal(post.status, 308, "a redirect of a write keeps its method");
});

test("pages, 404s and open data pass through; the API keeps its open CORS header", async () => {
  const page = await handle(new Request("https://borgo.abcastor.com/"), env);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), "<!doctype html>");
  assert.equal((await handle(new Request("https://borgo.abcastor.com/nope/"), env)).status, 404);
  const api = await handle(new Request("https://borgo.abcastor.com/api/city/turin-it.json"), env);
  assert.equal(api.headers.get("access-control-allow-origin"), "*");
  assert.equal(page.headers.get("access-control-allow-origin"), null);
});

// The film seeks: Cloudflare's static host answers a Range request with the whole file (200), so a browser cannot jump
// back in the video. The Worker serves /media/ with byte ranges itself, sized from the build's media/index.json.
const FILM = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
const media: Env = {
  ASSETS: {
    async fetch(request) {
      const { pathname } = new URL(request.url);
      assert.equal(request.headers.get("range"), null, "the host is always asked for the whole file");
      if (pathname === "/media/index.json") return new Response(JSON.stringify({ "film.mp4": FILM.length }), { headers: { "content-type": "application/json" } });
      if (pathname === "/media/film.mp4") return new Response(FILM, { headers: { "content-type": "video/mp4", etag: '"v1"' } });
      return new Response("not found", { status: 404 });
    },
  },
};
const get = (range?: string, init: RequestInit = {}) => handle(new Request("https://borgo.abcastor.com/media/film.mp4", { ...init, headers: { ...(range ? { range } : {}), ...(init.headers as Record<string, string> | undefined) } }), media);

test("media: a byte range answers 206 with exactly those bytes, its Content-Range and length", async () => {
  for (const [range, from, to] of [["bytes=0-99", 0, 99], ["bytes=900-", 900, 999], ["bytes=-10", 990, 999], ["bytes=500-5000", 500, 999], ["bytes=0-1", 0, 1]] as const) {
    const res = await get(range);
    assert.equal(res.status, 206, range);
    assert.equal(res.headers.get("content-range"), `bytes ${from}-${to}/1000`, range);
    assert.equal(res.headers.get("content-length"), String(to - from + 1), range);
    assert.equal(res.headers.get("accept-ranges"), "bytes");
    assert.equal(res.headers.get("content-type"), "video/mp4");
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), FILM.slice(from, to + 1), range);
  }
});

test("media: the whole file says it takes ranges; an unsatisfiable range is 416; a stale If-Range gets the whole file", async () => {
  const whole = await get();
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("accept-ranges"), "bytes");
  assert.equal(whole.headers.get("content-length"), "1000");
  assert.equal((await whole.arrayBuffer()).byteLength, 1000);
  for (const range of ["bytes=1000-", "bytes=5000-6000", "bytes=-0"]) {
    const res = await get(range);
    assert.equal(res.status, 416, range);
    assert.equal(res.headers.get("content-range"), "bytes */1000", range);
  }
  // A range the server does not take (several at once, or not bytes) is ignored: the whole file, as the standard allows.
  for (const range of ["bytes=0-1,5-6", "items=0-1", "bytes=9-3"]) assert.equal((await get(range)).status, 200, range);
  assert.equal((await get("bytes=0-99", { headers: { "if-range": '"v0"' } })).status, 200, "the file changed: start over");
  assert.equal((await get("bytes=0-99", { headers: { "if-range": '"v1"' } })).status, 206);
  const head = await get("bytes=0-99", { method: "HEAD" });
  assert.equal(head.status, 206);
  assert.equal(head.headers.get("content-length"), "100");
  assert.equal(await head.text(), "");
  assert.equal((await handle(new Request("https://borgo.abcastor.com/media/none.mp4", { headers: { range: "bytes=0-1" } }), media)).status, 404);
});

test("a comparison without its own page (a pruned pair) moves for good to the app with both cities in it", async () => {
  const gone = await handle(new Request("https://borgo.abcastor.com/compare/athens-gr-vs-malaga-es/"), env);
  assert.equal(gone.status, 301);
  assert.equal(gone.headers.get("location"), "https://borgo.abcastor.com/?cities=athens-gr,malaga-es");
  const twin = await handle(new Request("https://borgo.abcastor.com/compare/athens-gr-vs-malaga-es/index.md"), env);
  assert.equal(twin.status, 301, "its markdown twin too");
  // A pair with a page, the hub, and anything that is not a pair are left alone.
  assert.equal((await handle(new Request("https://borgo.abcastor.com/compare/dublin-ie-vs-london-gb/"), env)).status, 200);
  assert.equal((await handle(new Request("https://borgo.abcastor.com/compare/"), env)).status, 200);
  assert.equal((await handle(new Request("https://borgo.abcastor.com/compare/nothing-here/"), env)).status, 404);
});
