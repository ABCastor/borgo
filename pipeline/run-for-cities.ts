// Runs one snapshot source for chosen cities only, and adds what it finds to the committed observation files without
// touching any figure already there. The snapshot scripts read every city of data/cities.json and some overwrite their
// whole file, so re-running one to add a city would refetch (and could change) the published ones. This runs the script
// in a scratch copy whose data/cities.json holds only the chosen cities, then copies those cities' entries back, every
// few minutes while it runs and at the end (so a long climate run keeps what it has finished).
//   node pipeline/run-for-cities.ts --cities id,id,... | @file --script pipeline/sources/osm.ts [-- script args]
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.ts";

const argv = process.argv.slice(2);
const flag = (n: string) => argv[argv.indexOf(n) + 1];
const spec = flag("--cities");
const script = flag("--script");
if (!spec || !script) throw new Error("usage: node pipeline/run-for-cities.ts --cities id,id,...|@file --script pipeline/sources/x.ts [-- script args]");
const ids = new Set((spec.startsWith("@") ? readFileSync(spec.slice(1), "utf8").split(/[\s,]+/) : spec.split(",")).filter(Boolean));
const rest = argv.includes("--") ? argv.slice(argv.indexOf("--") + 1) : [];

const all = JSON.parse(readFileSync(join(ROOT, "data/cities.json"), "utf8")) as { id: string }[];
const chosen = all.filter((c) => ids.has(c.id));
if (chosen.length !== ids.size) throw new Error(`not in data/cities.json: ${[...ids].filter((i) => !all.some((c) => c.id === i)).join(", ")}`);

const work = mkdtempSync(join(tmpdir(), "borgo-run-"));
for (const d of ["data", "pipeline", "src", "registry"]) cpSync(join(ROOT, d), join(work, d), { recursive: true });
for (const f of ["package.json", "tsconfig.json"]) if (existsSync(join(ROOT, f))) cpSync(join(ROOT, f), join(work, f));
symlinkSync(join(ROOT, "node_modules"), join(work, "node_modules"));
writeFileSync(join(work, "data/cities.json"), JSON.stringify(chosen, null, 2) + "\n");

interface Obs { observations: Record<string, unknown[]>; [k: string]: unknown }
const folders = () => readdirSync(join(work, "data")).filter((d) => d.startsWith("observations"));

/** Copies the chosen cities' entries from every observation file of the scratch copy into the real ones. */
function merge(): number {
  let n = 0;
  for (const dir of folders()) {
    for (const name of readdirSync(join(work, "data", dir)).filter((f) => f.endsWith(".json"))) {
      const from = JSON.parse(readFileSync(join(work, "data", dir, name), "utf8")) as Obs;
      const target = join(ROOT, "data", dir, name);
      const real: Obs = existsSync(target) ? JSON.parse(readFileSync(target, "utf8")) : { ...from, observations: {} };
      let changed = !existsSync(target);
      for (const id of ids) {
        const list = from.observations[id];
        if (list && JSON.stringify(real.observations[id]) !== JSON.stringify(list)) { real.observations[id] = list; changed = true; n++; }
      }
      if (changed) { mkdirSync(join(ROOT, "data", dir), { recursive: true }); writeFileSync(target, JSON.stringify(real, null, 2) + "\n"); }
    }
  }
  return n;
}

const child = spawn(process.execPath, [script, ...rest], { cwd: work, stdio: "inherit", env: process.env });
const timer = setInterval(() => { try { merge(); } catch (e) { console.error("merge:", (e as Error).message); } }, 300_000);
const stop = () => child.kill("SIGTERM");
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code, signal) => {
  clearInterval(timer);
  const n = merge();
  rmSync(work, { recursive: true, force: true });
  console.log(`${script}: ${chosen.length} cities, ${n} city entries merged into data/ (exit ${code ?? signal})`);
  process.exit(code ?? 1);
});
