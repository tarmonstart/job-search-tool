"use strict";
// ---------------------------------------------------------------------------
// Company contacts. For each employer with English-friendly jobs, collect the
// people and addresses named in its ads; when an employer's ads name nobody,
// look at its own website (home page + one contact/careers page) for a public
// HR or general e-mail. Results are cached in state/companies.json for 30
// days, and only a limited number of new sites are visited per run.
// ---------------------------------------------------------------------------
const fs = require("fs");
const path = require("path");
const { getText, pool } = require("./http");
const { findEmails, findPhones, normKey } = require("./text");

const FILE = path.join(__dirname, "..", "state", "companies.json");
const MAX_LOOKUPS = 80;
const TTL_DAYS = 30;

const AGENCIES = /\b(biuro|workingday|fontes|alexander\s+group|cv\s+online|manpower|adecco|randstad|hays|amrop|grafton|personāla\s+atlas|recruit|staffing|hr\s+(partners|consulting)|darba\s+spēka|wellmax|my\s+lead|headhunt|talent\s+(partners|hub)|people\s+(partner|group)|executive\s+search)\b/i;
const HR_MAILBOX = /^(hr|karjera|career|careers|jobs|job|darbs|cv|personals?|personāls|recruit\w*|talent|hiring|vakances|people|work)\b/;
const GENERAL_MAILBOX = /^(info|office|birojs|hello|contact|kontakti|sekretariats|pasts|mail)\b/;

function contactRole(job) {
  if (AGENCIES.test(job.company)) return "Recruitment agency";
  const local = (job.contactEmail || "").split("@")[0];
  if (HR_MAILBOX.test(local)) return "HR mailbox";
  if (GENERAL_MAILBOX.test(local)) return "General mailbox";
  if (job.contactName) return "Named in the ad";
  return "";
}

function load() {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; }
}

