import type { CityResult, Evaluation, LineResult } from "../core/engine.ts";
import { criterionById, figureWords } from "../core/criteria.ts";
import { linksOut } from "../core/links.ts";
import { resolve } from "../core/lookup.ts";
import { shortestDay } from "../core/sun.ts";
import { cityHumidity, cityMonths, wetSummary } from "./wx-link.ts";
import { bandLegend, climateOf, cloudChart, dayCounts, extremesText, hourCanvas, monthChart, monthLegend, niceTotal, sunChart, warmCold, wetChart } from "./climate.ts";
import { basisSeg, comfortStep, NICE_TESTS, niceTestsShort } from "./cards.ts";
import { html, type Raw } from "./dom.ts";
import { KM_PER_MILE } from "../core/units.ts";
import { countryName, currentUnits, hours, local, money, num, tempUnit, tempValue } from "./format.ts";
import { failText, ruler, scoreShare, shortLabel } from "./glance.ts";
import { advanced, cell, missingText, rentTag, srcMark, waterfall } from "./results.ts";
import { moneyGap } from "../core/criteria.ts";
import type { AppState } from "./state.ts";
import { era5Period, term } from "./terms.ts";
import { clock } from "../core/weather-terms.ts";
import { RULES } from "../core/weather-days.ts";
import { partialNote } from "./partial.ts";
import { communitySection } from "./community.ts";
import { workWhy } from "../core/work-why.ts";
import { qualityOfLife, QOL_PARTS } from "../core/qol.ts";
import { QOL_INDICES, STARTUP_LINKS } from "../core/links.ts";
import { kindOf } from "../core/work.ts";

// One city's full dossier: how its score is built, its whole climate, its money and every figure.
// The month chart is where the comfortable range is most at home: drag its band, or step it beside the title.

export function comfortSteps(s: AppState): Raw {
  const { min, max } = s.profile.prefs.comfort;
  return html`<p class="cl-line">${term("comfortable", "Nice days")}, yours to define: dry, mostly clear, from 8 am to 8 pm ${basisSeg(s)} between ${comfortStep("min", min, "Coolest nice daytime temperature", "ds")} and ${comfortStep("max", max, "Warmest nice daytime temperature", "ds")} ${tempUnit()}</p>`;
}

function scoreTable(s: AppState, r: CityResult): Raw {
  const lines = r.lines.filter((l) => l.weight > 0 || s.profile.dealBreakers.includes(l.id)).sort((a, b) => b.points - a.points);
  const set = lines.reduce((t, l) => t + l.weight, 0) || 1;
  // The share beside a line is of this score; a line that scores nowhere here says so, and its weight goes to the rest.
  const shareText = (l: LineResult) => {
    if (s.profile.dealBreakers.includes(l.id)) return "requirement, not scored";
    const sh = scoreShare(r, l);
    return sh === null ? `set to ${Math.round((100 * l.weight) / set)}%, not in this score: no figure to compare` : `${Math.round(100 * sh)}% of your score`;
  };
  return html`<table class="lines"><thead><tr><th scope="col">Value</th><th scope="col">${r.city.name}</th><th scope="col" class="num">Result</th><th scope="col" class="num">Points</th></tr></thead><tbody>
    ${lines.map((l) => {
      const c = criterionById(l.id);
      const fails = s.profile.dealBreakers.includes(l.id) && l.failed;
      return html`<tr class="${fails ? "is-fail" : ""} ${l.imputed ? "is-imputed" : ""}">
        <th scope="row">${shortLabel(l)}<small>${shareText(l)}${s.profile.dealBreakers.includes(l.id) ? " · Required" : ""}</small></th>
        <td>${l.personal ? cell(s, r, l) : html`<span class="lv" title="${l.explanation ?? ""}">${l.imputed ? html`<span class="quiet">no figure: scored as the lowest of your other cities</span>` : c?.metric ? html`<button class="edit" data-act="edit" data-city="${r.city.id}" data-metric="${c.metric}" title="Use your own number">${l.raw.text}</button>` : l.raw.text}${!l.imputed && c?.metric ? srcMark(l.raw.sources[0], r.city.id, c.metric) : ""}</span>`}${fails ? html`<span class="fail"> fails, so the city is ruled out</span>` : ""}</td>
        <td class="num"><span class="res"><i style="width:${((l.score ?? 0) * 100).toFixed(1)}%"></i></span>${l.score === null ? "–" : Math.round(l.score * 100)}</td>
        <td class="num pts">${num(l.points, 1)}</td></tr>`;
    })}</tbody>
    <tfoot><tr><th scope="row">Score</th><td></td><td></td><td class="num pts">${num(r.total, 1)}</td></tr></tfoot></table>`;
}

