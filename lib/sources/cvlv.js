"use strict";
// ---------------------------------------------------------------------------
// cv.lv — the biggest Latvian job board. Two public JSON endpoints, the same
// ones the site's own pages call:
//   /api/v1/vacancy-search-service/search      the list, 100 at a time
//   /api/v1/vacancies-service/<id>/public      one ad: full text + contact person
// Ad details are cached between runs (state/cache.json), so after the first
// run only new or changed ads are read.
// ---------------------------------------------------------------------------
const { getJSON, getText, pool } = require("../http");
const { htmlToLines, clean, formatPhone, summarize } = require("../text");
const { enrich } = require("../enrich");

const BASE = "https://www.cv.lv";

const CATEGORIES = {
  ADMINISTRATION: "Administration", AGRICULTURE_ENVIRONMENTAL: "Agriculture / environment",
  BANKING_INSURANCE: "Banking / insurance", CONSTRUCTION_REAL_ESTATE: "Construction / real estate",
  CULTURE_ENTERTAINMENT: "Culture / entertainment", EDUCATION_SCIENCE: "Education / science",
  ELECTRONICS_TELECOM: "Electronics / telecom", ENERGETICS_ELECTRICITY: "Energy / electricity",
  FINANCE_ACCOUNTING: "Finance / accounting", FOREST_WOODCUTTING: "Forestry",
  HEALTH_SOCIAL_CARE: "Health / social care", HUMAN_RESOURCES: "Human resources",
  INFORMATION_TECHNOLOGY: "IT", INTERNSHIP: "Internship", LAW_LEGAL: "Legal",
  LOGISTICS_TRANSPORT: "Logistics / transport", MARKETING_ADVERTISING: "Marketing / advertising",
  MEDIA_PR: "Media / PR", ORGANISATION_MANAGEMENT: "Management", OTHER: "Other",
  PHARMACY: "Pharmacy", PRODUCTION_MANUFACTURING: "Production / manufacturing",
  QUALITY_ASSURANCE: "Quality assurance", SALES: "Sales", SEASONAL: "Seasonal",
  SECURITY_RESCUE_DEFENCE: "Security / defence", SERVICE_INDUSTRY: "Customer service / services",
  STATE_PUBLIC_ADMIN: "Public sector", TECHNICAL_ENGINEERING: "Engineering",
  THIRD_SECTOR_NGO: "NGO", TOURISM_HOTELS_CATERING: "Tourism / hotels / catering",
  TRADE: "Retail / trade", VOLUNTARY: "Voluntary",
};
const WORKTIMES = {
  FULL_TIME: "Full-time", FULL_TIME_WITH_SHIFTS: "Full-time (shifts)", PART_TIME: "Part-time",
  FIXED_TERM: "Fixed-term", WORK_AFTER_CLASSES: "Student / after classes", FREELANCE: "Freelance",
  PRACTICE: "Internship",
};
const REMOTE = { ON_SITE: "On-site", HYBRID: "Hybrid", FULLY_REMOTE: "Remote" };

// Town and country names live in the page's preloaded data, not the API.
async function loadLocations() {
  try {
    const html = await getText(BASE + "/lv/search");
    const m = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    const d = JSON.parse(m[1]);
    const loc = d.props.pageProps.locations || d.props.pageProps.initialReduxState.locations;
    const towns = {}, countries = {};
    const walk = (o) => {
      if (Array.isArray(o)) return o.forEach(walk);
      if (o && typeof o === "object") {
        if (o.id && o.name && "countyId" in o) towns[o.id] = o.name;
        else if (o.id && o.name && !("countryId" in o)) countries[o.id] = o.name;
        Object.values(o).forEach(walk);
      }
    };
    walk(loc);
    return { towns, countries };
  } catch (e) {
    return { towns: { 543: "Rīga" }, countries: { 101: "Latvia" } };
  }
}

async function list(log) {
  const out = [];
  for (let offset = 0; offset < 10000; offset += 100) {
    const d = await getJSON(
      `${BASE}/api/v1/vacancy-search-service/search?limit=100&offset=${offset}&sorting=LATEST&fuzzy=true`
    );
    out.push(...(d.vacancies || []));
    if (!d.vacancies || d.vacancies.length < 100 || out.length >= d.total) break;
  }
  log(`cv.lv: ${out.length} ads listed`);
  return out;
}

