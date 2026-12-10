// Every weather word Borgo shows, defined from the numbers the engine counts with (src/core/weather-days.ts RULES and
// DEW_BANDS), so a definition cannot say one thing while the count does another. The site's dotted terms, the metric
// descriptions, the MCP view and the docs all read these. The period is the one the figures cover (2021-2025 in the
// snapshot), passed in, since it moves with the data, not with the code.
import { DEW_BANDS, dewMetric, RULES } from "./weather-days.ts";

const R = RULES;
/** A local clock hour said as people say it: 8 am, noon, 8 pm. */
export const clock = (h: number) => (h === 0 || h === 24 ? "midnight" : h === 12 ? "noon" : h < 12 ? `${h} am` : `${h - 12} pm`);
const DAYTIME = `from ${clock(R.daytime.from)} to ${clock(R.daytime.to)} local time`;
const WHOLE_DAY = "over the whole local day, midnight to midnight";

/** The years the ERA5 figures cover, as the data says ("2021-2025"). */
export function era5Period(data: { observations: Record<string, { source: string; period: string }[]> }): string {
  for (const list of Object.values(data.observations)) {
    const o = list.find((x) => x.source === "open-meteo-era5");
    if (o) return o.period;
  }
  return "the last five full years";
}

/** The weather term a ranking measure (a metric or a criterion id) is defined by, if any. */
export function measureTerm(id: string): string | undefined {
  if (id in DAY_TERMS || id in HUMIDITY_TERMS) return id;
  return ({ wet_days: "wet", wet_days_monthly: "wet", sunshine_hours: "sunshine", sunshine_monthly: "sunshine", cloud_cover: "cloud", feels_high: "feels", feels_low: "feels", temp_high: "usual", temp_low: "usual" } as Record<string, string>)[id] ?? CRITERION_TERM[id];
}

/** Where every ERA5 figure comes from, said once: the hours are reanalysis, not a station. */
export const era5Source = (period: string) =>
  `Counted from the hourly ERA5 reanalysis (ECMWF, via Open-Meteo), ${period}, at the city's grid point, about 25 km wide.`;

export interface WeatherTerm {
  /** What the interface calls it. */
  label: string;
  /** The test or the meaning, with every number the engine uses. */
  what: string;
  /** Read from ERA5 hours (true), or from somewhere else that `what` names. */
  era5: boolean;
}

/** The weather-day counts (DAY_SCORES), by metric id. */
export const DAY_TERMS: Record<string, WeatherTerm> = {
  beach_days: { label: "Beach days", era5: true, what: `A day with under ${R.dryMm} mm of rain ${DAYTIME}, at most ${R.beach.cloud}% of the sky clouded on average over those hours, and a feels-like temperature averaging ${R.beach.min} to ${R.beach.max} °C over those hours: weather for a beach or an outdoor pool.` },
  active_days: { label: "Run or ride days", era5: true, what: `A day with at least ${R.active.hours} clock hours in a row between ${clock(R.active.from)} and ${clock(R.active.to)} that each feel ${R.active.min} to ${R.active.max} °C (feels-like), with wind under ${R.active.windKmh} km/h and under ${R.active.rainMm} mm of rain: a window for a run or a bike ride.` },
  muggy_days: { label: "Muggy days", era5: true, what: `A day whose dew point, averaged ${WHOLE_DAY}, is ${R.muggyDew} °C or more: the air holds so much water that it feels sticky and sweat dries slowly.` },
  grey_days: { label: "Grey days", era5: true, what: `A day when cloud covers at least ${R.greyCloud}% of the sky on average ${DAYTIME}.` },
  hot_nights: { label: "Hot nights", era5: true, what: `A day whose lowest air temperature, ${WHOLE_DAY}, stays above ${R.hotNight} °C, which makes sleeping without air conditioning hard (a "tropical night").` },
  hot_days: { label: "Heat-stress days", era5: true, what: `A day when the feels-like temperature reaches ${R.hotDay} °C or more at some hour ${DAYTIME}, where heat starts to strain the body.` },
  snow_days: { label: "Snow days", era5: true, what: `A day with at least ${R.snowCm} cm of fresh snow ${WHOLE_DAY}.` },
  windy_days: { label: "Windy days", era5: true, what: `A day when the wind 10 m above the ground averages ${R.windyKmh} km/h or more ${DAYTIME}: a fresh breeze in which small trees sway.` },
};

/** The humidity bands (DEW_BANDS), by metric id, each with its dew-point range. */
export const HUMIDITY_TERMS: Record<string, WeatherTerm> = Object.fromEntries(
  DEW_BANDS.map((b, i) => {
    const lo = i ? DEW_BANDS[i - 1]!.below : null;
    const range = lo === null ? `under ${b.below} °C` : b.below === Infinity ? `${lo} °C or more` : `${lo} °C to under ${b.below} °C`;
    const feel = ["the air feels dry", "the air feels comfortable", "the air starts to feel humid", "the air feels sticky", "the air feels oppressive and sweat barely dries"][i];
    return [dewMetric(b.id), { label: `${b.label} days`, era5: true, what: `A day whose dew point, averaged ${WHOLE_DAY}, is ${range}: ${feel}.` }];
  }),
);