/** Work and ambition for the person's kind of work, in sentences: where the city ranks and what each part reads. */
function workPart(s: AppState, r: CityResult, e: Evaluation): Raw {
  const k = kindOf(s.profile);
  const w = workWhy(s.data, s.profile, e, r.city.id);
  if (!k || !w)
    return html`<section class="part" id="work"><h2 class="ph">Work and ambition</h2><p class="note">Say what kind of work you do, under What matters, and this part says how ${r.city.name} pays and hires in your field, from official earnings and labour surveys.</p></section>`;
  return html`<section class="part" id="work"><h2 class="ph">Work and ambition</h2>
    <p class="why-lead">${w.lead}</p>
    <ul class="why">${w.parts.map((p) => html`<li>${p}</li>`)}</ul>
    ${k.id === "founder" ? html`<p class="note">Venture funding by city has no open source; read it at ${STARTUP_LINKS.map((l, i) => html`${i ? (i === STARTUP_LINKS.length - 1 ? " and " : ", ") : ""}<a href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`)}.</p>` : k.pay ? html`<p class="note">Pay in your field is a guide to what the work pays there. Money uses the pay you enter: tick Differs by city under Your money to give each city its own.</p>` : ""}
  </section>`;
}

/** Borgo's generic quality-of-life index: the same weights for everyone, shown with them, below the person's own score. */
function qolPart(s: AppState, r: CityResult): Raw {
  const q = qualityOfLife(s.data, r.city);
  return html`<section class="part" id="qol"><h2 class="ph">Quality of life index</h2>
    <p class="note">A generic view: the same weights for everyone, from Borgo's own sourced figures. Your score above weighs what you say matters, so it can differ.${(s.profile.weights.qol ?? 0) > 0 ? " You count this index in your score too." : " It counts in your score only if you turn it on under People and society."}</p>
    <p class="qol-score"><b class="num">${q.score === null ? "–" : Math.round(q.score)}</b><span>${q.score === null ? `not enough figures (${Math.round(q.coverage * 100)}% of the weight)` : html`of 100${q.coverage < 1 ? html` <span class="quiet">on ${Math.round(q.coverage * 100)}% of the weight; parts with no figure are left out</span>` : ""}`}</span></p>
    <table class="lines qol"><thead><tr><th scope="col">Part</th><th scope="col" class="num">Weight</th><th scope="col">${r.city.name}</th><th scope="col" class="num">Score</th></tr></thead><tbody>
      ${q.parts.map((p) => html`<tr class="${p.score === null ? "is-imputed" : ""}"><th scope="row">${p.label}<small>${QOL_PARTS.find((x) => x.id === p.id)!.says}</small></th><td class="num">${p.weight}%</td><td>${p.score === null ? html`<span class="quiet">${p.text}</span>` : p.text}</td><td class="num">${p.score === null ? "–" : Math.round(p.score * 100)}</td></tr>`)}
    </tbody></table>
    <p class="note">Other indices weigh other things, by their own methods: ${QOL_INDICES.map((l, i) => html`${i ? (i === QOL_INDICES.length - 1 ? " and " : ", ") : ""}<a href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`)}. Borgo links to them and copies none of their figures.</p>
  </section>`;
}

/**
 * The weather section's own help: what the section is, how a nice day is counted (with the person's definition and
 * the tests' numbers, from src/core/weather-terms.ts) and where to change it. A disclosure, so a tap or a key opens it.
 */
