// Position lines: the person says where they stand, a place scores by its distance, nothing is guessed, and the
// facts behind them (politics, abortion law, same-sex couples) reach any place in a covered country.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ROOT } from "../src/agent/dataset.ts";
import { buildProfile, parseStances } from "../src/agent/profile.ts";
import { CRITERIA, politicsWord, upgradeProfile } from "../src/core/criteria.ts";
import { evaluate } from "../src/core/engine.ts";
import type { City, Observation } from "../src/core/types.ts";
import { makeCtx } from "../src/fetch/context.ts";
import { politics, politicsFor } from "../src/fetch/politics.ts";
import { POLITICS } from "../src/fetch/politics-table.ts";
import { ABORTION, COUPLES, abortionLaw, couplesLaw } from "../src/fetch/rights-law.ts";
import { positionResult, type ElectionResult, type PartyEstimate } from "../pipeline/position-results.ts";
import { createServer } from "../src/mcp/server.ts";
import { fixture, profile } from "./fixture.ts";

process.env.WHERE_TO_LIVE_HOME = mkdtempSync(join(tmpdir(), "wtl-positions-test-"));

const ctx = makeCtx({ runtime: "node", fetch: () => Promise.reject(new Error("no network in this test")), now: () => new Date("2026-11-05T10:00:00Z") });
const place = (country: string, region?: string): City => ({ id: `x-${country}`, name: "X", country, ...(region ? { region } : {}), lat: 0, lon: 0 });
const obs = (metric: string, value: number, level: Observation["level"] = "country"): Observation => ({ metric, value, period: "2025", level, source: "test", retrieved: "2026-11-05" });

/** The fixture with a politics figure and an abortion fact per city. */
function withFacts() {
  const data = fixture();
  const facts: Record<string, [number, number]> = { "turin-it": [6.1, 4], "dublin-ie": [4.6, 4], "london-gb": [5.6, 2], "san-francisco-us": [6.4, 4] };
  for (const [id, [lr, ab]] of Object.entries(facts)) data.observations[id]!.push(obs("politics_lr", lr), obs("abortion_law", ab));
  return data;
}

test("position lines are off by default and have no score until the person says where they stand", () => {
  for (const c of CRITERIA.filter((x) => x.position)) assert.equal(c.defaultWeight, 0, c.id);
  const data = withFacts();
  const e = evaluate(data, profile({ weights: { politics: 20 } }));
  const line = e.results[0]!.lines.find((l) => l.id === "politics")!;
  assert.equal(line.score, null);
  assert.equal(line.points, 0);
  assert.match(line.raw.text, /say where you stand/);
});

test("a place scores by its distance from the stance, and a must-pass fails beyond the tolerance", () => {
  const data = withFacts();
  const p = profile({ weights: { politics: 20 }, stances: { politics: 4.5 } });
  const lines = Object.fromEntries(evaluate(data, p).results.map((r) => [r.city.id, r.lines.find((l) => l.id === "politics")!]));
  assert.equal(lines["dublin-ie"]!.raw.value!.toFixed(1), "0.1");
  assert.ok(lines["dublin-ie"]!.score! > lines["london-gb"]!.score! && lines["london-gb"]!.score! > lines["san-francisco-us"]!.score!);
  assert.match(lines["dublin-ie"]!.raw.text, /^centre-left, 4\.6 of 10$/);

  // Abortion law by step: two steps away scores nothing and fails as a must-pass.
  const q = profile({ weights: { abortion: 10 }, stances: { abortion: 4 }, dealBreakers: ["abortion"] });
  const r = evaluate(data, q).results;
  const london = r.find((x) => x.city.id === "london-gb")!;
  assert.equal(london.lines.find((l) => l.id === "abortion")!.score, 0);
  assert.deepEqual(london.ruledOut, ["Abortion law"]);
  assert.equal(r.at(-1)!.city.id, "london-gb");
  // The other way round: a person who wants the law of London rules the others out.
  const other = evaluate(data, profile({ weights: { abortion: 10 }, stances: { abortion: 2 }, dealBreakers: ["abortion"] })).results;
  assert.deepEqual(other.filter((x) => !x.ruledOut.length).map((x) => x.city.id), ["london-gb"]);
});

