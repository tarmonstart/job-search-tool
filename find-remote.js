#!/usr/bin/env node
"use strict";
// Fully remote jobs a person in Latvia can do: no country limit, or Europe /
// the EU / Latvia allowed, in English. Strictly filtered (lib/remote/classify.js).
// Writes out/remote.json for the Google Sheet.
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");
const { classify } = require("./lib/remote/classify");
const { categorize } = require("./lib/category");
const { normKey, findEmails, summarize } = require("./lib/text");

const MAX_AGE_DAYS = 30;
const SOURCES = ["himalayas", "weworkremotely", "remoteok", "remotive"].map((n) => require("./lib/remote/sources/" + n));
const OUT = path.join(__dirname, "out", "remote.json");
const log = (...a) => console.log(...a);
const AGENCY = /recruit|staffing|talent|consultancy|headhunt|jooble|outsourc/i;

function toRow(j, c) {
  const text = (j.lines || []).join("\n");
  const emails = findEmails(text).filter((e) => !/noreply|no-reply|example\.|privacy|gdpr|legal@|security@/i.test(e));
  return {
    id: "rw" + crypto.createHash("sha1").update(j.source + "|" + j.sourceId).digest("hex").slice(0, 8),
    tier: "rw",
    title: j.title,
    company: j.company || "(not named)",
    category: categorize(j.title, j.category),
    location: c.workFrom,
    remote: "Remote",
    workFrom: c.workFrom,
    workTime: j.workTime || "",
    salaryText: j.salaryText || "",
    salaryFrom: null,
    salaryTo: null,
    published: j.published || "",
    deadline: j.deadline || "",
    english: c.english,
    englishLevel: c.englishLevel,
    latvian: "",
    russian: "",
    croatian: "",
    languageQuote: c.languageQuote,
    adLanguages: "en",
    flags: c.flags.join("; "),
    contactName: "",
    contactRole: AGENCY.test(j.company || "") ? "Recruitment agency" : "",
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
      const jobs = await s.collect(log, { maxAgeDays: MAX_AGE_DAYS });
      sources[s.NAME] = { ok: true, ads: jobs.read || jobs.length, recent: jobs.length, kept: 0 };
      raw.push(...jobs);
      log(`${s.NAME}: ${jobs.read || jobs.length} read, ${jobs.length} from the last ${MAX_AGE_DAYS} days`);
    } catch (e) {
      log(`! ${s.NAME} failed: ${e.message}`);
      sources[s.NAME] = { ok: false, ads: 0, kept: 0, error: e.message };
    }
  }

  const reasons = {};
  const kept = new Map();
  for (const j of raw) {
    const c = classify(j, MAX_AGE_DAYS);
    if (!c.keep) { reasons[c.reason] = (reasons[c.reason] || 0) + 1; continue; }
    const row = toRow(j, c);
    // The same job on two boards is one row.
    const k = normKey(j.company) + "|" + normKey(j.title.replace(/\(.*?\)/g, ""));
    const prev = kept.get(k);
    if (prev) {
      prev.adsCount++;
      if (row.url !== prev.url && prev.alsoOn.length < 5) prev.alsoOn.push(row.url);
      continue;
    }
    kept.set(k, row);
    sources[j.source].kept++;
  }
  const jobs = [...kept.values()].sort((a, b) => b.published.localeCompare(a.published));
  const counts = { read: raw.length, rw: jobs.length, dropped: reasons, maxAgeDays: MAX_AGE_DAYS };
  const payload = { generatedAt: new Date().toISOString(), sources, counts, jobs };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(payload));
  log(`\n${raw.length} recent remote ads → ${jobs.length} kept, in ${Math.round((Date.now() - t0) / 1000)}s`);
  log("Dropped:", reasons);
  if (Object.values(sources).every((s) => !s.ok)) process.exitCode = 1;
}

main();
