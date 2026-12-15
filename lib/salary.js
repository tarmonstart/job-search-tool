"use strict";
// Salary from free text, for sites without a salary field (ss.lv):
//   "Alga 1200–1500 EUR bruto", "7.50 eur/h (bruto)", "from €2000 net",
//   "атлыгиба 900 евро на руки".
const NUM = String.raw`(\d{1,3}(?:[  .,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)`;
const CUR = String.raw`(?:€|eur(?:o|os)?\b|eiro|евро)`;
const RANGE = new RegExp(String.raw`(?:${CUR}\s*)?${NUM}\s*(?:${CUR}\s*)?(?:-|–|—|līdz|to|до)\s*(?:${CUR}\s*)?${NUM}\s*(?:${CUR})?`, "i");
const SINGLE = new RegExp(String.raw`(?:${CUR}\s*${NUM}|${NUM}\s*${CUR})`, "i");

function toNum(s) {
  if (!s) return null;
  let t = s.replace(/[\s ]/g, "");
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, "");
  else t = t.replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : null;
}

function parseSalary(text) {
  // "7, 00 EUR" / "5,50EUR" → "7.00 EUR"
  const t = String(text || "").replace(/(\d),\s?(\d{2})(?=\s*(?:€|eur|eiro|евро))/gi, "$1.$2");
  // Only look near salary words or a currency sign, to avoid dates and phone numbers.
  const near = t.match(/(alga|atalgojum|atlīdzīb|samaksa|salary|pay|wage|rate|зарплат|оплат|з\/п|€|eur|евро)[^\n]{0,80}/gi) || [];
  for (const chunk of near) {
    let from = null, to = null;
    const r = RANGE.exec(chunk);
    if (r && CUR_IN(chunk)) {
      from = toNum(r[1]); to = toNum(r[2]);
    } else {
      const s = SINGLE.exec(chunk);
      if (s) from = toNum(s[1] || s[2]);
    }
    if (from == null) continue;
    if (to != null && to < from) [from, to] = [to, from];
    const hourly = /(€|eur|eiro|евро)\s*\/\s*(h|st|stund|час)\b|per\s+hour|\/\s*h\b|stundā(?![a-zā-ž])|stundas\s+likme|в\s+час|за\s+час/i.test(chunk) ||
      (from < 40 && !/mēnes|month|месяц/i.test(chunk));
    if (from <= 0) continue;
    if (!hourly && from < 300) continue; // probably not a monthly salary
    const gross = /bruto|gross|до\s+вычета|brutto|брутто|бруто|pirms\s+nodokļ/i.test(chunk) ? "Gross" : /neto|net\b|на\s+руки|netto|pēc\s+nodokļ/i.test(chunk) ? "Net" : "";
    return { salaryFrom: from, salaryTo: to, salaryPeriod: hourly ? "hour" : "month", salaryGross: gross };
  }
  return {};
}
const CUR_IN = (s) => new RegExp(CUR, "i").test(s) || /alga|salary|samaksa|зарплат/i.test(s);

module.exports = { parseSalary };
