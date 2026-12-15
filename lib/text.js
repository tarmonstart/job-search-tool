"use strict";
// Small text helpers shared by every source: HTML → readable lines, entity
// decoding, whitespace cleanup, and contact details pulled out of free text.

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–",
  mdash: "—", hellip: "…", laquo: "«", raquo: "»", euro: "€", bull: "•",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", middot: "·",
};

function decode(s) {
  return String(s || "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => (n.toLowerCase() in ENTITIES ? ENTITIES[n.toLowerCase()] : m));
}

const clean = (s) => decode(s).replace(/[ ​]/g, " ").replace(/[ \t]+/g, " ").trim();

// HTML → array of lines. Block elements and <br> become line breaks so that
// list items stay separate: the language detector reads one bullet at a time.
function htmlToLines(html) {
  if (!html) return [];
  const s = String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|table|section|article|blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decode(s)
    .split(/\n+/)
    .map(clean)
    .filter(Boolean);
}

const stripTags = (html) => htmlToLines(html).join("\n");

// --- contacts in free text ------------------------------------------------

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Latvian numbers: 8 digits starting 2 (mobile) or 6/7 (landline), optionally
// +371 and spaces/dashes. Kept strict so salaries and dates are not mistaken
// for phone numbers.
const PHONE_RE = /(?:\+?371[\s-]?)?(?<!\d)[267]\d(?:[\s-]?\d){6}(?!\d)/g;

function findEmails(text) {
  const out = new Set();
  for (const m of String(text || "").matchAll(EMAIL_RE)) {
    const e = m[0].replace(/\.+$/, "").toLowerCase();
    if (/\.(png|jpe?g|gif|svg|webp)$/.test(e)) continue;
    if (/example\.|sentry|wixpress|@2x/.test(e)) continue;
    out.add(e);
  }
  return [...out];
}

function findPhones(text) {
  const out = new Set();
  for (const m of String(text || "").matchAll(PHONE_RE)) {
    const digits = m[0].replace(/\D/g, "").replace(/^371/, "");
    if (digits.length === 8) out.add("+371 " + digits.replace(/(\d{2})(\d{3})(\d{3})/, "$1 $2 $3"));
  }
  return [...out];
}

function formatPhone(p) {
  if (!p) return "";
  const d = String(p).replace(/\D/g, "").replace(/^371/, "");
  if (d.length === 8) return "+371 " + d.replace(/(\d{2})(\d{3})(\d{3})/, "$1 $2 $3");
  return String(p).trim();
}

// First couple of sentences of the job description, for the "Summary" column.
function summarize(lines, max = 280) {
  const text = lines
    .filter((l) => l.length > 25 && !/^(prasības|pienākumi|piedāvājam|requirements|responsibilities|we offer|about us|par mums)\b/i.test(l))
    .join(" ");
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const dot = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return (dot > max * 0.5 ? cut.slice(0, dot + 1) : cut.replace(/\s+\S*$/, "") + " …").trim();
}

// "Customer Support Specialist (m/f)" and "customer support specialist" are the
// same job: lower-case, drop diacritics, gender suffixes and punctuation.
function normKey(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\((m\/f|m\/s|f\/m|m\/w|v\/s|s\/v)\)|\/-?(a|e|as|es|ja|ka)\b|\b(sia|as|ltd|llc|oy|ab|gmbh|filiale|latvijas filiale|latvia|latvija)\b/g, " ")
    .replace(/[^a-z0-9а-я]+/g, " ")
    .trim();
}

module.exports = { decode, clean, htmlToLines, stripTags, findEmails, findPhones, formatPhone, summarize, normKey };
