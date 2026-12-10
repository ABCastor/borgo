import type { Metric } from "./types.ts";
import { BIN_COUNT, BINS, DEW_BANDS, dewMetric, RULES } from "./weather-days.ts";
import { DAY_TERMS, HUMIDITY_TERMS } from "./weather-terms.ts";
import { WORK_METRICS } from "./work.ts";

const R = RULES;
const DAYTIME = `from ${R.daytime.from} am to ${R.daytime.to - 12} pm`;
const day = (id: string, label: string, direction: Metric["direction"], description: string): Metric => ({ id, label, unit: "days", category: "climate", direction, shape: "monthly", description, decimals: 1 });

/** Every measurable thing the dataset can hold. Adding a metric = adding an entry here and a source that fills it. */
export const METRICS: Record<string, Metric> = {
  rent_1bed: { id: "rent_1bed", label: "Rent, one bedroom", unit: "/month", currency: "local", category: "housing", direction: "lower", shape: "scalar", description: "What a one-bedroom home costs to rent each month, from official rent statistics that measure either asking rents or the rents of all tenancies, with or without utilities, as each figure's source says.", decimals: 0 },
  rent_3bed: { id: "rent_3bed", label: "Rent, three bedrooms", unit: "/month", currency: "local", category: "housing", direction: "lower", shape: "scalar", description: "What a three-bedroom home costs to rent each month, from official rent statistics that measure either asking rents or the rents of all tenancies, with or without utilities, as each figure's source says.", decimals: 0 },
  childcare_fees_1: { id: "childcare_fees_1", label: "Childcare fees, one child", unit: "/year", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "What full-time childcare for one child aged 2 or 3 costs in fees a year, before any public support, in the place the OECD tax-benefit model takes as typical for the country.", decimals: 0 },
  childcare_fees_2: { id: "childcare_fees_2", label: "Childcare fees, two children", unit: "/year", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "Fees a year for full-time childcare for two children aged 2 and 3, before any public support (OECD tax-benefit model).", decimals: 0 },
  childcare_net_couple_1: { id: "childcare_net_couple_1", label: "Childcare, net of support: couple, one child", unit: "/year", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "What full-time childcare for one child aged 2 or 3 costs a two-earner couple (on 100% and 67% of the average wage) a year after childcare benefits, tax breaks and other benefit changes (OECD net childcare cost).", decimals: 0 },
  childcare_net_couple_2: { id: "childcare_net_couple_2", label: "Childcare, net of support: couple, two children", unit: "/year", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "What full-time childcare for two children aged 2 and 3 costs a two-earner couple (on 100% and 67% of the average wage) a year after childcare benefits, tax breaks and other benefit changes (OECD net childcare cost).", decimals: 0 },
  childcare_net_single_1: { id: "childcare_net_single_1", label: "Childcare, net of support: single parent, one child", unit: "/year", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "What full-time childcare for one child aged 2 or 3 costs a single parent on the average wage a year after childcare benefits, tax breaks and other benefit changes (OECD net childcare cost).", decimals: 0 },
  childcare_net_single_2: { id: "childcare_net_single_2", label: "Childcare, net of support: single parent, two children", unit: "/year", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "What full-time childcare for two children aged 2 and 3 costs a single parent on the average wage a year after childcare benefits, tax breaks and other benefit changes (OECD net childcare cost).", decimals: 0 },
  health_oop: { id: "health_oop", label: "Out-of-pocket health spending", unit: "/year per person", currency: "USD", category: "health", direction: "lower", shape: "scalar", description: "What people pay for health care themselves each year, per person, on average across the country: deductibles, co-payments and care not covered, but not insurance premiums.", decimals: 0 },
  childcare_cost: { id: "childcare_cost", label: "Your childcare cost", unit: "/month", currency: "local", category: "money", direction: "lower", shape: "scalar", description: "What your household actually pays for childcare each month, after any public support: yours to set, and it replaces the OECD reference household's figure.", decimals: 0 },
  health_premium: { id: "health_premium", label: "Health insurance premium", unit: "/month", currency: "local", category: "health", direction: "lower", shape: "scalar", description: "What your household pays each month for health insurance bought outside pay (a US plan, Swiss or Dutch basic insurance): yours to set, since no open source gives it per person.", decimals: 0 },
  annual_leave: { id: "annual_leave", label: "Paid holiday by law", unit: "working days a year", category: "society", direction: "higher", shape: "scalar", description: "The fewest paid days of holiday an employer must give a full-time employee on a five-day week, from the country's labour law; contracts and collective agreements often give more.", decimals: 0 },
  public_holidays: { id: "public_holidays", label: "Public holidays on working days", unit: "days a year", category: "society", direction: "higher", shape: "scalar", description: "Public holidays that fall on a weekday this year, nationwide plus those of the city's region; a holiday on a weekend is lost unless the law moves it.", decimals: 0 },
  leave_mothers: { id: "leave_mothers", label: "Paid leave for mothers", unit: "weeks at full pay", category: "society", direction: "higher", shape: "scalar", description: "Paid maternity, parental and home-care leave a mother can take, counted as weeks at full pay (weeks times the average payment rate for someone on average earnings).", decimals: 1 },
  leave_fathers: { id: "leave_fathers", label: "Paid leave for fathers", unit: "weeks at full pay", category: "society", direction: "higher", shape: "scalar", description: "Paid paternity leave and parental leave reserved for fathers, counted as weeks at full pay (weeks times the average payment rate for someone on average earnings).", decimals: 1 },
  price_level: { id: "price_level", label: "Price level", unit: "index, US = 100", category: "money", direction: "lower", shape: "scalar", description: "How expensive everyday consumption is, compared with the United States at market exchange rates.", decimals: 1 },
  temp_high: { id: "temp_high", label: "Average daily high (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "Air temperature 2 m above the ground in the shade, as a weather station measures it: the average of each day's highest reading, by month.", decimals: 1 },
  temp_low: { id: "temp_low", label: "Average daily low (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "Air temperature 2 m above the ground in the shade: the average of each day's lowest reading, by month.", decimals: 1 },
  feels_high: { id: "feels_high", label: "Average daily high (feels like)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "How warm the hottest part of the day feels to a person, once humidity, wind and sun are added to the air temperature (apparent temperature): the average of each day's highest, by month.", decimals: 1 },
  feels_low: { id: "feels_low", label: "Average daily low (feels like)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "How cold the coldest part of the day feels to a person, once humidity and wind are added to the air temperature (apparent temperature): the average of each day's lowest, by month.", decimals: 1 },
  temp_hourly: { id: "temp_hourly", label: "Average temperature by hour (air)", unit: "°C", category: "climate", direction: "neutral", shape: "hourly", description: "Air temperature at each hour of the local day, averaged over every day of each month: what a typical January 8 am or July 3 pm is like.", decimals: 1 },
  temp_high_p10: { id: "temp_high_p10", label: "Cool daily highs (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "Air temperature in the shade: one day in ten has a high below this, by month (10th percentile of daily highs).", decimals: 1 },
  temp_high_p90: { id: "temp_high_p90", label: "Hot daily highs (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "Air temperature in the shade: one day in ten has a high above this, by month (90th percentile of daily highs).", decimals: 1 },
  temp_low_p10: { id: "temp_low_p10", label: "Cold daily lows (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "Air temperature in the shade: one night in ten drops below this, by month (10th percentile of daily lows).", decimals: 1 },
  temp_low_p90: { id: "temp_low_p90", label: "Warm daily lows (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "Air temperature in the shade: one night in ten stays above this, by month (90th percentile of daily lows).", decimals: 1 },
  temp_record_high: { id: "temp_record_high", label: "Highest high (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "The hottest air temperature in the shade reached in each month over the last five full years; older records can be higher.", decimals: 1 },
  temp_record_low: { id: "temp_record_low", label: "Lowest low (air)", unit: "°C", category: "climate", direction: "neutral", shape: "monthly", description: "The coldest air temperature in the shade reached in each month over the last five full years; older records can be lower.", decimals: 1 },
  nice_bins_feels: { id: "nice_bins_feels", label: "Dry, mostly clear days by feels-like temperature", unit: "days", category: "climate", direction: "neutral", shape: "bins", description: `Days with under ${R.dryMm} mm of rain and at most ${R.niceCloud}% of the sky clouded on average ${DAYTIME}, counted by how warm that time feels on average, one whole degree at a time from ${BINS.from} to ${BINS.to} °C, by month: your comfortable range picks the nice days from it.`, decimals: 1 },
  nice_bins_air: { id: "nice_bins_air", label: "Dry, mostly clear days by air temperature", unit: "days", category: "climate", direction: "neutral", shape: "bins", description: `Days with under ${R.dryMm} mm of rain and at most ${R.niceCloud}% of the sky clouded on average ${DAYTIME}, counted by the average air temperature in the shade over that time, one whole degree at a time from ${BINS.from} to ${BINS.to} °C, by month.`, decimals: 1 },
  nice_kinds_feels: { id: "nice_kinds_feels", label: "Days by feels-like temperature and kind of weather", unit: "days", category: "climate", direction: "neutral", shape: "kinds", description: `Every day ${DAYTIME}, by month, by how warm it feels on average in whole degrees, and by which nice-day tests it fails: rain (${R.dryMm} mm or more), cloud (more than ${R.niceCloud}% of the sky), humidity (a dew point of ${R.muggyDew} °C or more over the day) and wind (${R.calmKmh} km/h or more on average), so your own nice-day tests can pick the days from it.`, decimals: 1 },
  nice_kinds_air: { id: "nice_kinds_air", label: "Days by air temperature and kind of weather", unit: "days", category: "climate", direction: "neutral", shape: "kinds", description: `The same days by the average air temperature in the shade ${DAYTIME}, in whole degrees, and by which nice-day tests they fail.`, decimals: 1 },
  beach_days: day("beach_days", "Beach days", "higher", DAY_TERMS.beach_days!.what),
  active_days: day("active_days", "Run or ride days", "higher", DAY_TERMS.active_days!.what),
  muggy_days: day("muggy_days", "Muggy days", "lower", DAY_TERMS.muggy_days!.what),
  grey_days: day("grey_days", "Grey days", "lower", DAY_TERMS.grey_days!.what),
  hot_nights: day("hot_nights", "Hot nights", "lower", DAY_TERMS.hot_nights!.what),
  hot_days: day("hot_days", "Heat-stress days", "lower", DAY_TERMS.hot_days!.what),
  snow_days: day("snow_days", "Snow days", "lower", DAY_TERMS.snow_days!.what),
  windy_days: day("windy_days", "Windy days", "lower", DAY_TERMS.windy_days!.what),
  // Humidity by the day's average dew point (src/core/weather-days.ts DEW_BANDS): one monthly count per band.
  ...Object.fromEntries(DEW_BANDS.map((b) => [dewMetric(b.id), day(dewMetric(b.id), `Humidity: ${b.label.toLowerCase()} days`, "neutral", HUMIDITY_TERMS[dewMetric(b.id)]!.what)])),
  cloud_cover: { id: "cloud_cover", label: "Cloud cover", unit: "% of the sky", category: "climate", direction: "lower", shape: "monthly", description: "How much of the sky is covered by cloud, averaged over every hour of the month, day and night.", decimals: 0 },
  wet_days: { id: "wet_days", label: "Wet days", unit: "days a year", category: "climate", direction: "lower", shape: "scalar", description: `Days a year with at least ${R.wetMm} mm of rain or snow (as water) over the whole day, enough to wet the ground.`, decimals: 0 },
  wet_days_monthly: { id: "wet_days_monthly", label: "Wet days by month", unit: "days", category: "climate", direction: "lower", shape: "monthly", description: `Days with at least ${R.wetMm} mm of rain or snow (as water) over the whole day, by month.`, decimals: 1 },
  sunshine_hours: { id: "sunshine_hours", label: "Sunshine", unit: "hours a year", category: "climate", direction: "higher", shape: "scalar", description: "Hours a year of bright, direct sun, measured at a weather station by the WMO definition: direct sunlight of at least 120 W/m², roughly when the sun is strong enough to cast a sharp shadow.", decimals: 0 },
  sunshine_monthly: { id: "sunshine_monthly", label: "Sunshine by month", unit: "hours", category: "climate", direction: "higher", shape: "monthly", description: "Hours of bright, direct sun in each month (WMO definition: direct sunlight of at least 120 W/m²), measured at a weather station.", decimals: 0 },
  pm25: { id: "pm25", label: "Fine dust (PM2.5)", unit: "µg/m³", category: "environment", direction: "lower", shape: "scalar", description: "Fine dust in the air (particles under 2.5 micrometres, which reach the lungs), averaged over a year; the WHO guideline is 5 µg/m³.", decimals: 1 },
  homicide_rate: { id: "homicide_rate", label: "Homicides", unit: "per 100,000", category: "safety", direction: "lower", shape: "scalar", description: "People killed on purpose each year per 100,000 residents, a common proxy for violent crime.", decimals: 2 },
  life_expectancy: { id: "life_expectancy", label: "Life expectancy", unit: "years", category: "health", direction: "higher", shape: "scalar", description: "How many years a baby born now would live on average if today's death rates held, for the whole country.", decimals: 1 },
  life_evaluation: { id: "life_evaluation", label: "Life satisfaction", unit: "of 10", category: "society", direction: "higher", shape: "scalar", description: "How satisfied people say they are with their life as a whole, on a scale from 0 to 10, averaged over the country.", decimals: 1 },
  research_output: { id: "research_output", label: "Research output", unit: "works per 100k residents", category: "opportunity", direction: "higher", shape: "scalar", description: "Papers, patents and datasets published in a year by institutions in the city, per 100,000 residents.", decimals: 0, group: "ambition" },
  builder_density: { id: "builder_density", label: "Research output per resident", unit: "of 100", category: "opportunity", direction: "higher", shape: "scalar", description: "Research output of institutions in the city, per resident, on a 0 to 100 scale.", decimals: 0, group: "ambition" },
  universities: { id: "universities", label: "Universities and colleges", unit: "organisations", category: "opportunity", direction: "higher", shape: "scalar", description: "Higher-education organisations registered in the city in the Research Organization Registry, so counts follow how each country registers its institutions.", decimals: 0, group: "ambition" },
  research_institutes: { id: "research_institutes", label: "Research institutes", unit: "organisations", category: "opportunity", direction: "higher", shape: "scalar", description: "Research facilities (institutes, laboratories, observatories) registered in the city in the Research Organization Registry; national research councils that register every lab inflate some cities (Paris, Tokyo).", decimals: 0, group: "ambition" },
  founders_running_club: { id: "founders_running_club", label: "Founders Running Club", unit: "1 = a chapter", category: "lifestyle", direction: "higher", shape: "scalar", description: "Whether the Founders Running Club, a running community for founders, lists a chapter in the city.", decimals: 0, group: "ambition" },
  coworking: { id: "coworking", label: "Coworking spaces", unit: "within 10 km", category: "lifestyle", direction: "higher", shape: "scalar", description: "Coworking spaces mapped in OpenStreetMap within 10 km of the centre.", decimals: 0, group: "ambition" },
  climbing_gyms: { id: "climbing_gyms", label: "Climbing gyms", unit: "within 10 km", category: "lifestyle", direction: "higher", shape: "scalar", description: "Indoor climbing and bouldering gyms mapped in OpenStreetMap within 10 km of the centre.", decimals: 0 },
  swimming_pools: { id: "swimming_pools", label: "Public swimming pools", unit: "within 10 km", category: "lifestyle", direction: "higher", shape: "scalar", description: "Swimming centres and pools open to the public, mapped in OpenStreetMap within 10 km of the centre.", decimals: 0 },
  public_pools: { id: "public_pools", label: "Public swimming pools (official)", unit: "per 100,000", category: "lifestyle", direction: "higher", shape: "scalar", description: "Public swimming pools, indoor and outdoor, per 100,000 residents, as reported by the city to the Eurostat Urban Audit.", decimals: 1 },
  hackerspaces: { id: "hackerspaces", label: "Hackerspaces and makerspaces", unit: "within 10 km", category: "lifestyle", direction: "higher", shape: "scalar", description: "Community workshops for building things, mapped in OpenStreetMap within 10 km of the centre.", decimals: 0, group: "ambition" },
  green_space_10km: { id: "green_space_10km", label: "Green space", unit: "% of land", category: "environment", direction: "higher", shape: "scalar", description: "Share of the land within 10 km of the centre that is park, woodland, heath or other public green space in OpenStreetMap; the sea is left out of the land.", decimals: 1 },
  green_share: { id: "green_share", label: "Green urban areas (official)", unit: "% of city area", category: "environment", direction: "higher", shape: "scalar", description: "Share of the city's area that is green urban space or sports and leisure land, from the EU Urban Atlas via Eurostat.", decimals: 1 },
  sea_km: { id: "sea_km", label: "Distance to the sea", unit: "km", category: "environment", direction: "lower", shape: "scalar", description: "Straight-line distance from the centre to the open-sea coast; lakes and tidal rivers do not count.", decimals: 0 },
  mountain_km: { id: "mountain_km", label: "Distance to the mountains", unit: "km", category: "environment", direction: "lower", shape: "scalar", description: "Straight-line distance from the centre to ground that rises 1,000 m above it; 300 means none within 300 km.", decimals: 0 },
  airport_km: { id: "airport_km", label: "Nearest major airport", unit: "km", category: "mobility", direction: "lower", shape: "scalar", description: "Straight-line distance from the centre to the nearest large airport with scheduled flights.", decimals: 0 },
  airports_100km: { id: "airports_100km", label: "Airports within 100 km", unit: "airports", category: "mobility", direction: "higher", shape: "scalar", description: "Airports with scheduled passenger flights within 100 km of the centre.", decimals: 0 },
  rail_stations: { id: "rail_stations", label: "Rail and metro stations", unit: "within 10 km", category: "mobility", direction: "higher", shape: "scalar", description: "Train, metro and light-rail stations mapped in OpenStreetMap within 10 km of the centre.", decimals: 0, group: "getting_around" },
  cycle_paths_km: { id: "cycle_paths_km", label: "Cycle paths", unit: "km within 10 km", category: "mobility", direction: "higher", shape: "scalar", description: "Length of paths built or signed for bicycles, mapped in OpenStreetMap within 10 km of the centre; painted lanes on roads are not counted.", decimals: 0, group: "getting_around" },
  transit_commute_share: { id: "transit_commute_share", label: "Commuting by public transport", unit: "% of commuters", category: "mobility", direction: "higher", shape: "scalar", description: "Share of journeys to work made by bus, tram, metro or train.", decimals: 1, group: "getting_around" },
  commute_minutes: { id: "commute_minutes", label: "Commute time", unit: "minutes", category: "mobility", direction: "lower", shape: "scalar", description: "Average time of a journey to work, one way.", decimals: 0, group: "getting_around" },
  transit_pass: { id: "transit_pass", label: "Monthly transit pass", unit: "/month", currency: "EUR", category: "money", direction: "lower", shape: "scalar", description: "Price of a monthly pass for all public transport in the central zone (5 to 10 km).", decimals: 0 },
  road_deaths: { id: "road_deaths", label: "Road deaths", unit: "per 10,000", category: "safety", direction: "lower", shape: "scalar", description: "People killed in road accidents per 10,000 residents a year.", decimals: 2 },
  foreign_born_share: { id: "foreign_born_share", label: "Born abroad", unit: "% of residents", category: "society", direction: "neutral", shape: "scalar", description: "Share of residents born in another country: a measure of how international the city is.", decimals: 1 },
  english_share: { id: "english_share", label: "English speakers", unit: "% of population", category: "society", direction: "higher", shape: "scalar", description: "Share of the country's population that speaks English at any level; cities usually speak more than the national figure.", decimals: 0 },
  english_official: { id: "english_official", label: "English is official", unit: "1 = yes", category: "society", direction: "higher", shape: "scalar", description: "Whether English is an official or de facto official language of the country.", decimals: 0 },
  download_mbps: { id: "download_mbps", label: "Internet speed", unit: "Mbit/s", category: "opportunity", direction: "higher", shape: "scalar", description: "Typical download speed of home and mobile connections in speed tests (M-Lab NDT, one TCP stream, so lower than commercial tests); compare cities with each other.", decimals: 0 },
  degree_share: { id: "degree_share", label: "Adults with a degree", unit: "% of adults", category: "opportunity", direction: "higher", shape: "scalar", description: "Share of adults whose highest qualification is tertiary, a university degree or a vocational diploma above school level (ISCED levels 5 to 8), counting people aged 25 to 64 for a city or region and 25 or older for a country.", decimals: 1, group: "ambition" },
  github_developers: { id: "github_developers", label: "Developers on GitHub", unit: "per 1,000 residents", category: "opportunity", direction: "higher", shape: "scalar", description: "GitHub accounts whose profile names the city as their location, per 1,000 residents: a rough count of people who write software there, since many leave the field empty and some name a city they only live near.", decimals: 1, group: "ambition" },
  walkable_share: { id: "walkable_share", label: "Everyday needs on foot", unit: "% of streets", category: "mobility", direction: "higher", shape: "scalar", description: "Share of residential streets within 5 km of the centre from which a food shop, a pharmacy or doctor, a school, a park and a bus, tram or train stop are each within 1 km as the crow flies (about a 15-minute walk), as mapped in OpenStreetMap.", decimals: 0, group: "getting_around" },
  bike_network: { id: "bike_network", label: "Cycle network", unit: "km per km² of land", category: "mobility", direction: "higher", shape: "scalar", description: "Length of cycle paths, and of cycle tracks kept apart from traffic beside roads, per km² of land within 10 km of the centre, as mapped in OpenStreetMap; painted lanes are not counted.", decimals: 2, group: "getting_around" },
  active_commute_share: { id: "active_commute_share", label: "Walking or cycling to work", unit: "% of commuters", category: "mobility", direction: "higher", shape: "scalar", description: "Share of journeys to work made mainly on foot or by bicycle.", decimals: 1, group: "getting_around" },
  city_edge_km: { id: "city_edge_km", label: "Out of the dense city", unit: "km", category: "mobility", direction: "lower", shape: "scalar", description: "Straight-line distance from the centre to the nearest edge of the dense city (the GHSL urban centre: touching 1 km squares with at least 1,500 residents per km²) in a direction that leads on over land, so roughly what a cyclist rides before the dense city gives way to suburbs, farmland, hills or a large park.", decimals: 1, group: "getting_around" },
  politics_lr: { id: "politics_lr", label: "Politics, left to right", unit: "0 to 10", category: "society", direction: "neutral", shape: "scalar", description: "An estimate of where the place voted at its latest national lower-house election (a Swiss canton, Canadian province or Australian state at its own count), on a scale from 0, left, to 10, right: each party's ParlGov position (the mean of expert surveys, or of its party family where no survey covers it), averaged by its share of the official result.", decimals: 1 },
  abortion_law: { id: "abortion_law", label: "Abortion in law", unit: "0 to 4", category: "society", direction: "neutral", shape: "scalar", description: "On what grounds the law allows a pregnancy to be ended: 0 not at all or only to save the woman's life, 1 also to protect her health or after rape or incest, 2 also on broad social or economic grounds, 3 on request but only in the first weeks (under 10), 4 on request to 10 weeks or later.", decimals: 0 },
  doctors: { id: "doctors", label: "Doctors", unit: "per 1,000 people", category: "health", direction: "higher", shape: "scalar", description: "Practising physicians per 1,000 people in the country, generalists and specialists (WHO figures).", decimals: 1 },
  unemployment: { id: "unemployment", label: "Unemployment", unit: "% of the labour force", category: "opportunity", direction: "lower", shape: "scalar", description: "Share of people who want work and are looking for it but have none, in the country (ILO modelled estimate).", decimals: 1, group: "ambition" },
  clean_government: { id: "clean_government", label: "Control of corruption", unit: "-2.5 to 2.5", category: "society", direction: "higher", shape: "scalar", description: "How far public power is kept from private gain, petty and grand corruption alike, as experts, firms and households perceive it in the country: the World Bank's governance estimate, roughly -2.5 (weak) to 2.5 (strong).", decimals: 2 },
  same_sex_couples: { id: "same_sex_couples", label: "Same-sex couples in law", unit: "0 to 3", category: "society", direction: "neutral", shape: "scalar", description: "What the law offers same-sex couples: 0 sexual relations between people of the same sex are a crime, 1 legal but national law offers no union, 2 civil union or registered partnership, 3 marriage.", decimals: 0 },
  ...WORK_METRICS,
};

/** How many numbers a value of this shape holds; 0 for a single number. */
export function valueLength(shape: Metric["shape"] | undefined): number {
  return shape === "monthly" ? 12 : shape === "hourly" ? 288 : shape === "bins" ? 12 * BIN_COUNT : 0;
}

/**
 * The values a figure of this metric can take, from its unit and shape: a reported number outside them is a typo or
 * the wrong unit. Money has no upper bound here beyond the engine's own limits; temperature allows the records.
 */
export function plausibleRange(m: Metric): [number, number] {
  const u = m.unit;
  if (u === "°C") return [-90, 60];
  if (u.startsWith("%")) return [0, 100];
  const scale = u.match(/^(-?[\d.]+) to (-?[\d.]+)$/);
  if (scale) return [Number(scale[1]), Number(scale[2])];
  if (u === "of 10") return [0, 10];
  if (u === "of 100") return [0, 100];
  if (u.startsWith("1 = ")) return [0, 1];
  if (u === "years") return [0, 120];
  if (/days/.test(u)) return [0, m.shape === "monthly" || m.shape === "bins" ? 31 : 366];
  if (u === "hours a year") return [0, 4_400];
  if (u === "hours") return [0, m.shape === "monthly" ? 744 : 24];
  if (u === "minutes") return [0, 600];
  if (u === "Mbit/s") return [0, 100_000];
  if (m.currency) return [0, 10_000_000];
  return [0, Number.MAX_SAFE_INTEGER];
}

/** The unit a figure of this metric is given in for a place: money in the place's currency ("EUR/month"). */
export function unitFor(m: Metric, localCurrency: string): string {
  return m.currency === "local" ? `${localCurrency}${m.unit}` : m.currency ? `${m.currency}${m.unit}` : m.unit;
}

/**
 * What is wrong with a figure someone reports (an agent's record_observation), one sentence each; empty when it may be
 * kept. The source must say it measures this metric, the unit (when given) must be the metric's, every number must be
 * finite and inside the metric's plausible range, the shape must match, and the page must be an http(s) address.
 */
export function observationProblems(
  m: Metric,
  source: { id: string; measures: { metric: string }[] },
  o: { value: number | number[]; url: string; unit?: string; localCurrency: string },
): string[] {
  const out: string[] = [];
  if (!source.measures.some((x) => x.metric === m.id))
    out.push(`${source.id} does not measure ${m.id}; it measures ${source.measures.map((x) => x.metric).join(", ") || "nothing scored"}. Pick a source whose list_sources entry has ${m.id}.`);
  const unit = unitFor(m, o.localCurrency);
  if (o.unit !== undefined && o.unit.replace(/\s+/g, "") !== unit.replace(/\s+/g, "")) out.push(`${m.id} is given in ${unit}, not ${o.unit}. Convert it first.`);
  const n = valueLength(m.shape);
  const values = Array.isArray(o.value) ? o.value : [o.value];
  if (n ? !Array.isArray(o.value) || o.value.length !== n : Array.isArray(o.value)) out.push(`${m.id} takes ${n ? `${n} numbers` : "one number"}.`);
  const [lo, hi] = plausibleRange(m);
  const bad = values.filter((v) => typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi);
  if (bad.length) out.push(`${m.id} runs from ${lo} to ${hi === Number.MAX_SAFE_INTEGER ? "any amount" : hi} ${unit}; got ${bad.slice(0, 3).join(", ")}${bad.length > 3 ? ` and ${bad.length - 3} more` : ""}.`);
  if (!/^https?:\/\//.test(o.url)) out.push(`The page must be an http or https address; got ${o.url}.`);
  return out;
}
