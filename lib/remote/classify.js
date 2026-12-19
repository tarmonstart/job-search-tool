"use strict";
// Decides, strictly, whether a remote job can really be done from Latvia.
// Kept only if
//   1. the board says anyone, Europe/EU/EMEA or Latvia may apply, and
//   2. the ad text does not take that back ("must be based in the US",
//      "US work authorization", "overlap with PST", hybrid office days), and
//   3. it is done in English (no other language required), and
//   4. it is not limited to American or Asian time zones.
// Everything else is dropped with a reason, for the About tab.

const EU = ["Austria", "Belgium", "Bulgaria", "Croatia", "Cyprus", "Czechia", "Czech Republic", "Denmark", "Estonia", "Finland", "France", "Germany", "Greece", "Hungary", "Ireland", "Italy", "Latvia", "Lithuania", "Luxembourg", "Malta", "Netherlands", "Poland", "Portugal", "Romania", "Slovakia", "Slovenia", "Spain", "Sweden"];

// A list with any of these is "many countries", not "Europe".
const FAR = /^(United States|Canada|Brazil|India|Mexico|Australia|Philippines|South Africa|Nigeria|Japan|China|Argentina|Colombia|Indonesia|Kenya|Egypt|Pakistan|Vietnam)$/;
// A title naming a place or language other than Latvia/Europe: the job is for there.
const US_STATES = "alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming";
const TITLE_PLACE = new RegExp(`\\b(us|usa|u\\.s\\.|united states|north america|americas|latam|latin america|canada|uk|united kingdom|ireland|australia|new zealand|apac|asia|india|philippines|brazil|mexico|argentina|colombia|chile|peru|south africa|africa|nigeria|kenya|egypt|middle east|uae|dubai|saudi|israel|turkey|japan|singapore|korea|china|germany|dach|austria|switzerland|france|spain|portugal|italy|netherlands|benelux|belgium|nordics|sweden|norway|denmark|finland|poland|czech|romania|bulgaria|greece|hungary|ukraine|serbia|croatia|estonia|lithuania|armenia|cyprus|malta|uki|anz|${US_STATES}|[a-z]{3,} time ?zone|pst|est|cst)\\b`, "i");
const TITLE_LANG = /\b(german|french|spanish|portuguese|italian|dutch|japanese|korean|mandarin|chinese|cantonese|arabic|hebrew|turkish|polish|czech|swedish|norwegian|danish|finnish|greek|russian|ukrainian|romanian|hungarian|vietnamese|thai|indonesian|hindi|tagalog|croatian|lithuanian|estonian|bilingual)\b/i;