test("stances: numbers or a step's words, checked against the line's scale", () => {
  assert.deepEqual(parseStances({ politics: 3.5, couples_law: "marriage", abortion: "on request, 10" }), { politics: 3.5, couples_law: 3, abortion: 4 });
  assert.deepEqual(parseStances({ abortion: "2" }), { abortion: 2 });
  assert.throws(() => parseStances({ politics: 11 }), /0 Left to 10 Right/);
  assert.throws(() => parseStances({ clean_air: 3 }), /not a position line/);
  assert.throws(() => parseStances({ couples_law: "maybe" }), /0 Criminalised/);
  const built = buildProfile(fixture(), { cities: ["Torino", "Dublin"], stances: { politics: 3 } });
  assert.deepEqual(built.profile.stances, { politics: 3 });
  assert.ok(built.assumptions.some((a) => /weight is 0/.test(a)), "a stance on a line at weight 0 is pointed out");
  assert.equal(buildProfile(fixture(), { cities: ["Torino"] }).profile.stances, undefined, "nothing is assumed");
});

test("an old profile that weighted same-sex couples keeps its meaning as a stance; nothing else is added", () => {
  const up = upgradeProfile(profile({ weights: { couples_law: 5 }, prefs: { comfort: { min: 18, max: 27, basis: "feels" }, normalise: "absolute", missing: "average" } }));
  assert.deepEqual(up.stances, { couples_law: 3 });
  const none = upgradeProfile(profile({ prefs: { comfort: { min: 18, max: 27, basis: "feels" }, normalise: "absolute", missing: "average" } }));
  assert.equal(none.stances, undefined);
});

test("politics: a region with its own count first, then the country; dated and sourced", async () => {
  assert.equal(politicsFor(place("CH", "CH-ZH"))!.place, "CH-ZH");
  assert.equal(politicsFor(place("CH", "CH-ZH"))!.level, "region");
  assert.equal(politicsFor(place("CA", "CA-XX"))!.place, "CA");
  assert.equal(politicsFor(place("AE")), null, "no national elections with parties: no figure");
  // No expert positions for US or Singaporean parties, and no official result read for Spain or Greece: no figure at all.
  for (const c of ["US", "SG", "ES", "GR"]) assert.equal(politicsFor(place(c)), null, c);
  for (const c of ["HU", "IT", "JP"]) assert.equal(POLITICS[c]!.position, null, `${c}: under 75% of the vote has a position`);
  assert.deepEqual(await politics.fetch(place("IT"), ctx), []);
  const [o] = await politics.fetch(place("DE"), ctx);
  assert.equal(o!.metric, "politics_lr");
  assert.equal(o!.period, POLITICS.DE!.date);
  assert.match(o!.note!, /Bundestag.*2025/);
  for (const [k, p] of Object.entries(POLITICS)) {
    if (p.position !== null) assert.ok(p.position >= 0 && p.position <= 10 && p.covered >= 0.75, k);
    assert.match(p.date, /^\d{4}-\d{2}-\d{2}$/, k);
    assert.equal(p.source, "official", k);
    assert.ok(p.url.startsWith("https://") && p.checked >= p.date, k);
    for (const x of p.parties) assert.ok(x.basis === null || ["expert", "family", "members"].includes(x.basis), `${k} ${x.name}`);
  }
  assert.match(o!.note!, /^Estimate from the official result/);
  assert.equal(politicsWord(1.4), "far left");
  assert.equal(politicsWord(8.6), "far right");
});