export function climateHelp(s: AppState, cityName: string): Raw {
  const period = era5Period(s.data);
  const c = s.profile.prefs.comfort;
  return html`<details class="wx-help"><summary>About this weather and nice days</summary>
    <p><b>What this is.</b> ${cityName}'s weather over ${period}: temperature, feels-like, cloud, rain, wind and humidity counted hour by hour from the ${term("era5", "ERA5")} reanalysis at the city's grid point (${local("about 25 km wide")}), via Open-Meteo. Sunshine comes from a weather station near the city; daylight from its latitude.</p>
    <p><b>How a nice day is counted.</b> Yours now: ${tempValue(c.min)} to ${tempValue(c.max)} ${tempUnit()} ${c.basis === "air" ? "air" : "feels-like"}, ${niceTestsShort(c).toLowerCase()}. A day counts as nice when it passes every test you keep on, all on the same day: ${NICE_TESTS.filter((x) => x.on(c)).map((x) => `${x.label.toLowerCase()} (${local(x.what)})`).join("; ") || "no weather test, temperature only"}; and its daytime temperature, averaged from ${clock(RULES.daytime.from)} to ${clock(RULES.daytime.to)}, inside your range. Each month's count is the share of its days that pass, times the month's length; the year adds the months.</p>
    <p><b>How to change it.</b> Move your range with the steppers or drag the band's ends on the chart below. <button class="link" data-act="comfort" data-where="values-tests" aria-haspopup="dialog">Edit weather tests</button> adds or drops dry, sunny, not muggy, calm and a minimum of daylight. How much nice days count in your score is the Weather share in What matters. Every dotted word here opens its exact test: point at it, focus it or tap it.</p>
  </details>`;
}

function climate(s: AppState, r: CityResult, e: Evaluation): Raw {
  const c = climateOf(s, r.city);
  if (!c) return html`<section class="part" id="climate"><h2 class="ph">Climate</h2><p class="note">No climate figures for ${r.city.name} yet.</p></section>`;
  const k = s.profile.prefs.comfort;
  const n = niceTotal(c);
  const wc = warmCold(c);
  const measure = s.measure === "feels" && c.fhi ? "feels" : "air";
  const wet = c.wet ? Math.round(c.wet.reduce((a, b) => a + b, 0)) : null;
  const src = c.source.origin.kind === "source" ? c.source.origin.observation : null;
  const others = e.results.filter((x) => x.city.id !== r.city.id);
  const months = cityMonths(c);
  return html`<section class="part wx-linked" id="climate">
    <h2 class="ph">Climate</h2>
    ${climateHelp(s, r.city.name)}
    <dl class="facts6">
      <div><dt>${term("warmest", "Warmest")}</dt><dd class="num">${wc.warm}</dd></div><div><dt>${term("coldest", "Coldest")}</dt><dd class="num">${wc.cold}</dd></div>
      <div><dt>${term("comfortable", "Nice days")}</dt><dd class="num">${n ?? "–"}</dd></div>
      <div><dt>${term("sunshine", "Sun a year")}</dt><dd class="num">${c.sunYear ? `${num(c.sunYear)} h` : "–"}</dd></div>
      <div><dt>${term("daylight", "Shortest day")}</dt><dd class="num">${hours(shortestDay(r.city.lat))}</dd></div>
      <div><dt>${term("wet", "Wet days")}</dt><dd class="num">${wet ?? "–"}</dd></div>
    </dl>
    ${months.picker}
    <div class="sub">
      <div class="sub-h"><h3>Low to high, month by month</h3></div>
      ${comfortSteps(s)}
      <div class="chartwrap">${monthChart(c, k, { measure, editable: true, cityName: r.city.name })}</div>
      ${monthLegend(c, measure)}
      <p class="note">Bars: the average daily low and high, ${measure === "feels" ? term("feels", "as it feels") : term("air", "air temperature in the shade")}${c.fhi ? html` (<button class="link" data-act="measure" data-m="${measure === "air" ? "feels" : "air"}">show ${measure === "air" ? "feels-like" : "air"} bars</button>)` : ""}. ${measure === "air" ? extremesText(c) : ""} ${(s.profile.prefs.comfort.basis ?? "feels") !== measure ? `Your range is on the ${s.profile.prefs.comfort.basis === "air" ? "air" : "feels-like"} temperature; the bars here show the ${measure === "air" ? "air" : "feels-like"} one.` : ""} The band is your nice-day range: drag its ends or use the steppers. ${c.nice ? "The more nice days a month has, the greener its bar; the count sits under each month." : ""} ${measure === "feels" ? "The score always counts air temperature." : ""}${!c.recHi ? " The spread and the extremes appear here when the city has the newer climate figures." : ""}</p>
    </div>
    ${c.hourly
      ? html`<div class="sub"><h3>${term("hourly", "Every hour of the year")}</h3>
        <div class="hmap"><div class="hy" aria-hidden="true">${[0, 6, 12, 18, 24].map((h) => html`<span style="top:${(h / 24) * 100}%">${String(h).padStart(2, "0")}:00</span>`)}</div>${hourCanvas(r.city.id, "map", `${r.city.name}: average air temperature at each hour of the day through the year, in your bands`)}<div class="hm-mon" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => html`<i data-m="${i}"></i>`)}</div></div>
        <div class="hx" aria-hidden="true">${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m) => html`<span>${m}</span>`)}</div>
        <p class="readout" id="readout" aria-live="polite"><span class="quiet">Point at the map to read any hour.</span></p>
        ${bandLegend(k)}
        ${others.length ? html`<h3 class="sub-h2">Next to your other cities</h3><div class="hrow">${e.results.map((x) => {
          const xc = climateOf(s, x.city);
          return xc?.hourly ? html`<a class="hcell ${x.city.id === r.city.id ? "is-on" : ""}" href="#/city/${x.city.id}" ${x.city.id === r.city.id ? html`aria-current="page"` : ""}><span class="hn">${x.city.name}<span>${niceTotal(xc) === null ? "" : `${niceTotal(xc)} nice days`}</span></span>${hourCanvas(x.city.id, "strip", `${x.city.name}: every hour of the year`)}</a>` : "";
        })}</div>` : ""}</div>`
      : ""}
    ${Object.keys(c.days).length ? html`<div class="sub"><h3>Weather days</h3><p class="note">Days a year that pass each test, counted from the same ERA5 hours, ${era5Period(s.data)}. Each name opens its exact test: point at it, focus it or tap it.</p>${dayCounts(c, s.data.metrics)}</div>` : ""}
    <div class="pair">
      ${cityHumidity(c, r.city.name)}
      ${c.wet ? html`<div class="sub"><h3>Rain</h3><p class="note">${term("wet", "Wet days")} a month, ${wet} a year. ${wetSummary(c.wet)}</p>${wetChart(c, r.city.name)}</div>` : ""}
      ${c.cloud ? html`<div class="sub"><h3>${term("cloud", "Clouds")}</h3><p class="note">Share of the sky covered, on average.</p>${cloudChart(c, r.city.name)}</div>` : ""}
      <div class="sub"><h3>${term("sunshine", "Sunshine")} in the ${term("daylight", "daylight")}</h3><p class="note">${c.sun ? `Sunny hours a day (amber) within the daylight (grey). ${local(c.sunNote ?? "")}` : "Daylight only: no sunshine recorder near the city that we can use yet."}</p>${sunChart(c, r.city.name)}</div>
    </div>
    <p class="src-line">Temperatures, cloud and rain: ${term("era5", "ERA5")}${src ? `, ${src.period}` : ""}, at ${num(r.city.lat, 2)}°, ${num(r.city.lon, 2)}° ${srcMark(c.source, r.city.id, "temp_high")}</p>
    ${months.card}
  </section>`;
}

