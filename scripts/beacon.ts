// Cloudflare Web Analytics, placed by hand: the site is in "manual snippet" mode on Cloudflare, so the beacon loads only
// on the pages this file marks. It is added to every built HTML page in one pass after the build (scripts/build.ts), so
// no page template has to know about it. The token is a public site id, not a secret.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const BEACON = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "ec5faa3801824e3aa2fa0eb77aa12f81"}'></script>`;

/** The page with the beacon just before </head>; a page that already has it, or has no head, comes back as it was. */
export function withBeacon(html: string): string {
  if (html.includes("static.cloudflareinsights.com/beacon.min.js") || !html.includes("</head>")) return html;
  return html.replace("</head>", `${BEACON}\n</head>`);
}

async function* htmlFiles(dir: string): AsyncGenerator<string> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* htmlFiles(p);
    else if (e.name.endsWith(".html")) yield p;
  }
}

/** Puts the beacon into every .html file under dir; returns how many pages it touched. */
export async function addBeacon(dir: string): Promise<number> {
  let n = 0;
  for await (const file of htmlFiles(dir)) {
    const html = await readFile(file, "utf8");
    const next = withBeacon(html);
    if (next !== html) { await writeFile(file, next); n++; }
  }
  return n;
}