test("abortion law: US states never borrow a national figure; Northern Ireland has its own law", async () => {
  assert.equal(abortionLaw.covers!(place("US", "US-TX")), true);
  assert.equal(abortionLaw.covers!(place("US", "US-OH")), false);
  assert.equal(abortionLaw.covers!(place("US")), false);
  const [ni] = await abortionLaw.fetch(place("GB", "GB-NIR"), ctx);
  const [eng] = await abortionLaw.fetch(place("GB", "GB-ENG"), ctx);
  assert.equal(ni!.value, 4);
  assert.equal(eng!.value, 2);
  assert.equal(ni!.level, "region");
  for (const [k, f] of Object.entries(ABORTION)) assert.ok(f.url.startsWith("https://") && f.law.length > 5 && (!f.checked || /^\d{4}-\d{2}-\d{2}$/.test(f.checked)), k);
  for (const [k, f] of Object.entries(COUPLES)) assert.ok((!f.url || f.url.startsWith("https://")) && (!f.note || !/verify/i.test(f.note)), k);
  assert.equal(couplesLaw.covers!(place("AE")), false, "no figure where the law could not be read");
  const [c] = await couplesLaw.fetch(place("IT"), ctx);
  assert.equal(c!.value, 2);
});

test("stale-fact round of 7 Nov 2026: each fact checked matches the words of its official text", () => {
  // https://www.nysenate.gov/legislation/laws/PBH/2599-BB: "the patient is within twenty-four weeks from the
  // commencement of pregnancy, or there is an absence of fetal viability, or the abortion is necessary to protect the
  // patient's life or health."
  const ny = ABORTION["US-NY"]!;
  assert.equal(ny.level, 4);
  assert.match(ny.text, /24 weeks/);
  assert.match(ny.text, /not viable/, "the viability ground applies after 24 weeks too");
  assert.match(ny.text, /life or health/);
  // https://www.finlex.fi/fi/laki/ajantasa/1929/19290234 1 §: "Kaksi henkilöä, jotka ovat sopineet menevänsä
  // avioliittoon keskenään" (20.2.2015/156, "Tämä laki tulee voimaan 1 päivänä maaliskuuta 2017").
  assert.equal(COUPLES.FI!.standing, 3);
  assert.match(COUPLES.FI!.law, /in force 1 March 2017/);
  for (const f of [ny, COUPLES.FI!]) assert.equal(f.checked, "2026-11-07");
});