/** The other weather words, by the key the site's dotted terms use. */
export const OTHER_TERMS: Record<string, WeatherTerm> = {
  comfortable: { label: "Nice days", era5: true, what: `A nice day passes every test you keep on: dry (under ${R.dryMm} mm of rain ${DAYTIME}), mostly clear (at most ${R.niceCloud}% of the sky clouded on average over those hours), and a daytime temperature (averaged over those hours, feels-like unless you choose air) inside your range, which starts at ${R.comfort.min} to ${R.comfort.max} °C. You can add not muggy (the day's average dew point under ${R.muggyDew} °C), calm (daytime wind averaging under ${R.calmKmh} km/h) and a minimum of daylight. Each month's count is the share of its days that pass, times its length.` },
  dry: { label: "Dry", era5: true, what: `Dry: under ${R.dryMm} mm of rain or snow (as water) falls ${DAYTIME}.` },
  clear: { label: "Sunny", era5: true, what: `Sunny (mostly clear): at most ${R.niceCloud}% of the sky clouded on average ${DAYTIME}.` },
  notMuggy: { label: "Not muggy", era5: true, what: `Not muggy: the day's dew point, averaged ${WHOLE_DAY}, is under ${R.muggyDew} °C.` },
  calm: { label: "Calm", era5: true, what: `Calm: the wind 10 m above the ground averages under ${R.calmKmh} km/h ${DAYTIME}.` },
  wet: { label: "Wet days", era5: true, what: `A wet day has at least ${R.wetMm} mm of rain or snow (as water) ${WHOLE_DAY}. Dry days are the rest.` },
  cloud: { label: "Cloud cover", era5: true, what: "Cloud cover: the share of the sky hidden by cloud, averaged over every hour of the month, day and night." },
  air: { label: "Air", era5: true, what: "Air temperature: what a thermometer reads in the shade, 2 m above the ground." },
  feels: { label: "Feels like", era5: true, what: "Feels like: the air temperature corrected for humidity, wind and sun, as a person would feel it (the apparent temperature Open-Meteo computes from ERA5's hours)." },
  dew: { label: "Dew point", era5: true, what: "Dew point: the temperature at which the air's water would start to condense. The higher it is, the more water the air holds and the stickier it feels, whatever the temperature." },
  warmest: { label: "Warmest", era5: true, what: "Warmest: the month with the highest average daily high, air temperature in the shade, and that average." },
  coldest: { label: "Coldest", era5: true, what: "Coldest: the month with the lowest average daily low, air temperature in the shade, and that average." },
  usual: { label: "Usual day", era5: true, what: "Usual day: each bar runs from the month's average daily low to its average daily high (the average of each day's lowest and highest hour)." },
  record: { label: "Lowest and highest", era5: true, what: "Lowest and highest: the coldest and hottest air temperature reached in that month over the years shown; older records can be more extreme." },
  typical: { label: "One day in ten beyond", era5: true, what: "One day in ten beyond: one night in ten is colder than the bottom of the pale bar, one afternoon in ten hotter than its top (the 10th percentile of daily lows and the 90th of daily highs, air temperature)." },
  hourly: { label: "Every hour of the year", era5: true, what: "Every hour of the year: the average air temperature at each hour of the local day (down) through the year (across), in bands set from your nice-day range." },
  era5: { label: "ERA5", era5: true, what: "ERA5: a reconstruction of past weather, every hour, made by the European Centre for Medium-Range Weather Forecasts from millions of observations." },
  sunshine: { label: "Sunshine", era5: false, what: "Sunshine: hours when the sun is strong enough to cast a sharp shadow (direct sunlight above 120 W/m², the World Meteorological Organization's definition), measured by a sunshine recorder at a weather station near the city, as its note says. Not from ERA5, which overstates sunshine." },
  winterDaylight: { label: "Winter daylight", era5: false, what: "Winter daylight: the length of the shortest day of the year, sunrise to sunset, worked out from the city's latitude." },
  daylight: { label: "Daylight", era5: false, what: "Daylight: time from sunrise to sunset, worked out from the city's latitude. Cloudy or clear, it counts." },
};

/** Every weather term by key: the dotted-term keys, the day metrics and the humidity bands. */
export const WEATHER_TERMS: Record<string, WeatherTerm> = { ...OTHER_TERMS, ...DAY_TERMS, ...HUMIDITY_TERMS };

/** A term's whole definition: what it means, then where its figures come from. */
export function weatherDefinition(key: string, period: string): string | undefined {
  const t = WEATHER_TERMS[key];
  if (!t) return undefined;
  if (key === "era5") return `${t.what} Here: every hour of ${period}, at the city's grid point, about 25 km wide.`;
  return t.era5 ? `${t.what} ${era5Source(period)}` : t.what;
}

/** The criteria (src/core/criteria.ts) whose definition is a weather term: the key the line's name opens. */
export const CRITERION_TERM: Record<string, string> = {
  nice_days: "comfortable",
  winter_light: "winterDaylight",
  sunshine: "sunshine",
  dry_days: "wet",
  beach: "beach_days",
  run_ride: "active_days",
  muggy: "muggy_days",
  grey: "grey_days",
  hot_nights: "hot_nights",
  heat: "hot_days",
  snow: "snow_days",
  wind: "windy_days",
};
