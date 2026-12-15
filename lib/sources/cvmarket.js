"use strict";
// ---------------------------------------------------------------------------
// cvmarket.lv — HTML list pages (25 ads each, ?start=N), then each ad's
// schema.org JobPosting block, which carries the text, salary, deadline and
// the company's website. Contact people are rarely named here; e-mails and
// phone numbers written into the ad text are picked up by enrich().
// ---------------------------------------------------------------------------
const { getText, pool } = require("../http");
const { htmlToLines, clean, summarize } = require("../text");
const { enrich } = require("../enrich");

const BASE = "https://www.cvmarket.lv";

const CATS = [
  [/klientu\s+apkalpo/i, "Customer service"], [/informācijas\s+tehnolo|\bIT\b|programm/i, "IT"],
  [/pārdošan/i, "Sales"], [/loģistik|transport|noliktav/i, "Logistics / transport"],
  [/finans|grāmatved|ekonom/i, "Finance / accounting"], [/ražošan|rūpniec/i, "Production / manufacturing"],
  [/būvniec|nekustam/i, "Construction / real estate"], [/mārketing|reklām/i, "Marketing / advertising"],
  [/administr|birojs|sekretār/i, "Administration"], [/veselīb|medicīn|farmāc/i, "Health / pharmacy"],
  [/izglītīb|zinātn/i, "Education / science"], [/tūrism|viesnīc|ēdināšan|restorān/i, "Tourism / hotels / catering"],
  [/personāl|cilvēkresurs/i, "Human resources"], [/jurid|tiesību/i, "Legal"],
  [/tirdzniec|veikal/i, "Retail / trade"], [/inženier|tehnisk|mehānik|elektr/i, "Engineering"],
  [/valsts|pašvaldīb/i, "Public sector"], [/vadīb|menedžment/i, "Management"],
  [/apsardz|drošīb/i, "Security"], [/enerģēt/i, "Energy"], [/telekom/i, "Telecom"],
  [/lauksaimn|mežsaimn/i, "Agriculture / forestry"], [/kultūr|māksl|medij|dizain/i, "Culture / media / design"],
  [/bank|apdrošin/i, "Banking / insurance"], [/apkop|tīrīšan/i, "Cleaning / maintenance"],
];
const category = (lv) => {
  if (!lv) return "";
  if (Array.isArray(lv)) return [...new Set(lv.map(category).filter(Boolean))].join(", ");
  for (const [re, en] of CATS) if (re.test(lv)) return en;
  return String(lv);
};
const EMPLOYMENT = {
  FULL_TIME: "Full-time", PART_TIME: "Part-time", CONTRACTOR: "Contract", TEMPORARY: "Temporary",
  INTERN: "Internship", VOLUNTEER: "Volunteer", PER_DIEM: "Per day", OTHER: "Other",
};

function parseList(html) {
  const out = [];
  for (const m of html.matchAll(/href="(\/[a-z0-9-]+-(\d{6,}))"[^>]*class="[^"]*jobad-url/g)) out.push({ id: m[2], url: BASE + m[1] });
  return out;
}

function jobPosting(html) {
  let job = null, region = "";
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let d;
    try { d = JSON.parse(m[1]); } catch { continue; }
    const walk = (o) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (!o || typeof o !== "object") return;
      if (o["@type"] === "JobPosting") job = o;
      if (o["@type"] === "PostalAddress" && o.addressRegion && !region) region = o.addressRegion;
      if (o["@graph"]) walk(o["@graph"]);
    };
    walk(d);
  }
  return { job, region };
}

function parseAd(row, html) {
  const { job, region } = jobPosting(html);
  if (!job) throw new Error("no JobPosting on " + row.url);
  const lines = htmlToLines(job.description);
  const org = job.hiringOrganization || {};
  const sal = (job.baseSalary && job.baseSalary.value) || {};
  const gross = /Bruto/i.test(html.slice(0, 400000)) ? "Gross" : /Neto/i.test(html.slice(0, 400000)) ? "Net" : "";
  const slugRemote = /darbs-no-majam|attalinat|remote/i.test(row.url) ? "Remote" : "";
  return {
    source: "cvmarket.lv",
    id: row.id,
    url: row.url,
    title: clean(job.title),
    company: clean(org.name || ""),
    companyWebsite: typeof org.sameAs === "string" ? org.sameAs : (org.sameAs || [])[0] || "",
    companyRegNo: "",
    location: region,
    address: "",
    remote: slugRemote,
    workTime: [].concat(job.employmentType || []).map((e) => EMPLOYMENT[e] || e).join(", "),
    category: category(job.occupationalCategory),
    salaryFrom: sal.minValue ?? null,
    salaryTo: sal.maxValue && sal.maxValue !== sal.minValue ? sal.maxValue : null,
    salaryPeriod: /HOUR/i.test(sal.unitText || "") ? "hour" : "month",
    salaryGross: sal.minValue ? gross || "Gross" : "",
    published: (job.datePosted || "").slice(0, 10),
    deadline: (job.validThrough || "").slice(0, 10),
    lines,
    textless: lines.join(" ").length < 80,
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    applyMethod: job.directApply === "TRUE" ? "cvmarket.lv apply button" : "See ad",
    applyUrl: "",
    summary: summarize(lines.filter((l) => !/:$/.test(l))),
  };
}

async function collect({ cache, log }) {
  const rows = [];
  for (let start = 0; start < 6000; start += 25) {
    const html = await getText(`${BASE}/darba-piedavajumi?start=${start}`);
    const page = parseList(html);
    const before = rows.length;
    for (const r of page) if (!rows.some((x) => x.id === r.id)) rows.push(r);
    if (page.length < 25 || rows.length === before) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  log(`cvmarket.lv: ${rows.length} ads listed`);
  const jobs = [];
  const todo = [];
  for (const r of rows) {
    const hit = cache.get("cvmarket.lv:" + r.id, "1");
    if (hit) jobs.push(hit);
    else todo.push(r);
  }
  log(`cvmarket.lv: reading ${todo.length} new ads (${jobs.length} from cache)`);
  let failed = 0;
  await pool(
    todo,
    async (r) => {
      try {
        const job = enrich(parseAd(r, await getText(r.url)));
        cache.put("cvmarket.lv:" + r.id, "1", job);
        jobs.push(job);
      } catch {
        failed++;
      }
    },
    3,
    300,
    (done, total) => done % 300 === 0 && log(`  cvmarket.lv ${done}/${total}`)
  );
  if (failed) log(`cvmarket.lv: ${failed} ads could not be read`);
  return jobs;
}

module.exports = { collect, parseAd, parseList };