function site(url) {
  try {
    const u = new URL(/^https?:/i.test(url) ? url : "https://" + url);
    if (/cv\.lv|cvmarket|ss\.lv|facebook|linkedin|instagram/.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}

// Pick the most useful address on a page: HR first, then general, then any on
// the company's own domain.
// Mailboxes that are no use for a job application: whistleblowing, investor
// relations, privacy, sales/support desks, invoices, and foreign branches.
const NOT_FOR_JOBS = /^(trauksm\w*|whistle\w*|ziņo\w*|ir|investor\w*|privacy|gdpr|dpo|datu\w*|data\w*|abuse|no-?reply|press|media|pr|invoice\w*|rekin\w*|rēķin\w*|accounting|gramatvedib\w*|sales|pardosan\w*|orders?|pasutijum\w*|support|help|serviss|service|webmaster|admin|usa|us|polska|poland|lt|lithuania|ee|estonia|de|germany|uk|fi|finland|se|sweden|dk|nl|fr|es|it|cz|sk|hu|ro|bg|gdansk|vilnius|tallinn|info-\w+)$/i;
const usable = (e) => !NOT_FOR_JOBS.test(e.split("@")[0]);

function bestEmail(emails, host) {
  emails = emails.filter(usable);
  // "group.lv" from "www.shop.group.lv": addresses on the same registered domain.
  const dom = String(host || "").replace(/^www\./, "").split(".").slice(-2).join(".");
  const own = emails.filter((e) => dom && e.split("@")[1].endsWith(dom));
  const pick = (list) =>
    list.find((e) => HR_MAILBOX.test(e.split("@")[0])) || list.find((e) => GENERAL_MAILBOX.test(e.split("@")[0]));
  // A web agency's address in the footer is not the company's: outside the own
  // domain only obvious HR/general mailboxes count (e.g. a gmail.com "info@").
  return pick(own) || own[0] || pick(emails) || "";
}

function contactLinks(html, base) {
  const out = [];
  for (const m of html.matchAll(/href="([^"#]+)"[^>]*>([\s\S]{0,80}?)<\/a>/gi)) {
    const label = m[2].replace(/<[^>]+>/g, " ");
    if (!/karjer|career|vakanc|jobs|darbs\b|kontakt|contact|par\s+mums|about/i.test(m[1] + " " + label)) continue;
    try {
      const u = new URL(m[1], base);
      if (u.hostname === base.hostname) out.push(u.toString());
    } catch {}
  }
  // careers pages first, then contact pages, then "about us"
  const rank = (u) => (/karjer|career|vakanc|jobs/i.test(u) ? 2 : /kontakt|contact/i.test(u) ? 1 : 0);
  return [...new Set(out)].sort((a, b) => rank(b) - rank(a)).slice(0, 2);
}

async function lookupSite(url) {
  const base = site(url);
  if (!base) return null;
  const pages = [];
  const home = await getText(base.toString(), { timeout: 12000, tries: 1 });
  pages.push({ url: base.toString(), html: home });
  for (const link of contactLinks(home, base)) {
    try { pages.push({ url: link, html: await getText(link, { timeout: 12000, tries: 1 }) }); } catch {}
  }
  let email = "", phone = "", where = "";
  for (const p of pages.reverse()) {
    const text = p.html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ") + " " +
      [...p.html.matchAll(/mailto:([^"?]+)/gi)].map((m) => m[1]).join(" ");
    const e = bestEmail(findEmails(text), base.hostname);
    if (e && !email) { email = e; where = p.url; }
    const ph = findPhones(text)[0];
    if (ph && !phone) phone = ph;
  }
  return { email, phone, page: where || base.toString() };
}

async function build(jobs, log) {
  const cache = load();
  const today = new Date().toISOString().slice(0, 10);
  const byCompany = new Map();
  for (const j of jobs) {
    const k = normKey(j.company);
    if (!k || /not named/.test(j.company)) continue;
    if (!byCompany.has(k)) byCompany.set(k, { key: k, name: j.company, jobs: [], people: new Map(), website: "", regNo: "" });
    const c = byCompany.get(k);
    c.jobs.push(j);
    if (!c.website && j.companyWebsite) c.website = j.companyWebsite;
    if (!c.regNo && j.companyRegNo) c.regNo = j.companyRegNo;
    if (j.contactName || j.contactEmail || j.contactPhone) {
      const pk = (j.contactEmail || j.contactName || j.contactPhone).toLowerCase();
      if (!c.people.has(pk)) c.people.set(pk, [j.contactName, j.contactEmail, j.contactPhone].filter(Boolean).join(" · "));
    }
  }

  // Website look-ups for employers whose ads name no one.
  const todo = [];
  for (const c of byCompany.values()) {
    if (c.people.size || !c.website) continue;
    const hit = cache[c.key];
    const age = hit ? (Date.parse(today) - Date.parse(hit.checked)) / 864e5 : Infinity;
    if (age > TTL_DAYS) todo.push(c);
  }
  // SKIP_SITE_LOOKUPS=1 for test runs on a network that can't reach company sites.
  const batch = process.env.SKIP_SITE_LOOKUPS ? [] : todo.slice(0, MAX_LOOKUPS);
  if (batch.length) log(`companies: checking ${batch.length} company websites for a contact e-mail (${todo.length - batch.length} left for later runs)`);
  await pool(batch, async (c) => {
    let res = null;
    try { res = await lookupSite(c.website); } catch {}
    cache[c.key] = { checked: today, ...(res || { email: "", phone: "", page: "" }) };
  }, 4, 200);

  const companies = [];
  for (const c of byCompany.values()) {
    const site = { ...(cache[c.key] || {}) };
    if (site.email && !usable(site.email)) site.email = ""; // cached before the filter existed
    for (const j of c.jobs) {
      if (!j.contactEmail && site.email) {
        j.contactEmail = site.email;
        j.contactSource = "Company website";
        if (!j.contactPhone && site.phone) j.contactPhone = site.phone;
      } else if (j.contactEmail || j.contactName || j.contactPhone) {
        j.contactSource = "The ad";
      }
      j.contactRole = j.contactSource === "Company website" ? contactRole({ ...j, contactName: "" }) || "From company website" : contactRole(j);
    }
    companies.push({
      key: c.key,
      name: c.name,
      openJobs: c.jobs.length,
      tier1: c.jobs.filter((j) => j.tier === 1).length,
      tier2: c.jobs.filter((j) => j.tier === 2).length,
      tier3: c.jobs.filter((j) => j.tier === 3).length,
      bestTier: Math.min(...c.jobs.map((j) => j.tier)),
      isAgency: AGENCIES.test(c.name),
      website: c.website,
      regNo: c.regNo,
      contacts: [...c.people.values()].slice(0, 6).join("\n"),
      websiteEmail: site.email || "",
      websitePhone: site.phone || "",
      websiteContactPage: site.email ? site.page : "",
      jobTitles: c.jobs.map((j) => j.title).slice(0, 8).join("; "),
    });
  }
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(cache));
  return companies.sort((a, b) => a.bestTier - b.bestTier || b.openJobs - a.openJobs);
}

module.exports = { build, contactRole, contactLinks, bestEmail, lookupSite };