function figures(s: AppState, r: CityResult): Raw {
  const city = r.city;
  const metrics = Object.values(s.data.metrics).filter((m) => m.shape === "scalar");
  return html`<table class="figs"><tbody>
    ${metrics.map((m) => {
      const rv = resolve(s.data, s.profile, city, m.id);
      if (!rv) return html`<tr class="is-missing"><th scope="row">${local(m.label)}</th><td colspan="2"><span class="quiet">no open data yet</span> <button class="link" data-act="edit" data-city="${city.id}" data-metric="${m.id}">add yours</button></td></tr>`;
      const v = typeof rv.value === "number" ? rv.value : null;
      const unit = m.currency === "local" ? `${s.data.countries[city.country]?.currency ?? ""}${m.unit}` : m.unit;
      const words = v === null ? null : figureWords(m, v);
      // Distances in the figure or its unit ("2 km", "37 within 10 km") follow the person's units; a density per km² stays as the source states it.
      const d = m.decimals ?? 1;
      const miles = currentUnits().distance === "mi";
      const inMiles = v !== null && miles && /\bkm\b/.test(unit) && !/km²/.test(unit);
      // A length per area (km of cycle path per km² of land) is the same ratio times km per mile in miles.
      const perArea = v !== null && miles && unit.startsWith("km per km²");
      const shown =
        words ??
        (perArea
          ? html`${num(v! * KM_PER_MILE, d)} <span class="quiet">${unit.replace("km per km²", "mi per mi²")}</span>`
          : inMiles
            ? html`<span>${local(`${v!.toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: d })} ${unit}`)}</span>`
            : html`${num(v, d)} <span class="quiet">${unit}</span>`);
      return html`<tr><th scope="row">${local(m.label)}</th><td class="${words ? "" : "num"}">${shown}${rentTag(s.data, rv, m.id)}</td><td>${srcMark(rv, city.id, m.id)}</td></tr>`;
    })}
  </tbody></table>`;
}

