#!/usr/bin/env node
"use strict";
// Croatian-speaker jobs: remote jobs you can do from Latvia, and jobs abroad
// that need Croatian (+ English) and help you move. Strictly filtered; see
// lib/croatian/classify.js. Writes out/croatian.json for the Google Sheet.
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");
const { classify } = require("./lib/croatian/classify");
const { categorize } = require("./lib/category");
const { normKey, findEmails, summarize } = require("./lib/text");

const SOURCES = ["himalayas", "workable", "eures", "mojposao"].map((n) => require("./lib/croatian/sources/" + n));
const OUT = path.join(__dirname, "out", "croatian.json");
const log = (...a) => console.log(...a);

// One job posted per country ("… - Work in Sofia" ×6) is still one job.
// Jobs abroad are matched by title and place, because recruiters re-post the
// same Sofia or Athens job under several agency names.
function dedupeKey(j, c) {
  const title = j.title.replace(/\s*[-–|(].*?(work (in|from)|remote|relocation).*$/i, "").replace(/\(.*?\)/g, "");
  return c.track === "hr2" ? normKey(title) + "|" + normKey(c.workFrom) : normKey(j.company) + "|" + normKey(title);
}

function toRow(j, c) {
  const text = (j.lines || []).join("\n");
  const emails = findEmails(text);
  return {
    id: "hr" + crypto.createHash("sha1").update(j.source + "|" + j.sourceId).digest("hex").slice(0, 8),
    tier: c.track,
    title: j.title,
    company: j.company || "(not named)",
    category: categorize(j.title, j.category),
    // Abroad: where the job is (Workable lists the countries it hires from instead).
    location: c.track === "hr2" ? c.workFrom.replace(/\s*\(.*\)$/, "") : j.location || (j.countries || []).join(", "),
    remote: j.workplace === "remote" && c.track === "hr1" ? "Remote" : c.track === "hr2" ? "On-site abroad" : j.workplace,
    workFrom: c.workFrom,
    workTime: j.workTime || "",
    salaryText: j.salaryText || "",
    salaryFrom: null,
    salaryTo: null,
    published: j.published || "",
    deadline: j.deadline || "",
    croatian: c.croatian,
    english: c.english,
    englishLevel: "",
    latvian: "",
    russian: "",
    languageQuote: c.languageQuote,
    adLanguages: j.adLang || "",
    flags: c.flags.join("; "),
    contactName: "",
    contactRole: /recruit|staffing|talent|consultancy|aethercore|apply2day|jooble|patrique|speakit|cross border/i.test(j.company) ? "Recruitment agency" : "",
    contactEmail: emails[0] || "",
    contactPhone: "",
    contactSource: emails.length ? "Ad" : "",
    otherContacts: emails.slice(1, 4).join(", "),
    applyMethod: "Apply on " + j.source,
    applyUrl: j.url,
    url: j.url,
    alsoOn: [],
    adsCount: 1,
    source: j.source,
    companyWebsite: j.companyWebsite || "",
    summary: summarize(j.lines || []),
  };
}

async function main() {
  const t0 = Date.now();
  const sources = {};
  const raw = [];
  for (const s of SOURCES) {
    try {
      const jobs = await s.collect(log);
      sources[s.NAME] = { ok: true, ads: jobs.read || jobs.length, kept: 0 };
      raw.push(...jobs);
    } catch (e) {
      log(`! ${s.NAME} failed: ${e.message}`);
      sources[s.NAME] = { ok: false, ads: 0, kept: 0, error: e.message };
    }
  }

  const reasons = {};
  const kept = new Map();
  for (const j of raw) {
    const c = classify(j);
    if (!c.keep) { reasons[c.reason] = (reasons[c.reason] || 0) + 1; continue; }
    // Agencies leave "evergreen" ads up for years: say so.
    const age = j.published ? (Date.now() - Date.parse(j.published)) / 864e5 : 0;
    if (age > 90) c.flags.push(`First posted ${Math.round(age / 30)} months ago: check it is still open`);
    const row = toRow(j, c);
    const k = dedupeKey(j, c);
    const prev = kept.get(k);
    if (prev) {
      prev.adsCount++;
      if (row.url !== prev.url && prev.alsoOn.length < 5) prev.alsoOn.push(row.url);
      // "Hiring from" lists add up across the country duplicates.
      if (prev.tier === "hr1" && row.location && !prev.location.includes(row.location)) prev.location = (prev.location + ", " + row.location).slice(0, 200);
      continue;
    }
    kept.set(k, row);
    sources[j.source].kept++;
  }
  const jobs = [...kept.values()].sort((a, b) => a.tier.localeCompare(b.tier) || b.published.localeCompare(a.published));
  const counts = {
    read: raw.length,
    hr1: jobs.filter((j) => j.tier === "hr1").length,
    hr2: jobs.filter((j) => j.tier === "hr2").length,
    dropped: reasons,
  };
  const payload = { generatedAt: new Date().toISOString(), sources, counts, jobs };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 1));
  log(`\n${raw.length} ads read → ${counts.hr1} work-from-Latvia, ${counts.hr2} move-abroad, in ${Math.round((Date.now() - t0) / 1000)}s`);
  log("Dropped:", reasons);
  if (Object.values(sources).every((s) => !s.ok)) process.exitCode = 1;
}

main();
