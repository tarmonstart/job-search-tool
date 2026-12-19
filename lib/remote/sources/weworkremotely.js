"use strict";
// weworkremotely.com: one RSS feed per category. <region> says who may apply.
const { getText, sleep } = require("../../http");
const { htmlToLines, decode } = require("../../text");

const NAME = "weworkremotely.com";
const FEEDS = [
  "remote-full-stack-programming-jobs", "remote-back-end-programming-jobs", "remote-front-end-programming-jobs",
  "remote-customer-support-jobs", "remote-design-jobs", "remote-sales-and-marketing-jobs",
  "remote-devops-sysadmin-jobs", "remote-management-and-finance-jobs", "remote-product-jobs", "all-other-remote-jobs",
];
const tag = (s, t) => {
  const m = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(s);
  return m ? decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : "";
};

async function collect(log, { maxAgeDays }) {
  const out = [];
  const seen = new Set();
  const oldest = Date.now() - maxAgeDays * 864e5;
  let read = 0;
  for (const f of FEEDS) {
    let xml;
    try { xml = await getText(`https://weworkremotely.com/categories/${f}.rss`); }
    catch (e) { log(`  wwr ${f}: ${e.message}`); continue; }
    const items = xml.split("<item>").slice(1);
    read += items.length;
    for (const it of items) {
      const guid = tag(it, "guid");
      if (seen.has(guid)) continue;
      seen.add(guid);
      const pub = Date.parse(tag(it, "pubDate"));
      if (pub && pub < oldest) continue;
      const full = tag(it, "title");
      const i = full.indexOf(": ");
      out.push({
        source: NAME,
        sourceId: guid,
        url: guid,
        title: i > 0 ? full.slice(i + 2) : full,
        company: i > 0 ? full.slice(0, i) : "",
        region: tag(it, "region"),
        companyCountry: tag(it, "country").replace(/^\W+\s*/, ""),
        published: pub ? new Date(pub).toISOString().slice(0, 10) : "",
        deadline: Date.parse(tag(it, "expires_at")) ? new Date(Date.parse(tag(it, "expires_at"))).toISOString().slice(0, 10) : "",
        workTime: tag(it, "type"),
        salaryText: "",
        category: tag(it, "category"),
        lines: htmlToLines(tag(it, "description")),
      });
    }
    await sleep(500);
  }
  if (!read) throw new Error("no feed could be read");
  out.read = read;
  return out;
}

module.exports = { NAME, collect };
