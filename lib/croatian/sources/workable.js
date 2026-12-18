"use strict";
// jobs.workable.com — the public job search across every company that uses Workable.
const { getJSON, sleep } = require("../../http");
const { htmlToLines } = require("../../text");

const NAME = "workable.com";

async function collect(log) {
  const out = [];
  let token = "";
  for (let page = 1; page <= 15; page++) {
    let d;
    try {
      d = await getJSON(`https://jobs.workable.com/api/v1/jobs?query=croatian${token ? "&pageToken=" + encodeURIComponent(token) : ""}`);
    } catch (e) {
      // Workable rate-limits quickly: keep what we have rather than lose the run.
      if (out.length) { log(`  workable stopped at page ${page}: ${e.message}`); break; }
      throw e;
    }
    for (const j of d.jobs || []) {
      const co = j.company || {};
      const loc = j.location || {};
      out.push({
        source: NAME,
        sourceId: j.id,
        url: j.url,
        title: j.title,
        company: co.title || "",
        companyWebsite: co.website || "",
        // "TELECOMMUTE" is Workable's word for remote; the rest are places.
        countries: (j.locations || []).filter((l) => l !== "TELECOMMUTE").map((l) => l.split(",").pop().trim()),
        location: [loc.city, loc.countryName].filter(Boolean).join(", "),
        workplace: j.workplace === "on_site" ? "on-site" : j.workplace || "",
        published: (j.created || "").slice(0, 10),
        workTime: j.employmentType || "",
        lines: htmlToLines([j.description, j.requirementsSection, j.benefitsSection].filter(Boolean).join("\n")),
        adLang: j.language || "en", // Workable leaves it empty for English ads
      });
    }
    log(`  workable page ${page}: ${(d.jobs || []).length} (of ${d.totalSize})`);
    token = d.nextPageToken;
    if (!token || !(d.jobs || []).length) break;
    await sleep(4000);
  }
  return out;
}

module.exports = { NAME, collect };
