// Draws Borgo's app icon (the mark with the Castor mark at its top right) as SVG and as PNGs with headless Chrome:
// public/root/icon.svg, icon-512.png, icon-192.png, icon-128.png, apple-touch-icon.png (180) and favicon.ico (16, 32
// and 48, for whatever asks the host's /favicon.ico), plus src/mcp/icon-inline.ts, the 128 px icon as the inline data
// URI Claude reads from serverInfo.icons (it fetches no icon URL). Run by hand when the mark changes:
// node scripts/app-icon.ts. The files are committed, so the build never needs Chrome.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../pipeline/lib.ts";
import { MARK } from "../src/ui/brand/index.ts";
import { appIconSvg } from "../src/ui/brand/marks.ts";

const svg = appIconSvg(MARK, readFileSync(join(ROOT, "src/ui/brand/castor-mark.svg"), "utf8"));
const out = join(ROOT, "public/root");
writeFileSync(join(out, "icon.svg"), svg);
const dir = mkdtempSync(join(tmpdir(), "icon-"));
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const shot = (size: number, file: string) => {
  const page = join(dir, `${size}.html`);
  writeFileSync(page, `<!doctype html><html><head><style>html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style></head><body>${svg}</body></html>`);
  return new Promise<void>((resolve, reject) => {
    const p = spawn(chrome, ["--headless=new", `--user-data-dir=${join(dir, "profile")}`, "--hide-scrollbars", `--window-size=${size},${size}`, "--force-device-scale-factor=1", `--screenshot=${file}`, `file://${page}`], { stdio: "ignore" });
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`chrome exited ${code}`))));
  });
};
for (const [size, name] of [[512, "icon-512.png"], [192, "icon-192.png"], [128, "icon-128.png"], [180, "apple-touch-icon.png"]] as const) {
  await shot(size, join(out, name));
  console.log("wrote", join(out, name));
}

// favicon.ico: an icon directory holding PNG images (read by every browser since Windows Vista and by favicon services).
const sizes = [16, 32, 48];
const pngs: Buffer[] = [];
for (const size of sizes) {
  await shot(size, join(dir, `ico-${size}.png`));
  pngs.push(readFileSync(join(dir, `ico-${size}.png`)));
}
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((size, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(size, e);
  head.writeUInt8(size, e + 1);
  head.writeUInt16LE(1, e + 4);
  head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(pngs[i]!.length, e + 8);
  head.writeUInt32LE(offset, e + 12);
  offset += pngs[i]!.length;
});
writeFileSync(join(out, "favicon.ico"), Buffer.concat([head, ...pngs]));
console.log("wrote", join(out, "favicon.ico"));

// Claude shows a server's own icon only from an inline data: URI in serverInfo.icons, PNG or JPEG, 64-128 px, under 10 KB.
const inline = readFileSync(join(out, "icon-128.png"));
if (inline.length > 10_000) throw new Error(`icon-128.png is ${inline.length} bytes; Claude takes an inline icon under 10 KB`);
writeFileSync(join(ROOT, "src/mcp/icon-inline.ts"), `// Written by scripts/app-icon.ts from public/root/icon-128.png: Borgo's app icon as the inline data URI Claude reads\n// from serverInfo.icons (it fetches no icon URL; PNG or JPEG, 64-128 px, under 10 KB). Do not edit by hand.\nexport const ICON_128 = "data:image/png;base64,${inline.toString("base64")}";\n`);
console.log("wrote", join(ROOT, "src/mcp/icon-inline.ts"));
