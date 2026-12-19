"use strict";
// remoteok.com: one public JSON feed of the newest jobs. `location` says who may apply.
const { getJSON } = require("../../http");
const { htmlToLines } = require("../../text");

const NAME = "remoteok.com";

async function collect(log, { maxAgeDays }) {
  const d = await getJSON("https://remoteok.com/api");
  const jobs = d.filter((j) => j && j.id && j.position);
  const oldest = Date.now() - maxAgeDays * 864e5;
  const out = jobs.filter((j) => !j.date || Date.parse(j.date) >= oldest).map((j) => ({
    source: NAME,
    sourceId: String(j.id),
    url: j.url,
    title: j.position,
    company: j.company,
    region: j.location || "",
    published: (j.date || "").slice(0, 10),
    workTime: "",
    salaryText: +j.salary_max ? `USD ${(+j.salary_min).toLocaleString("en-US")}–${(+j.salary_max).toLocaleString("en-US")} /year` : "",
    category: (j.tags || [])[0] || "",
    lines: htmlToLines(j.description || ""),
  }));
  out.read = jobs.length;
  return out;
}

module.exports = { NAME, collect };