test("stale-fact round of 8-9 Nov 2026: Canada and Australia match the words of their official texts", () => {
  // https://decisions.scc-csc.ca/scc-csc/scc-csc/en/item/288/index.do: "I would strike down s. 251 of the Criminal Code
  // as having no force or effect under s. 52(1) of the Constitution Act, 1982"; "Appeal allowed and acquittals restored".
  // https://laws-lois.justice.gc.ca/eng/acts/C-46/section-287.html: "287 [Repealed, 2019, c. 25, s. 111]".
  const ca = ABORTION.CA!;
  assert.equal(ca.level, 4);
  assert.match(ca.text, /no abortion-specific criminal law/);
  assert.doesNotMatch(ca.text, /no criminal law restricts it|provinces regulate/, "the sources show the abortion provision gone, nothing wider");
  assert.match(ca.law, /S\.C\. 2019, c\. 25, s\. 111/);
  // Each state's limit, in its statute on the official register:
  // NSW https://legislation.nsw.gov.au/view/whole/html/inforce/current/act-2019-011 s. 5(1): "A person who is a prescribed
  // health practitioner may perform a termination on a person who is not more than 22 weeks pregnant";
  // Vic https://www.legislation.vic.gov.au/in-force/acts/abortion-law-reform-act-2008 s. 4: "not more than 24 weeks pregnant";
  // Qld https://www.legislation.qld.gov.au/view/pdf/inforce/current/act-2018-023 s. 5: "not more than 22 weeks pregnant";
  // SA https://www.legislation.sa.gov.au/lz?path=/c/a/termination%20of%20pregnancy%20act%202021 s. 5: "not more than
  // 22 weeks and 6 days pregnant"; s. 12(1): "Subject to subsection (2), a registered health practitioner must not perform a
  // termination of a pregnancy for the purposes of sex-selection"; s. 12(2): "Subsection (1) does not apply to the performance
  // of a termination if the registered health practitioner is satisfied that there is a substantial risk that the person born
  // after the pregnancy (but for the termination) would suffer a sex-linked medical condition that would result in serious
  // disability to that person"; WA https://www.legislation.wa.gov.au/legislation/statutes.nsf/RedirectURL?OpenAgent&query=mrdoc_49344.pdf
  // (as at 1 May 2026) s. 202MC: "not more than 23 weeks pregnant"; Tas https://www.legislation.tas.gov.au/view/html/inforce/current/act-2013-072
  // s. 4: "Terminations by medical practitioner at not more than 16 weeks"; NT
  // https://legislation.nt.gov.au/Legislation/TERMINATION-OF-PREGNANCY-LAW-REFORM-ACT-2017 s. 7: "not more than 24 weeks
  // pregnant, if the medical practitioner considers the termination is appropriate in all the circumstances"; ACT
  // https://www.legislation.act.gov.au/a/1993-13/ Health Act 1993 pt 6 regulates who and where, and names no week.
  const au = ABORTION.AU!;
  assert.equal(au.level, 4);
  for (const limit of [/16 weeks in Tasmania/, /22 in New South Wales and Queensland/, /22 weeks and 6 days in South Australia/, /23 in Western Australia/, /24 in Victoria/, /none in the ACT/, /but the Northern Territory/, /Northern Territory to 24 weeks when the doctor judges it appropriate in all the circumstances/, /South Australia prohibits sex-selection terminations, except where there is a substantial risk that the child would have a sex-linked medical condition resulting in serious disability/]) assert.match(au.text, limit);
  assert.doesNotMatch(au.text, /16 to 24/, "the old range missed the ACT, which has no limit");
  assert.match(au.law, /\(SA\) ss\. 5 and 12/);
  for (const f of [ca, au]) assert.equal(f.checked, "2026-11-09");
});

test("stale-fact round of 9 Nov 2026: California matches the words of its constitution and code", () => {
  // https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=123466.&lawCode=HSC s. 123466(a): "The
  // state shall not deny or interfere with a woman's or pregnant person's right to choose or obtain an abortion prior to
  // viability of the fetus, or when the abortion is necessary to protect the life or health of the woman or pregnant person."
  // https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CONS&sectionNum=SEC.%201.1.&article=I
  // art. I s. 1.1: "their fundamental right to choose to have an abortion"; "(Sec. 1.1 added Nov. 8, 2022, by Prop. 1.)".
  const ca = ABORTION["US-CA"]!;
  assert.equal(ca.level, 4);
  assert.match(ca.text, /until viability, later to protect her life or health/);
  assert.match(ca.text, /state constitution since 2022/);
  assert.equal(ca.checked, "2026-11-09");
});

test("stale-fact round of 10 Nov 2026: Denmark, Estonia and Australia marriage match the words of their official texts", () => {
  // https://www.retsinformation.dk/eli/lta/2012/532 § 1(2): "§ 1. Loven finder anvendelse på ægteskab mellem to personer af
  // forskelligt køn og mellem to personer af samme køn."; § 4(1): "Loven træder i kraft den 15. juni 2012." The same § 1 stands
  // in the consolidated act in force, LBK nr 663 af 01/07/2026 (https://www.retsinformation.dk/api/pdf/256526).
  // https://www.riigiteataja.ee/akt/PKS § 1(1): "Abielu sõlmitakse kahe füüsilise isiku vahel." (RT I, 06.07.2023, 6 - jõust. 01.01.2024)
  // https://www.legislation.gov.au/C1961A00012/latest/text s. 5(1), compilation of 28 March 2026: "marriage means the union
  // of 2 people to the exclusion of all others, voluntarily entered into for life."
  for (const k of ["DK", "EE", "AU"] as const) {
    assert.equal(COUPLES[k]!.standing, 3);
    assert.match(COUPLES[k]!.law, /^Marriage: /);
    assert.equal(COUPLES[k]!.checked, "2026-11-10");
  }
  assert.match(COUPLES.DK!.url!, /retsinformation\.dk\/eli\/lta\/2012\/532$/);
  assert.match(COUPLES.DK!.law, /in force 15 June 2012; now LBK nr\. 663/);
  assert.match(COUPLES.EE!.law, /§ 1\(1\), as amended by RT I, 06\.07\.2023, 6, in force 1 January 2024/);
  assert.match(COUPLES.AU!.law, /Marriage Act 1961, s\. 5\(1\)/);
});

