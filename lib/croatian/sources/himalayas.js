"use strict";
// himalayas.app — a large remote-job board with a public search API.
// locationRestrictions lists the countries a worker may live in (empty = anywhere).
const { getJSON, sleep } = require("../../http");
const { htmlToLines } = require("../../text");

const NAME = "himalayas.app";

async function collect(log) {
  const out = [];
  for (let page = 1; page <= 20; page++) {
    const d = await getJSON(`https://himalayas.app/jobs/api/search?q=croatian&page=${page}`);
    const jobs = d.jobs || [];
    for (const j of jobs) {
      const salary = j.minSalary || j.maxSalary
        ? `${j.currency || ""} ${[j.minSalary, j.maxSalary].filter(Boolean).map((n) => n.toLocaleString("en-US")).join("–")} /${j.salaryPeriod || "year"}`.trim()
        : "";
      out.push({
        source: NAME,
        sourceId: j.guid,
        url: j.applicationLink || j.guid,
        title: j.title,
        company: j.companyName,
        companyWebsite: j.companySlug ? `https://himalayas.app/companies/${j.companySlug}` : "",
        countries: j.locationRestrictions || [],
        workplace: "remote", // everything on Himalayas is listed as remote; the text decides
        published: j.pubDate ? new Date(j.pubDate * 1000).toISOString().slice(0, 10) : "",
        deadline: j.expiryDate ? new Date(j.expiryDate * 1000).toISOString().slice(0, 10) : "",
        workTime: j.employmentType || "",
        salaryText: salary,
        category: (j.parentCategories || [])[0] || "",
        lines: htmlToLines(j.description || j.excerpt || ""),
        adLang: "en",
      });
    }
    log(`  himalayas page ${page}: ${jobs.length}`);
    if (!jobs.length || out.length >= (d.totalCount || 0)) break;
    await sleep(500);
  }
  return out;
}

module.exports = { NAME, collect };
