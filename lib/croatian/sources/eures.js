"use strict";
// EURES (europa.eu) — the EU's public employment portal. Its search can ask
// for vacancies that list Croatian as a required language.
const { sleep } = require("../../http");
const { htmlToLines } = require("../../text");
const crypto = require("crypto");

const NAME = "eures (europa.eu)";
const API = "https://europa.eu/eures/api/jv-searchengine/public/jv-search/search";
const COUNTRY = { AT: "Austria", BE: "Belgium", BG: "Bulgaria", HR: "Croatia", CY: "Cyprus", CZ: "Czechia", DK: "Denmark", EE: "Estonia", FI: "Finland", FR: "France", DE: "Germany", GR: "Greece", EL: "Greece", HU: "Hungary", IS: "Iceland", IE: "Ireland", IT: "Italy", LV: "Latvia", LI: "Liechtenstein", LT: "Lithuania", LU: "Luxembourg", MT: "Malta", NL: "Netherlands", NO: "Norway", PL: "Poland", PT: "Portugal", RO: "Romania", SK: "Slovakia", SI: "Slovenia", ES: "Spain", SE: "Sweden", CH: "Switzerland" };

function body(page) {
  return {
    resultsPerPage: 50, page, sortSearch: "MOST_RECENT", keywords: [], publicationPeriod: null,
    occupationUris: [], skillUris: [], requiredExperienceCodes: [], positionScheduleCodes: [], sectorCodes: [],
    educationAndQualificationLevelCodes: [], positionOfferingCodes: [], locationCodes: [], euresFlagCodes: [],
    otherBenefitsCodes: [], requiredLanguages: [{ isoCode: "hr", level: "C2" }], minNumberPost: null,
    sessionId: crypto.randomUUID(),
  };
}

// The search answers 400 to a "cold" visitor now and then: open the portal
// page first for its cookie, and retry.
async function search(page, cookie) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json", Accept: "application/json", Cookie: cookie,
        Origin: "https://europa.eu", Referer: "https://europa.eu/eures/portal/jv-se/search?lang=en",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      },
      body: JSON.stringify(body(page)),
    });
    if (r.ok) return r.json();
    if (i === 3) throw new Error("EURES answered " + r.status);
    await sleep(3000 * (i + 1));
  }
}

async function collect(log) {
  const out = [];
  const home = await fetch("https://europa.eu/eures/portal/jv-se/home?lang=en", { headers: { "User-Agent": "Mozilla/5.0" } });
  const cookie = (home.headers.getSetCookie ? home.headers.getSetCookie() : []).map((c) => c.split(";")[0]).join("; ");
  for (let page = 1; page <= 6; page++) {
    const d = await search(page, cookie);
    for (const j of d.jvs || []) {
      const countries = Object.keys(j.locationMap || {}).map((c) => COUNTRY[c] || c);
      const tr = (j.translations || {})[(j.availableLanguages || [])[0]] || {};
      out.push({
        source: NAME,
        sourceId: j.id,
        url: `https://europa.eu/eures/portal/jv-se/jv-details/${encodeURIComponent(j.id)}?lang=en`,
        title: j.title,
        company: (j.employer && j.employer.name) || "",
        companyWebsite: (j.employer && j.employer.website) || "",
        countries,
        location: countries.join(", "),
        workplace: "on-site",
        // The search itself asked for Croatian as a required language.
        languages: [{ lang: "Croatian", level: "Required (EURES)" }],
        published: j.creationDate ? new Date(j.creationDate).toISOString().slice(0, 10) : "",
        workTime: (j.positionScheduleCodes || []).join(", "),
        lines: htmlToLines(tr.description || j.description || ""),
        adLang: (j.availableLanguages || [])[0] || "",
      });
    }
    log(`  eures page ${page}: ${(d.jvs || []).length} (of ${d.numberRecords})`);
    if (!(d.jvs || []).length || page * 50 >= (d.numberRecords || 0)) break;
  }
  return out;
}

module.exports = { NAME, collect };
