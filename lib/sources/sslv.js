"use strict";
// ---------------------------------------------------------------------------
// ss.lv — "Vakances (Vajadzīgi darbinieki)": HTML list pages, then each ad.
// Mostly Latvian/Russian-language ads, but English-speaking employers post
// here too. Phone numbers are hidden behind a click on purpose; we respect
// that and link to the ad instead.
// ---------------------------------------------------------------------------
const { getText, pool } = require("../http");
const { htmlToLines, clean, summarize } = require("../text");
const { enrich } = require("../enrich");

const BASE = "https://www.ss.lv";
const LIST = BASE + "/lv/work/are-required/";
const MAX_PAGES = 200;

function parseList(html) {
  const rows = [];
  const re = /<tr id="tr_(\d+)"[\s\S]*?<\/tr>/g;
  let m;
  while ((m = re.exec(html))) {
    const row = m[0];
    const link = /href="(\/msg\/lv\/work\/are-required\/([^/]+)\/([a-z0-9]+)\.html)"/.exec(row);
    if (!link) continue;
    rows.push({ id: link[3], url: BASE + link[1], slug: link[2], listId: m[1] });
  }
  return rows;
}

function lastPage(html) {
  let max = 1;
  for (const m of html.matchAll(/\/page(\d+)\.html/g)) max = Math.max(max, +m[1]);
  return Math.min(max, MAX_PAGES);
}

const humanize = (slug) =>
  slug.replace(/-+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

function parseAd(row, html) {
  const opts = {};
  const re = /class="ads_opt_name[^"]*"[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*class="ads_opt"[^>]*>([\s\S]*?)<\/td>/g;
  let m;
  while ((m = re.exec(html))) opts[clean(m[1].replace(/<[^>]+>/g, "")).replace(/:$/, "")] = clean(m[2].replace(/<[^>]+>/g, " "));
  const body = /<div id="msg_div_msg">([\s\S]*?)<table[^>]*class="options_list"/.exec(html);
  const lines = htmlToLines(body ? body[1] : "");
  const date = /Datums:\s*(\d{2})\.(\d{2})\.(\d{4})/.exec(html);
  const profession = opts["Profesija"] || "";
  const first = (lines[0] || "").split(/(?<=[.!?])\s/)[0].slice(0, 90);
  const company = opts["Kompānijas nosaukums"] || opts["Uzņēmums"] || "";
  return {
    source: "ss.lv",
    id: row.id,
    url: row.url,
    title: profession ? profession + (first && !first.toLowerCase().includes(profession.toLowerCase()) ? " — " + first : "") : first,
    company: company ? company.replace(/^sia\b/i, "SIA") : "(not named on ss.lv)",
    companyWebsite: "",
    companyRegNo: opts["Reģistrācijas numurs"] || "",
    location: opts["Atrašanās vieta"] || opts["Pilsēta, rajons"] || "",
    address: opts["Adrese, iela"] || opts["Iela"] || "",
    remote: "",
    workTime: [opts["Darba dienas"], opts["Darba laiks"]].filter(Boolean).join(", "),
    category: humanize(row.slug),
    salaryFrom: null,
    salaryTo: null,
    published: date ? `${date[3]}-${date[2]}-${date[1]}` : "",
    deadline: "",
    lines,
    textless: false,
    contactName: "",
    contactEmail: "",
    contactPhone: "",
    applyMethod: "Phone on the ss.lv ad (tap “Parādīt tālruni”)",
    applyUrl: "",
    summary: summarize(lines),
  };
}

async function collect({ cache, log }) {
  const first = await getText(LIST);
  const pages = lastPage(first);
  const urls = [];
  for (let p = 2; p <= pages; p++) urls.push(`${LIST}page${p}.html`);
  const rows = parseList(first);
  await pool(urls, async (u) => rows.push(...parseList(await getText(u))), 3, 300);
  // The same ad can appear twice when it is bumped mid-crawl.
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  log(`ss.lv: ${unique.length} ads listed on ${pages} pages`);

  const jobs = [];
  const todo = [];
  for (const r of unique) {
    const hit = cache.get("ss.lv:" + r.id, "1");
    if (hit) jobs.push(hit);
    else todo.push(r);
  }
  log(`ss.lv: reading ${todo.length} new ads (${jobs.length} from cache)`);
  let failed = 0;
  await pool(
    todo,
    async (r) => {
      try {
        const job = enrich(parseAd(r, await getText(r.url)));
        cache.put("ss.lv:" + r.id, "1", job);
        jobs.push(job);
      } catch {
        failed++;
      }
    },
    3,
    350,
    (done, total) => done % 300 === 0 && log(`  ss.lv ${done}/${total}`)
  );
  if (failed) log(`ss.lv: ${failed} ads could not be read`);
  return jobs;
}

module.exports = { collect, parseAd, parseList };
