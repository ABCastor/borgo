// Euro foreign exchange reference rates from the European Central Bank (free reuse with attribution).
import { getText, writeJson } from "../lib.ts";

const xml = await getText("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml");
const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
const rates: Record<string, number> = {};
for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) rates[m[1]!] = Number(m[2]);
if (!date || Object.keys(rates).length < 20) throw new Error("ECB feed did not parse");
// The ECB does not publish AED; the dirham is pegged at 3.6725 per US dollar by the UAE Central Bank.
// The same for the other dollar pegs a seed city is in: the Qatari riyal at 3.64 (Qatar Central Bank), the Saudi riyal at
// 3.75 (Saudi Central Bank) and the Panamanian balboa at par with the dollar (Panama's legal tender is the dollar).
const PEGS: Record<string, number> = { AED: 3.6725, QAR: 3.64, SAR: 3.75, PAB: 1 };
if (rates.USD) for (const [cur, peg] of Object.entries(PEGS)) rates[cur] = Math.round(rates.USD * peg * 1e4) / 1e4;
await writeJson("data/fx.json", { base: "EUR", date, source: "ecb-fx", rates });
console.log(`ECB rates for ${date}: ${Object.keys(rates).length} currencies`);
