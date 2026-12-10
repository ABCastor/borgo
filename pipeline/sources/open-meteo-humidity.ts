// The seed cities' days in each humidity band by month (humidity_*_days, src/core/weather-days.ts DEW_BANDS), from the
// hourly dew point of the same Open-Meteo ERA5 archive as pipeline/sources/open-meteo.ts, read at the same address
// (the time zone its other climate figures were read at), so a day is the same day in every figure. Open-Meteo weighs
// a five-year request as about 130 calls, so cities go one at a time with a pause under its 5,000 an hour; the run is
// resumable (a city already holding them is skipped). Pass city ids to redo only those.
import { readJson, writeJson, type ObservationFile } from "../lib.ts";
import type { City } from "../../src/core/types.ts";
import { lastFullYears, round } from "../../src/fetch/context.ts";
import { openMeteo } from "../../src/fetch/open-meteo.ts";
import { dewBandsPerMonth, dewDays } from "../../src/core/weather-days.ts";

const FILE = "data/observations/open-meteo-humidity.json";
const CLIMATE = "data/observations/open-meteo.json";
const PAUSE_MS = Number(process.env.OPEN_METEO_PAUSE_MS ?? 100_000);

const only = process.argv.slice(2);
const cities = await readJson<City[]>("data/cities.json");
const climate = await readJson<ObservationFile>(CLIMATE);
const prev = await readJson<ObservationFile>(FILE).catch(() => null);
const out: ObservationFile = { source: "open-meteo-era5", retrieved: new Date().toISOString().slice(0, 10), observations: prev?.observations ?? {} };
const y = lastFullYears(new Date());
const fetcher = `open-meteo-era5@${openMeteo.version}`;

for (const c of cities) {
  if (only.length ? !only.includes(c.id) : out.observations[c.id]?.length) continue;
  // The time zone the city's other climate figures were read at, from the address they cite.
  const cited = climate.observations[c.id]?.find((o) => o.metric === "temp_high")?.url;
  const tz = cited ? new URL(cited).searchParams.get("timezone") ?? "auto" : "auto";
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${c.lat}&longitude=${c.lon}&start_date=${y.start}&end_date=${y.end}&timezone=${encodeURIComponent(tz)}&hourly=dew_point_2m`;
  let days: ReturnType<typeof dewDays>;
  try {
    const res = await fetch(url);
    const body = (await res.json()) as { hourly?: { time: string[]; dew_point_2m: (number | null)[] }; reason?: string };
    if (!res.ok || !body.hourly?.time?.length) throw new Error(body.reason ?? `HTTP ${res.status}`);
    days = dewDays(body.hourly.time, body.hourly.dew_point_2m);
  } catch (e) {
    console.error(`${c.id}: ${(e as Error).message}; kept the previous figures`);
    if (/limit/i.test((e as Error).message)) break;
    continue;
  }
  const base = { period: y.period, level: "city" as const, source: "open-meteo-era5", retrieved: out.retrieved, url, fetcher };
  const note = `Days a month on average, ${y.period}, by the day's average dew point; the bands are in docs/weather-scores.md. ERA5 reanalysis at the city's coordinates (a grid about 25 km wide)`;
  out.observations[c.id] = Object.entries(dewBandsPerMonth(days)).map(([metric, v]) => ({ metric, value: v.map((x) => round(x)), ...base, note }));
  await writeJson(FILE, out);
  console.log(c.id, days.length, "days");
  await new Promise((r) => setTimeout(r, PAUSE_MS));
}
