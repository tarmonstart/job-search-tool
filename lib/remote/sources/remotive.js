"use strict";
// remotive.com: public API (it only shares a small, delayed part of its jobs).
const { getJSON } = require("../../http");
const { htmlToLines } = require("../../text");

const NAME = "remotive.com";

async function collect(log, { maxAgeDays }) {
  const d = await getJSON("https://remotive.com/api/remote-jobs");
  const jobs = d.jobs || [];
  const oldest = Date.now() - maxAgeDays * 864e5;
  const out = jobs.filter((j) => !j.publication_date || Date.parse(j.publication_date) >= oldest).map((j) => ({
    source: NAME,
    sourceId: String(j.id),
    url: j.url,
    title: j.title,
    company: j.company_name,
    region: j.candidate_required_location || "",
    published: (j.publication_date || "").slice(0, 10),
    workTime: (j.job_type || "").replace(/_/g, " "),
    salaryText: j.salary || "",
    category: j.category || "",
    lines: htmlToLines(j.description || ""),
  }));
  out.read = jobs.length;
  return out;
}

module.exports = { NAME, collect };