function fromDetail(v, d, loc) {
  const h = d.highlights || {};
  const sections = (d.details && d.details.standardDetails) || [];
  const lines = [];
  for (const s of sections) {
    if (s.title) lines.push(clean(s.title) + ":");
    lines.push(...htmlToLines(s.content));
  }
  if (h.additionalBenefits) lines.push("Mēs piedāvājam:", ...htmlToLines(h.additionalBenefits));
  const textless = !sections.length;
  const town = loc.towns[(h.location || {}).townId || v.townId] || "";
  const country = loc.countries[(h.location || {}).countryId || v.countryId] || "";
  const c = d.contacts || {};
  const emp = d.employer || {};
  const settings = d.settings || {};
  const external = (d.details && d.details.urlDetails && d.details.urlDetails.url) || settings.applyingUrl || "";
  return {
    source: "cv.lv",
    id: String(v.id),
    url: `${BASE}/lv/vacancy/${v.id}`,
    title: clean(d.position || v.positionTitle),
    company: clean(d.employerName || v.employerName),
    companyWebsite: emp.webpageUrl || "",
    companyRegNo: emp.regCode || "",
    location: [town, country && country !== "Latvia" && country !== "Latvija" ? country : ""].filter(Boolean).join(", "),
    address: clean(h.address || ""),
    remote: REMOTE[h.remoteWorkType || v.remoteWorkType] || "",
    workTime: (h.workTimes || []).map((w) => WORKTIMES[w] || w).join(", "),
    category: (settings.categories || []).map((c) => CATEGORIES[c] || c).join(", "),
    salaryFrom: h.salaryFrom ?? v.salaryFrom ?? null,
    salaryTo: h.salaryTo ?? v.salaryTo ?? null,
    salaryPeriod: h.ratePer === "HOURLY" || v.hourlySalary ? "hour" : "month",
    // Latvian law requires the gross figure in job ads; cv.lv only takes gross.
    salaryGross: h.salaryFrom || v.salaryFrom ? "Gross" : "",
    published: (d.firstPublishDate || v.publishDate || "").slice(0, 10),
    deadline: (d.dateExpires || v.expirationDate || "").slice(0, 10),
    adLangsHint: (d.languages || []).map((l) => l.iso),
    lines,
    textless,
    contactName: [c.firstName, c.lastName].filter(Boolean).map(clean).join(" "),
    contactEmail: (c.email || "").trim().toLowerCase(),
    contactPhone: formatPhone(c.phone),
    applyMethod: external ? "Company's own site" : settings.quickApply ? "cv.lv quick apply" : "cv.lv apply button / email",
    applyUrl: external,
    summary: summarize(lines.filter((l) => !/:$/.test(l))),
  };
}

async function collect({ cache, log }) {
  const [loc, vacancies] = await Promise.all([loadLocations(), list(log)]);
  const jobs = [];
  const todo = [];
  for (const v of vacancies) {
    const key = "cv.lv:" + v.id;
    const ver = v.renewedDate || v.publishDate || "";
    const hit = cache.get(key, ver);
    if (hit) jobs.push(hit);
    else todo.push(v);
  }
  log(`cv.lv: reading ${todo.length} new or changed ads (${jobs.length} from cache)`);
  let failed = 0;
  await pool(
    todo,
    async (v) => {
      try {
        const d = await getJSON(`${BASE}/api/v1/vacancies-service/${v.id}/public`);
        const job = enrich(fromDetail(v, d, loc));
        cache.put("cv.lv:" + v.id, v.renewedDate || v.publishDate || "", job);
        jobs.push(job);
      } catch (e) {
        failed++;
      }
    },
    4,
    250,
    (done, total) => done % 200 === 0 && log(`  cv.lv ${done}/${total}`)
  );
  if (failed) log(`cv.lv: ${failed} ads could not be read`);
  return jobs;
}

module.exports = { collect, fromDetail, loadLocations };