export function cityView(s: AppState, e: Evaluation, id: string): Raw {
  const r = e.results.find((x) => x.city.id === id);
  const city = s.data.cities.find((c) => c.id === id);
  if (!city) return html`<div class="empty"><h2>No such city here</h2><p><a href="#/">Back to your cities</a></p></div>`;
  const passing = e.results.filter((x) => !x.ruledOut.length).length;
  const tabs = html`<nav class="ctabs" aria-label="Your cities"><a class="back" href="#/">← All sheets</a>${e.results.map(
    (x) => html`<a href="#/city/${x.city.id}" class="${x.city.id === id ? "is-on" : ""} ${x.ruledOut.length ? "is-out" : ""}" ${x.city.id === id ? html`aria-current="page"` : ""}><span>${x.city.name}</span><span class="num">${Math.round(x.total)}</span></a>`,
  )}</nav>`;
  if (!r)
    return html`<div class="cgrid">${tabs}<article class="sheet big"><div class="bighead"><h1 class="dname">${city.name}</h1><p class="dmeta">Not in your comparison. <button class="link" data-act="add-known" data-city="${city.id}">Add ${city.name}</button></p></div></article></div>`;
  const m = r.money;
  return html`<div class="cgrid">${tabs}
  <article class="sheet big" aria-labelledby="big-name">
    <div class="band" aria-hidden="true"><i style="width:${r.total.toFixed(1)}%"></i></div>
    <header class="bighead">
      <div><p class="bib num">${Math.round(r.total)}<small>/ 100 ${term("score", "score")}</small></p>
        <h1 class="dname" id="big-name">${city.name}</h1>
        <p class="dmeta"><b class="rankw">${r.ruledOut.length ? "Ruled out" : `No. ${r.rank} of ${passing}`}</b> · ${countryName(s.data, city.country)}${city.population ? ` · ${num(city.population)} people` : ""}${!s.profile.income.everyday?.assumed && s.profile.income.everyday?.homeCity === city.id ? html` · <b>you live here</b>` : ""}</p>
        ${r.ruledOut.length ? html`<span class="stamp">Ruled out: ${failText(r.ruledOut, r.lines)}</span>` : partialNote(s, r, true)}</div>
      <div class="bh-keep"><span class="k">${term("kept", "You keep")}</span><span class="a num">${m.display.monthlyLeft === null ? "–" : html`${moneyGap(m) ? html`<small>at most </small>` : ""}${money(m.display.monthlyLeft, m.display.currency)}`}</span><span class="quiet">${m.display.monthlyLeft === null ? missingText(m) : "a month"}</span>
        ${r.rights.length ? html`<ul class="rights">${r.rights.map((x) => html`<li class="r-${x.status}"><b>${x.person}</b> ${x.status === "yes" ? `can live and work here (${x.via === "citizen" ? "citizen" : x.via})` : x.status === "no" ? html`<span class="${s.profile.dealBreakers.includes("right_to_live") ? "fail" : ""}">${x.person === "You" ? "need" : "needs"} a visa or permit</span>` : html`<span class="quiet">not checked:</span> <button class="link" data-act="household">add a passport</button>`}<small class="r-why">${x.text} ${x.sources.map((source) => html`<a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.name}</a> `)}</small></li>`)}</ul>` : html`<p class="quiet small"><button class="link" data-act="household">Add your passport</button> to see if you can live and work here.</p>`}</div>
    </header>
    <section class="part" id="score"><h2 class="ph">How the score is built</h2>${ruler(r, s.profile.dealBreakers)}${scoreTable(s, r)}</section>
    ${workPart(s, r, e)}
    ${climate(s, r, e)}
    <div class="tear" aria-hidden="true"></div>
    <section class="part" id="money"><h2 class="ph">Money</h2><div class="pair"><div>${waterfall(s, r)}</div><div>${advanced(s, r)}</div></div></section>
    ${communitySection(city, s.data.countries[city.country]?.currency ?? "EUR")}
    ${qolPart(s, r)}
    <section class="part" id="figures"><h2 class="ph">Every figure</h2><p class="note">Each with its source: point at the teal mark. Replace any with your own number.</p>${figures(s, r)}</section>
    <section class="part" id="elsewhere"><h2 class="ph">Elsewhere</h2><p class="note">Sources we may link to but not copy.</p><ul class="out">${linksOut(city).map((l) => html`<li><a href="${l.url}" target="_blank" rel="noopener">${l.label}</a></li>`)}</ul></section>
  </article></div>`;
}