test("stale-fact round of 16 Nov 2026: France and the Netherlands marriage match the words of their official texts", () => {
  // https://www.service-public.gouv.fr/particuliers/vosdroits/F930 (verified 28 Oct 2026): "Deux personnes, de sexe différent ou de
  // même sexe, doivent remplir certaines conditions pour se marier." (Légifrance, which holds Loi n° 2013-404, blocks automated reads.)
  // https://wetten.overheid.nl/BWBR0002656/ art. 30(1): "Een huwelijk kan worden aangegaan door twee personen van verschillend of van
  // gelijk geslacht."; wording from https://zoek.officielebekendmakingen.nl/stb-2001-9.html, in force 1 April 2001 by
  // https://zoek.officielebekendmakingen.nl/stb-2001-145.html art. 2.
  for (const k of ["FR", "NL"] as const) {
    assert.equal(COUPLES[k]!.standing, 3);
    assert.match(COUPLES[k]!.law, /^Marriage: /);
    assert.equal(COUPLES[k]!.checked, "2026-11-16");
  }
  assert.match(COUPLES.FR!.law, /Loi n° 2013-404 du 17 mai 2013/);
  assert.match(COUPLES.FR!.url!, /service-public\.gouv\.fr\/particuliers\/vosdroits\/F930$/);
  assert.match(COUPLES.NL!.law, /art\. 30\(1\), since 1 April 2001/);
});

test("stale-fact round of 23 Nov 2026: Portugal and United States marriage match the words of their official texts", () => {
  // https://www.pgdlisboa.pt/leis/lei_mostra_articulado.php?artigo_id=775A1577&nid=775&tabela=leis&pagina=1&ficha=1&so_miolo=&nversao=
  // Código Civil art. 1577.º: "Casamento é o contrato celebrado entre duas pessoas que pretendem constituir família", as amended by
  // Lei n.º 9/2010, de 31/05 (Diário da República needs JavaScript).
  // https://tile.loc.gov/storage-services/service/ll/usrep/usrep576/usrep576644/usrep576644.pdf (576 U.S. 644): "The Fourteenth
  // Amendment requires a State to license a marriage between two people of the same sex"; Respect for Marriage Act,
  // https://www.govinfo.gov/content/pkg/PLAW-117publ228/html/PLAW-117publ228.htm s. 4-5.
  for (const k of ["PT", "US"] as const) {
    assert.equal(COUPLES[k]!.standing, 3);
    assert.match(COUPLES[k]!.law, /^Marriage: /);
    assert.equal(COUPLES[k]!.checked, "2026-11-23");
  }
  assert.match(COUPLES.PT!.law, /Lei n\.º 9\/2010; Código Civil, art\. 1577\.º/);
  assert.match(COUPLES.PT!.url!, /^https:\/\/www\.pgdlisboa\.pt\/leis\/.*artigo_id=775A1577/);
  assert.match(COUPLES.US!.law, /576 U\.S\. 644 \(2015\); Respect for Marriage Act 2022 \(Pub\. L\. 117-228\)/);
  assert.match(COUPLES.US!.url!, /^https:\/\/tile\.loc\.gov\/.*usrep576644\.pdf$/);
  // Greece and New Zealand were subsequently checked on 7 Dec (regression below).
});