// Board region labels ("Anywhere in the World", "Europe Only", "USA, Canada"…).
const ANY = /^(anywhere( in the world)?|worldwide|world ?wide|global|remote|anywhere \(100% remote\))$/i;
const EUROPE = /^(europe( only)?|eu|eu only|european union|eea|emea( only)?|cet|european time ?zones?|latvia|baltics?|eastern europe|northern europe)$/i;
function regionLabel(region) {
  const parts = String(region || "").split(/\s*[,;/|]\s*|\s+or\s+/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return { drop: "Board does not say who may apply" };
  if (parts.some((p) => ANY.test(p))) return { label: "Anywhere" };
  const eu = parts.find((p) => EUROPE.test(p));
  if (eu) return { label: /emea/i.test(eu) ? "Europe, Middle East & Africa" : /latvia|baltic/i.test(eu) ? "Latvia / Baltics" : "Europe" };
  return { drop: "Only for " + parts.slice(0, 2).join(", ").replace(/ only$/i, "") };
}
function countriesLabel(list) {
  if (!list || !list.length) return { label: "Anywhere" };
  if (!list.includes("Latvia")) return { drop: "Latvia not in the allowed countries" };
  const eu = EU.filter((c) => list.includes(c)).length;
  const farAway = list.some((c) => FAR.test(c));
  if (!farAway && eu >= 15) return { label: "Europe (" + list.length + " countries)" };
  if (list.length >= 40) return { label: "Many countries (" + list.length + ", incl. Latvia)" };
  return { label: "Only " + list.slice(0, 8).join(", ") + (list.length > 8 ? " …" : "") };
}

// Ad text that takes "remote anywhere" back.
const PLACES = "(the )?(us|u\\.s\\.?|usa|united states|america|canada|uk|united kingdom|australia|new zealand|india|philippines|brazil|mexico|latam|latin america|south africa|nigeria|kenya|pakistan|argentina|colombia|singapore|japan|israel|germany|spain|france|poland|portugal|netherlands)";
const ONLY_PLACE = new RegExp(
  [
    `(must|need to|required to|should|have to|will need to) (be )?(currently )?(based|located|residing|reside|live|living)( and authorized to work)? (in|within) ${PLACES}\\b`,
    `\\b(only|exclusively) (open|available|accepting|hiring|considering)[^.\\n]{0,40}\\b(in|from) ${PLACES}\\b`,
    `\\b(us|u\\.s\\.|united states|uk|canadian|canada) (citizens?|residents?)( only| are required)`,
    `(legally )?(authori[sz]ed|eligible|permitted) to work in ${PLACES}\\b`,
    `\\b(us|u\\.s\\.) work authori[sz]ation`,
    `\\bw-?2 (employee|position|role)`,
    `\\b(remote|open) (in|within) ${PLACES}( only)?\\b(?! or)`,
    `\\blocation:? ${PLACES}\\b(?![^\\n]{0,20}(europe|emea|worldwide|anywhere))`,
  ].join("|"),
  "i"
);
const US_HOURS = /\b(overlap|work|available|availability|align)[^.\n]{0,50}\b(pst|pdt|est|edt|cst|cdt|mst|pacific|eastern|central|mountain) (time|hours|business hours|time ?zone)|\b(us|u\.s\.|american|north american) (business |working )?(hours|time ?zones?)\b(?! a plus)/i;
const HYBRID = /\bhybrid (role|position|job|work|schedule|model|setup)\b|\b\d (days?|times) (a|per) week (in|at) (the|our) office\b|\bin-office (days?|presence)\b|\bthis (is an |is a )?on-?site (role|position)\b/i;
const LANGS = "german|french|spanish|portuguese|italian|dutch|japanese|korean|mandarin|chinese|cantonese|arabic|hebrew|turkish|polish|czech|swedish|norwegian|danish|finnish|greek|russian|ukrainian|romanian|hungarian|vietnamese|thai|indonesian|hindi|tagalog|latvian|lithuanian|estonian|croatian";
const OTHER_LANG = new RegExp(`(fluent|fluency|native|proficien\\w*|excellent|professional|business[- ]level|c1|c2|strong|written and spoken|spoken and written|speak)[^.\\n]{0,40}\\b(${LANGS})\\b|\\b(${LANGS})[- ](speaking|speaker|native|fluency|is required|required|mandatory)\\b`, "i");
const PLUS = /plus|bonus|nice to have|advantage|preferred|is a benefit|welcome/i;
const ENGLISH_WORDS = /\b(the|and|you|with|for|our|will|your|are|this)\b/gi;

function textOf(j) {
  return (j.title + "\n" + (j.lines || []).join("\n")).replace(/\s+/g, " ");
}
function clip(s, n = 220) {
  s = s.trim();
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}
function around(text, re, n = 200) {
  const m = re.exec(text);
  if (!m) return "";
  const a = Math.max(0, text.lastIndexOf(".", m.index) + 1);
  return clip(text.slice(a, a + n));
}

// Latvia is UTC+2 (+3 in summer). Himalayas lists the allowed UTC offsets.
function timezoneOk(tz) {
  if (!tz || !tz.length) return true;
  return tz.some((o) => o >= -1 && o <= 5);
}

function classify(j, maxAgeDays) {
  const text = textOf(j);
  const flags = [];
  // 1. Who may apply, as the board says.
  const where = j.countries ? countriesLabel(j.countries) : regionLabel(j.region);
  if (where.drop) return { keep: false, reason: where.drop };
  if (!timezoneOk(j.timezones)) return { keep: false, reason: "Only for American or Asian time zones" };
  // The title names a place or language: "Analyst | Spain", "Clinician – Florida or Texas".
  const tl = TITLE_LANG.exec(j.title);
  if (tl) return { keep: false, reason: "Title asks for another language (" + tl[0][0].toUpperCase() + tl[0].slice(1).toLowerCase() + ")" };
  const tp = TITLE_PLACE.exec(j.title.replace(/\b(europe|emea|eu|latvia|baltics?|worldwide|global|anywhere)\b/gi, ""));
  // Sales territories: "Field CTO - Healthcare - West", "Regional Manager (Central)".
  if (/[-–(,|]\s*(west|east|central|midwest|northeast|southeast|southwest|northwest|south|north|west coast|east coast)\s*\)?\s*$/i.test(j.title)) return { keep: false, reason: "Title names a sales territory (US)" };
  // US-licensed health and social-care jobs.
  if (/\blicen[sc]ed (practical|vocational|clinical|professional|mental|marriage|nurse|therapist|counsel|social|psycholog)|\b(lpn|lvn|lcsw|lmft|lpc|rn)\b|\b(state|us|u\.s\.|[A-Z]{2}) licen[sc]e (required|needed)|licen[sc]ed (in|to practice in) (the )?(us|u\.s\.|united states|any (us )?state|\w+ state)/i.test(text)) return { keep: false, reason: "Needs a US licence (health / social care)" };
  if (tp && !/\b(europe|emea|\beu\b|latvia|baltic|worldwide|global|anywhere)\b/i.test(j.title)) return { keep: false, reason: "Title names another place (" + tp[0] + ")" };
  // 2. Ad text that takes it back.
  const words = text.split(" ").length;
  if (words > 40 && (text.match(ENGLISH_WORDS) || []).length / words < 0.03) return { keep: false, reason: "Ad not written in English" };
  const only = ONLY_PLACE.exec(text);
  if (only && !/europe|emea|worldwide|anywhere/i.test(only[0])) return { keep: false, reason: "Text says you must live in a certain country", quote: around(text, ONLY_PLACE) };
  if (US_HOURS.test(text)) return { keep: false, reason: "Needs US working hours" };
  if (HYBRID.test(text)) return { keep: false, reason: "Hybrid or office days" };
  // 3. Language.
  let langNote = "";
  const ol = OTHER_LANG.exec(text);
  if (ol) {
    const sentence = around(text, OTHER_LANG);
    const lang = (ol[0].match(new RegExp(LANGS, "i")) || [""])[0];
    if (!PLUS.test(sentence)) return { keep: false, reason: "Needs another language (" + lang[0].toUpperCase() + lang.slice(1).toLowerCase() + ")" };
    langNote = sentence;
  }
  // Flags.
  if (/\b(contract|freelance|contractor|b2b|1099)\b/i.test(j.workTime + " " + j.title) || /\b(independent contractor|freelance basis|contract basis)\b/i.test(text)) flags.push("Contract / freelance: you invoice as self-employed");
  if (/\b(ai (trainer|training|tutor)|training (ai|llm)|rlhf|data annotat|evaluat\w* (ai|llm|model))|mercor|micro1|outlier|dataannotation|rise data labs|alignerr|turing\b/i.test(j.title + " " + j.company)) flags.push("AI-training gig: project-based, hourly, may end any time");
  if (/commission[- ]only|100% commission/i.test(text)) flags.push("Commission only: no fixed pay");
  if (/^(Anywhere|Many)/.test(where.label) && j.companyCountry && /united states/i.test(j.companyCountry)) flags.push("US company: check it hires abroad");
  const enLine = (j.lines || []).find((l) => /\benglish\b/i.test(l) && l.length < 300);
  return {
    keep: true,
    workFrom: where.label,
    flags,
    english: "Required (working language)",
    englishLevel: (enLine && (enLine.match(/\b(native|fluent|c2|c1|b2|advanced|excellent|professional|strong|good)\b/i) || [""])[0]) || "",
    languageQuote: clip([enLine, langNote].filter(Boolean).join(" · "), 300),
  };
}

module.exports = { classify, regionLabel, countriesLabel };
