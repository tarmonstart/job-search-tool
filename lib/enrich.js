"use strict";
// Turns a raw job from any source into a finished row: languages, tier,
// contacts found in the text, salary from the text when the site has no field.
// The full ad text is dropped afterwards so the cache stays small.
const { analyze, adLanguages, tierOf, LABEL } = require("./lang");
const { findEmails, findPhones } = require("./text");
const { parseSalary } = require("./salary");

function enrich(job) {
  const lines = job.lines || [];
  const text = [job.title, ...lines].join("\n");
  let adLangs = adLanguages(text);
  if ((job.textless || !adLangs.length) && job.adLangsHint && job.adLangsHint.length) adLangs = job.adLangsHint;
  const a = analyze(lines, { title: job.title });
  const { tier, flags } = tierOf(a, adLangs, { textless: job.textless, title: job.title });

  // Contacts written into the ad text itself.
  const emails = findEmails(text).filter((e) => e !== job.contactEmail);
  const phones = findPhones(text).filter((p) => p !== job.contactPhone);
  if (!job.contactEmail && emails.length) job.contactEmail = emails.shift();
  if (!job.contactPhone && phones.length) job.contactPhone = phones.shift();
  job.otherContacts = [...emails, ...phones].slice(0, 4).join(", ");

  if (job.salaryFrom == null && job.salaryTo == null) Object.assign(job, parseSalary(text));
  if (!job.remote) {
    if (/hybrid|hibrīd|гибрид|partly\s+remote|daļēji\s+attālinā/i.test(text)) job.remote = "Hybrid";
    else if (/fully\s+remote|100%\s+remote|remote\s+(work|position|job|role)|work\s+from\s+home|attālināt\S*\s+darb|darbs\s+no\s+mājām|удаленн/i.test(text)) job.remote = "Remote";
  }

  const out = { ...job };
  delete out.lines;
  delete out.adLangsHint;
  out.adLanguages = adLangs;
  out.english = LABEL[a.english];
  out.englishLevel = a.englishLevel;
  out.englishWorking = a.englishWorking;
  out.latvian = LABEL[a.latvian];
  out.russian = LABEL[a.russian];
  out.languageQuote = a.quote;
  out.tier = tier;
  out.flags = flags;
  // Left-out jobs only need enough to be recognised and merged next time;
  // this keeps state/cache.json small.
  if (tier === 0) {
    const keep = ["source", "id", "url", "title", "company", "location", "published", "tier", "adLanguages"];
    for (const k of Object.keys(out)) if (!keep.includes(k)) delete out[k];
  }
  return out;
}

module.exports = { enrich };