test("stale-fact round of 30 Nov 2026: Italy's civil union matches the words of its official text", () => {
  // https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2016-05-20;76 (text in force from 25-4-2024), art. 1, comma 2:
  // "Due persone maggiorenni dello stesso sesso costituiscono un'unione civile mediante dichiarazione di fronte all'ufficiale di stato
  // civile"; comma 27: when one spouse's legal sex is corrected and the spouses have expressed the wish not to dissolve the marriage or
  // end its civil effects, "consegue l'automatica instaurazione dell'unione civile tra persone dello stesso sesso": the marriage gives
  // way to a civil union, so marriage itself stays closed to two people of the same sex.
  assert.equal(COUPLES.IT!.standing, 2);
  assert.match(COUPLES.IT!.law, /^Civil unions: Legge 20 maggio 2016, n\. 76/);
  assert.equal(COUPLES.IT!.checked, "2026-11-30");
  // Japan stays unchecked: the Civil Code alone does not show that no other national statute creates a union (second review, 30 Nov 2026).
  assert.equal(COUPLES.JP!.checked, undefined);
  assert.equal(ABORTION["US-IL"]!.checked, undefined, "Illinois stays unchecked: its official text could not be read");
});

test("stale-fact round of 7 Dec 2026: Greek and New Zealand statutes reach the fetched observations", async () => {
  // https://api.et.gr/apiLAW/1/2019/4619/pdf, art. 304(4)(a):
  // "Δεν έχουν συμπληρωθεί δώδεκα εβδομάδες εγκυμοσύνης." (12 weeks have not been completed.)
  assert.equal(ABORTION.GR!.level, 4);
  assert.equal(ABORTION.GR!.text, "on request before 12 weeks");
  assert.equal(ABORTION.GR!.checked, "2026-12-07");
  assert.equal(ABORTION.GR!.url, "https://api.et.gr/apiLAW/1/2019/4619/pdf");
  const reviewCtx = makeCtx({ runtime: "node", fetch: () => Promise.reject(new Error("no network in this test")), now: () => new Date("2026-12-07T10:00:00Z") });
  const [abortion] = await abortionLaw.fetch(place("GR"), reviewCtx);
  assert.equal(abortion!.value, 4);
  assert.match(abortion!.note!, /before 12 weeks/);
  assert.match(abortion!.note!, /checked against the source linked on 2026-12-07/);
  // https://api.et.gr/apiLAW/1/2024/5089/pdf, art. 3 amends Civil Code art. 1350(1):
  // "Ο γάμος συνάπτεται μεταξύ δύο προσώπων διαφορετικού ή ίδιου φύλου."
  // https://www.legislation.govt.nz/act/public/1955/92/en/latest/#DLM292034, s. 2(1):
  // "marriage means the union of 2 people, regardless of their sex, sexual orientation, or gender identity".
  for (const [country, url] of [
    ["GR", "https://api.et.gr/apiLAW/1/2024/5089/pdf"],
    ["NZ", "https://www.legislation.govt.nz/act/public/1955/92/en/latest/#DLM292034"],
  ]) {
    assert.equal(COUPLES[country!]!.standing, 3);
    assert.equal(COUPLES[country!]!.checked, "2026-12-07");
    assert.equal(COUPLES[country!]!.url, url);
    const [marriage] = await couplesLaw.fetch(place(country!), reviewCtx);
    assert.equal(marriage!.value, 3);
    assert.match(marriage!.note!, /checked against the source linked on 2026-12-07/);
    assert.match(marriage!.note!, /Marriage:/);
  }
});

