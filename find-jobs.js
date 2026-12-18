#!/usr/bin/env node
"use strict";
// ---------------------------------------------------------------------------
// Latvian job finder: reads every public job ad on cv.lv, cvmarket.lv and
// ss.lv, works out which languages each job needs, merges duplicates and
// writes out/jobs.json — the file the Google Sheet pulls in (see sheet/).
//
//   node find-jobs.js                 full run
//   node find-jobs.js --only=cv.lv    one source (for testing)
// ---------------------------------------------------------------------------
const fs = require("fs");
const path = require("path");
const cacheMod = require("./lib/cache");
const { dedupe } = require("./lib/dedupe");
const companies = require("./lib/companies");
const { categorize, CATEGORIES } = require("./lib/category");

const SOURCES = {
  "cv.lv": require("./lib/sources/cvlv"),
  "cvmarket.lv": require("./lib/sources/cvmarket"),
  "ss.lv": require("./lib/sources/sslv"),
};

const OUT = path.join(__dirname, "out");
const started = Date.now();
const log = (msg) => console.log(`[${((Date.now() - started) / 1000).toFixed(0).padStart(4)}s] ${msg}`);

async function main() {
  const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7);
  const cache = cacheMod.open();
  const all = [];
  const sourceStats = {};
  const failed = [];
  for (const [name, src] of Object.entries(SOURCES)) {
    if (only && only !== name) continue;
    try {
      const jobs = await src.collect({ cache, log });
      all.push(...jobs);
      sourceStats[name] = { ads: jobs.length, ok: true };
    } catch (e) {
      log(`${name} FAILED: ${e.message}`);
      sourceStats[name] = { ads: 0, ok: false, error: e.message };
      failed.push(name);
    }
  }
  cache.save(failed);

  const merged = dedupe(all);
  const wanted = merged.filter((j) => j.tier > 0);
  const companyList = await companies.build(wanted, log);

  const counts = { all: merged.length, tier1: 0, tier2: 0, tier3: 0, excluded: 0 };
  for (const j of merged) {
    if (j.tier === 1) counts.tier1++;
    else if (j.tier === 2) counts.tier2++;
    else if (j.tier === 3) counts.tier3++;
    else counts.excluded++;
  }
  for (const [name, s] of Object.entries(sourceStats)) {
    s.english = wanted.filter((j) => j.sources.includes(name)).length;
  }

  wanted.sort((a, b) => a.tier - b.tier || (b.published || "").localeCompare(a.published || ""));
  const payload = {
    generatedAt: new Date().toISOString(),
    categories: CATEGORIES,
    sources: sourceStats,
    counts,
    jobs: wanted.map(row),
    companies: companyList,
  };
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, "jobs.json"), JSON.stringify(payload));
  fs.writeFileSync(path.join(OUT, "jobs.csv"), toCsv(payload.jobs));
  log(
    `done: ${merged.length} jobs after merging duplicates → English only ${counts.tier1} · ` +
      `Latvian a plus ${counts.tier2} · Latvian required ${counts.tier3} · left out ${counts.excluded}`
  );
  if (failed.length === Object.keys(SOURCES).length) process.exitCode = 1;
}

// Only what the sheet shows, in a stable shape.
function row(j) {
  return {
    id: j.id,
    tier: j.tier,
    title: j.title,
    company: j.company,
    companyKey: require("./lib/text").normKey(j.company),
    category: categorize(j.title, j.category),
    location: j.location || "",
    address: j.address || "",
    remote: j.remote || "",
    workTime: j.workTime || "",
    salaryFrom: j.salaryFrom ?? null,
    salaryTo: j.salaryTo ?? null,
    salaryPeriod: j.salaryFrom != null || j.salaryTo != null ? j.salaryPeriod || "month" : "",
    salaryGross: j.salaryGross || "",
    published: j.published || "",
    deadline: j.deadline || "",
    english: j.english,
    englishLevel: j.englishLevel || "",
    englishWorking: !!j.englishWorking,
    latvian: j.latvian,
    russian: j.russian,
    languageQuote: j.languageQuote || "",
    adLanguages: (j.adLanguages || []).join("+"),
    flags: (j.flags || []).join("; "),
    contactName: j.contactName || "",
    contactRole: j.contactRole || "",
    contactEmail: j.contactEmail || "",
    contactPhone: j.contactPhone || "",
    contactSource: j.contactSource || "",
    otherContacts: j.otherContacts || "",
    applyMethod: j.applyMethod || "",
    applyUrl: j.applyUrl || "",
    url: j.url,
    alsoOn: j.alsoOn || [],
    adsCount: j.adsCount || 1,
    source: j.source,
    companyWebsite: j.companyWebsite || "",
    summary: j.summary || "",
  };
}

function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v) => {
    const s = Array.isArray(v) ? v.join(" ") : v == null ? "" : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
