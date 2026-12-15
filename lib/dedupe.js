"use strict";
// The same vacancy is often on cv.lv AND cvmarket.lv (and sometimes ss.lv),
// and big employers post one ad per shop. Jobs with the same company and the
// same title become one row; the other copies are kept as links.
const crypto = require("crypto");
const { normKey } = require("./text");

const RANK = { "cv.lv": 0, "cvmarket.lv": 1, "ss.lv": 2 };

function richness(j) {
  return (j.contactEmail ? 4 : 0) + (j.contactName ? 2 : 0) + (j.contactPhone ? 1 : 0) +
    (j.salaryFrom != null ? 1 : 0) + (j.textless ? -5 : 0) - RANK[j.source] * 0.5;
}

function dedupe(jobs) {
  const groups = new Map();
  for (const j of jobs) {
    const key = normKey(j.company) + "|" + normKey(j.title);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(j);
  }
  const out = [];
  for (const [key, group] of groups) {
    // An English-friendly copy always beats a left-out one (left-out copies
    // are stored without their details), then the copy with most contact info.
    group.sort((a, b) => (b.tier > 0) - (a.tier > 0) || richness(b) - richness(a));
    const best = { ...group[0] };
    best.key = key;
    best.id = crypto.createHash("sha1").update(key).digest("hex").slice(0, 10);
    best.alsoOn = [...new Set(group.slice(1).map((g) => g.url))].filter((u) => u !== best.url);
    best.sources = [...new Set(group.map((g) => g.source))];
    best.adsCount = group.length;
    // Fill gaps from the other copies.
    for (const g of group.slice(1)) {
      if (!g.tier) continue;
      for (const f of ["contactName", "contactEmail", "contactPhone", "companyWebsite", "deadline", "remote", "category"]) {
        if (!best[f] && g[f]) best[f] = g[f];
      }
      if (best.salaryFrom == null && g.salaryFrom != null) {
        Object.assign(best, { salaryFrom: g.salaryFrom, salaryTo: g.salaryTo, salaryPeriod: g.salaryPeriod, salaryGross: g.salaryGross });
      }
    }
    const locs = [...new Set(group.map((g) => g.location).filter(Boolean))];
    if (locs.length > 1) best.location = locs.length > 4 ? `${locs.slice(0, 4).join("; ")} +${locs.length - 4} more` : locs.join("; ");
    best.published = group.map((g) => g.published).filter(Boolean).sort()[0] || "";
    out.push(best);
  }
  return out;
}

module.exports = { dedupe };