test("Massachusetts law distinguishes the clinician and judgment required before and from 24 weeks", async () => {
  // https://www.mass.gov/info-details/mass-general-laws-c112-ss-12m: before 24 weeks, the
  // listed clinicians may perform an abortion within the scope of their practice and license.
  // https://www.mass.gov/info-details/mass-general-laws-c112-ss-12n: at 24 weeks or more,
  // an abortion may be performed by a physician based on the physician's professional judgment.
  const ctx = makeCtx({ runtime: "node", fetch: () => Promise.reject(new Error("no network in this test")), now: () => new Date("2026-12-14T10:00:00Z") });
  const [fact] = await abortionLaw.fetch({ ...place("US"), region: "US-MA" }, ctx);
  assert.equal(fact!.value, 4);
  assert.equal(fact!.level, "region");
  assert.equal(fact!.url, "https://www.mass.gov/info-details/mass-general-laws-c112-ss-12n");
  assert.match(fact!.note!, /^Before 24 weeks, an authorized clinician may perform an abortion within their licensed scope; from 24 weeks, a physician may perform it based on their professional judgment \(/);
  assert.match(fact!.note!, /checked against the source linked on 2026-12-14/);
});

test("cli and mcp take stances", async () => {
  const out = execFileSync(process.execPath, [join(ROOT, "bin/where-to-live.ts"), "compare", "Torino", "Dublin", "--weight", "politics=20", "--stance", "politics=4", "--json", "--full"], { cwd: ROOT, encoding: "utf8" });
  const r = JSON.parse(out) as { profile: { stances: Record<string, number> }; ranking: { id: string }[] };
  assert.deepEqual(r.profile.stances, { politics: 4 });
  assert.equal(r.ranking.length, 2);

  const server = createServer(fixture());
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(b);
  const res = await client.callTool({ name: "compare_cities", arguments: { cities: ["Turin", "Dublin"], weights: { couples_law: 10 }, stances: { couples_law: "marriage" }, detail: "full" } });
  assert.notEqual(res.isError, true);
  const s = res.structuredContent as { profile: { stances: Record<string, number> } };
  assert.deepEqual(s.profile.stances, { couples_law: 3 });
  const bad = await client.callTool({ name: "compare_cities", arguments: { cities: ["Turin"], stances: { politics: 42 } } });
  assert.equal(bad.isError, true);
  await client.close();
});

test("politics arithmetic: official votes, ParlGov positions, nothing imputed", () => {
  const pg = new Map<number, PartyEstimate>([
    [1, { id: 1, country: "XX", name: "A", position: 2, family: false }],
    [2, { id: 2, country: "XX", name: "B", position: 8, family: true }],
    [3, { id: 3, country: "XX", name: "C", position: 6, family: false }],
    [9, { id: 9, country: "YY", name: "Elsewhere", position: 5, family: false }],
  ]);
  const r = (votes: ElectionResult["votes"], valid = 100): ElectionResult => ({ place: "XX", election: "Test", date: "2026-01-01", url: "https://example.org", checked: "2026-11-05", valid, votes });
  const p = positionResult(r([{ name: "A", votes: 40, parlgov: [1] }, { name: "B", votes: 30, parlgov: [2] }, { name: "AC", votes: 10, parlgov: [1, 3] }, { name: "New", votes: 15 }]), pg);
  // (40*2 + 30*8 + 10*4) / 80, over the 80% with a position; the 15% without one and 5% unlisted stay in the denominator.
  assert.equal(p.position, 4.5);
  assert.equal(p.covered, 0.8);
  assert.deepEqual(p.parties.map((x) => [x.name, x.share, x.basis]), [["A", 40, "expert"], ["B", 30, "family"], ["New", 15, null], ["AC", 10, "members"]]);
  // Under 75% with a position: no figure, never a midpoint.
  assert.equal(positionResult(r([{ name: "A", votes: 40, parlgov: [1] }, { name: "New", votes: 60 }]), pg).position, null);
  assert.throws(() => positionResult(r([{ name: "X", votes: 50, parlgov: [9] }]), pg), /is in YY/);
  assert.throws(() => positionResult(r([{ name: "X", votes: 50, parlgov: [7] }]), pg), /no left-right figure/);
  assert.throws(() => positionResult(r([{ name: "A", votes: 900, parlgov: [1] }], 800), pg), /exceed valid/);
});
