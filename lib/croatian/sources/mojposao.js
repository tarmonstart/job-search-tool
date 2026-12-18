"use strict";
// mojposao.hr — Croatia's largest job site (formerly moj-posao.net). Its own
// API gives each job's work type (on-site / hybrid / remote) and languages.
// Only remote jobs can be done from abroad, so only those are kept.
const fs = require("fs");
const path = require("path");
const { getJSON, pool } = require("../../http");
const { htmlToLines } = require("../../text");

const NAME = "mojposao.hr";
const API = "https://mojposao.hr/api/proxy";
// English, so languages come back as "English", "German" (not "Engleski").
const H = { headers: { "x-app": "mojposao.hr", "Accept-Language": "en" } };

// Each job's work type needs its own request, so the answer is cached: later
// runs only read jobs they have not seen yet. 0 = not remote.
const CACHE = path.join(__dirname, "..", "..", "..", "state", "mojposao.json");
const loadCache = () => { try { return JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch { return {}; } };
const saveCache = (c) => { fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(c)); };

function toJob(d) {
  const org = d.organization || {};
  const sal = d.salary && (d.salary.from || d.salary.to)
    ? `€${[d.salary.from, d.salary.to].filter(Boolean).join("–")} /month${d.salary.tax ? " " + String(d.salary.tax).toLowerCase() : ""}`
    : "";
  return {
    source: NAME,
    sourceId: d.id,
    url: `https://mojposao.hr/posao/${d.id}/${d.slug}`,
    title: d.title,
    company: org.name || (d.employer && d.employer.name) || "",
    companyWebsite: org.web || "",
    countries: [],
    location: (d.location && d.location.summary) || "",
    workplace: "remote",
    published: (d.publishedAt || "").slice(0, 10),
    deadline: (d.endsAt || "").slice(0, 10),
    workTime: (d.employmentTypes || []).join(", "),
    salaryText: sal,
    category: (d.rootPosition && d.rootPosition.name) || "",
    languages: (d.languages || []).map((l) => ({ lang: l.id, level: l.level })),
    lines: htmlToLines([d.description, d.requirements, d.benefits, d.html].filter(Boolean).join("\n")),
    adLang: "hr",
  };
}

async function collect(log) {
  const ids = new Set();
  for (let page = 1; page <= 40; page++) {
    const d = await getJSON(`${API}/jobs/search?page=${page}`, H);
    for (const g of d.items || []) for (const j of g.jobs || []) ids.add(j.id);
    if (page >= (d.totalPages || 0)) break;
  }
  const cache = loadCache();
  const todo = [...ids].filter((id) => !(id in cache));
  log(`  mojposao: ${ids.size} jobs listed, ${todo.length} new to read`);
  const fresh = await pool(todo, (id) => getJSON(`${API}/jobs/${id}`, H).then((d) => d.data || d), 4, 150);
  for (const d of fresh) if (d && d.id) cache[d.id] = (d.workTypes || []).includes("remote") ? toJob(d) : 0;
  const known = {};
  for (const id of ids) if (id in cache) known[id] = cache[id];
  saveCache(known);
  const out = Object.values(known).filter(Boolean);
  log(`  mojposao: ${Object.keys(known).length} known, ${out.length} remote`);
  out.read = ids.size;
  return out;
}

module.exports = { NAME, collect };
