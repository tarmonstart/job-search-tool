"use strict";
// himalayas.app: every job is remote. country=Latvia returns the jobs a person
// living in Latvia may take (no country limit, or Latvia in the allowed list).
const { getJSON, sleep } = require("../../http");
const { htmlToLines } = require("../../text");

const NAME = "himalayas.app";
const MAX_PAGES = 260;

async function collect(log, { maxAgeDays }) {
  const out = [];
  const oldest = Date.now() / 1000 - maxAgeDays * 864e2;
  let read = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    let d;
    try {
      d = await getJSON(`https://himalayas.app/jobs/api/search?country=Latvia&page=${page}`);
    } catch (e) {
      // Keep what was read; a partial list is better than none.
      if (out.length) { log(`  himalayas stopped at page ${page}: ${e.message}`); break; }
      throw e;
    }
    const jobs = d.jobs || [];
    read += jobs.length;
    for (const j of jobs) {
      if (j.pubDate && j.pubDate < oldest) continue;
      const salary = j.minSalary || j.maxSalary
        ? `${j.currency || ""} ${[j.minSalary, j.maxSalary].filter(Boolean).map((n) => Number(n).toLocaleString("en-US")).join("–")} /${j.salaryPeriod || "year"}`.trim()
        : "";
      out.push({
        source: NAME,
        sourceId: j.guid,
        url: j.applicationLink || j.guid,
        title: j.title,
        company: j.companyName,
        companyWebsite: j.companySlug ? `https://himalayas.app/companies/${j.companySlug}` : "",
        countries: j.locationRestrictions || [],
        timezones: j.timezoneRestrictions || [],
        published: j.pubDate ? new Date(j.pubDate * 1000).toISOString().slice(0, 10) : "",
        deadline: j.expiryDate ? new Date(j.expiryDate * 1000).toISOString().slice(0, 10) : "",
        workTime: j.employmentType || "",
        salaryText: salary,
        category: (j.parentCategories || [])[0] || "",
        lines: htmlToLines(j.description || j.excerpt || ""),
      });
    }
    if (page % 20 === 0) log(`  himalayas page ${page}: ${read} read, ${out.length} recent`);
    if (!jobs.length || read >= (d.totalCount || 0)) break;
    await sleep(400);
  }
  out.read = read;
  return out;
}

module.exports = { NAME, collect };
