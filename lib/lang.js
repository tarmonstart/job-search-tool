"use strict";
// ---------------------------------------------------------------------------
// Which languages does a job need? This decides which tab of the sheet a job
// lands in, so it is the heart of the tool.
//
// The ad is read one bullet / sentence at a time. Each sentence is cut into
// segments at commas, semicolons, colons and brackets, and every language
// mentioned in a segment gets the strength of the marker in that segment:
//
//   "Fluent English and Latvian, Russian is a plus"
//     → English: required · Latvian: required · Russian: a plus
//   "Latvian, English and Russian language knowledge is an advantage"
//     → a bare "Latvian" segment borrows the marker of the list it starts
//   "Latviešu valodas zināšanas (angļu valoda – priekšrocība)"
//     → Latvian: required · English: a plus
//
// A heading such as "Nice to have:" or "Priekšrocības:" makes everything under
// it "a plus"; "We offer:" / "Piedāvājam:" sections are ignored (English
// courses offered as a perk are not a requirement).
// ---------------------------------------------------------------------------

// Language names in English, Latvian (all cases) and Russian.
const LANGS = {
  en: /\benglish\b|\bangļu\b|\banglu\s+val|\bangliski\b|\bangļ\.|англи|\bангл\./i,
  lv: /\blatvian\b|\blatviešu\b|\blatviesu\b|\blatviski\b|\bvalsts\s+valod|\bstate\s+language\b|\bofficial\s+language\b|латыш|государственн\S*\s+язык/i,
  ru: /\brussian\b|\bkrievu\s+val|\bkrievu\b(?!\s+iel)|\bkrieviski\b|русск|\bна\s+русском/i,
};

const NEG = /not\s+(required|necessary|needed|mandatory|a\s+must|essential)|is\s+not\s+(required|needed|necessary)|isn['’]t\s+(required|needed|necessary)|no\s+(need|requirement)\s+(for|of|to)|without\s+(the\s+)?(knowledge\s+of\s+)?(latvian|russian)|no\s+latvian|nav\s+(obligāt|nepieciešam|jāzina|vajadzīg|būtisk)|nav\s+obligāti|не\s+(обязательн|требуется|нужн)|без\s+знания/i;

const PLUS = /advantage|\ba\s+plus\b|\bis\s+plus\b|\bplus\b|nice[\s-]to[\s-]have|good\s+to\s+have|beneficial|\bbenefit\b|desirabl|\bdesired\b|\bpreferr|\bpreferabl|\bbonus\b|\basset\b|would\s+be\s+(great|appreciated|helpful|welcome)|appreciated|optional|priekšrocīb|priekšroc|par\s+plusu|plusu|būs\s+plus|\bvēlam(a|as|s)?\b|\bvēlamā|ieteicam|vēlams|преимуществ|желательн|плюс|приветствуется/i;

const REQ = /\bmust\b|required|requirement|mandatory|essential|necessary|\bneed(ed)?\b|fluen|proficien|excellent|very\s+good|\bgood\b|\bstrong\b|native|\b[ABC][12]\b|working\s+(knowledge|level|proficiency)|knowledge|command\s+of|ability\s+to\s+(speak|communicate|write)|speak|written\s+and\s+(spoken|oral)|obligāt|nepieciešam|prasm|zināšan|brīvi|teicam|\blabas\b|\blaba\b|\blabi\b|pietiekam|sarunvalod|pamatlīmen|ļoti\s+lab|jāpārvalda|pārvald|runā|обязательн|свободн|знани|владени|отличн|хорош|требуется/i;

// "English is our working language" and friends.
const WORKING = /working\s+language|work(ing)?\s+language\s+is|language\s+of\s+(work|the\s+company|communication)|business\s+language|corporate\s+language|darba\s+valoda|рабочий\s+язык|english[\s-]speaking\s+(team|environment|company|office|colleagues)|international\s+(team|environment)\s+where|communication\s+(is\s+)?in\s+english|work\s+in\s+english|daily\s+in\s+english/i;

// Section headings that change the meaning of the lines below them.
const HEAD_PLUS = /^(nice[\s-]to[\s-]have|good\s+to\s+have|would\s+be\s+(a\s+)?(plus|advantage)|(it\s+will\s+be\s+)?an?\s+advantage|advantages?|bonus(\s+points)?|preferred|desirable|extra\s+points|it['’]s\s+a\s+plus|priekšrocības|būs\s+(par\s+)?priekšrocību|par\s+priekšrocību|kā\s+priekšrocība|vēlams|преимуществ|будет\s+плюсом|желательно)/i;
const HEAD_OFFER = /^(we\s+offer|what\s+we\s+offer|what\s+you\s+get|benefits|perks|why\s+(join|us|work)|our\s+offer|we\s+provide|mēs\s+piedāvājam|piedāvājam|ko\s+mēs\s+piedāvājam|mēs\s+jums\s+piedāvājam|uzņēmums\s+piedāvā|par\s+mums|about\s+(us|the\s+company)|мы\s+предлагаем|предлагаем|о\s+компании)/i;
const HEAD_ANY = /^[^.!?]{2,60}:?$/;

const LEVELS = [
  [/\bnative\b|dzimtā|родн/i, "Native"],
  [/\bC2\b/i, "C2"],
  [/\bC1\b/i, "C1"],
  [/fluen|brīv|свободн/i, "Fluent"],
  [/excellent|teicam|отличн|very\s+good|ļoti\s+lab|advanced|perfect|outstanding/i, "Excellent"],
  [/\bB2\b|upper[\s-]intermediate/i, "B2"],
  [/\bB1\b|\bintermediate\b/i, "B1"],
  [/\bgood\b|\blab(as?|i)\b|хорош|strong|solid|professional/i, "Good"],
  [/basic|pamat|базов|\bA[12]\b|conversational|sarunvalod/i, "Basic"],
];

// --- ad language ------------------------------------------------------------

const STOP = {
  en: /\b(the|and|you|your|will|with|our|for|are|we|of|to|is|in|team|experience|work)\b/gi,
  lv: /\b(un|ar|ir|uz|par|no|vai|mēs|jūs|jums|mūsu|lai|darba|darbs|tiks|piedāvājam|pieredze|zināšanas|valodas|darbam|uzņēmums|prasības)\b/gi,
};

// Returns e.g. ["lv"], ["en"], ["lv","en"] (bilingual ad), ["ru"].
function adLanguages(text) {
  const t = String(text || "");
  const cyr = (t.match(/[а-яё]/gi) || []).length;
  const lat = (t.match(/[a-zāčēģīķļņšūž]/gi) || []).length;
  const lvDia = (t.match(/[āčēģīķļņšūž]/gi) || []).length;
  const en = (t.match(STOP.en) || []).length;
  const lv = (t.match(STOP.lv) || []).length + lvDia / 6;
  const out = [];
  const scores = [["en", en], ["lv", lv], ["ru", cyr / 5]].sort((a, b) => b[1] - a[1]);
  if (cyr > lat && cyr > 20) return ["ru"];
  if (!scores[0][1]) return [];
  out.push(scores[0][0]);
  // A second language with a real share of the text: a bilingual ad.
  if (scores[1][1] >= Math.max(6, scores[0][1] * 0.35)) out.push(scores[1][0]);
  return out;
}

// --- requirement analysis ----------------------------------------------------

function splitSentences(line) {
  return line.split(/(?<=[.!?;])\s+|\s+[•·▪●]\s+/).map((s) => s.trim()).filter(Boolean);
}

function splitSegments(sentence) {
  return sentence
    .split(/[,;:()\[\]]|\s[–—]\s(?=\S+\s+(?:valod|language|язык))/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function markerOf(seg) {
  if (NEG.test(seg)) return "none";
  if (PLUS.test(seg)) return "plus";
  if (REQ.test(seg)) return "req";
  return null;
}

// The English words "English", "Latvian", "Russian" are also adjectives
// ("our Latvian portfolio", "Russian-speaking clients" is fine, "the Latvian
// market" is not). Count them only when the segment is about language, names
// two languages, or is a bare list item.
const EN_WORD = { en: /\benglish\b/i, lv: /\blatvian\b|\bstate\s+language\b|\bofficial\s+language\b/i, ru: /\brussian\b/i };
const LANG_CONTEXT = /languages?|speak|spoken|speaking|written|writing|verbal|oral|fluen|proficien|native|knowledge|command|\b[ABC][12]\b|skills?|level|communicat|literate/i;
// "Sludinājums latviešu valodā: <link>", "English version below" — pointers to
// another copy of the ad, not requirements.
const IGNORE = /sludinājums\s+(latviešu|angļu|krievu)\s+valodā|(latvian|english|russian|lv|eng?|ru)\s+version|version\s+in\s+(latvian|english|russian)|(english|latvian)\s+(text\s+)?below|in\s+english\s+below|informācija\s+angļu\s+valodā|vakance\s+angļu\s+valodā|на\s+русском\s+ниже|english\s+translation/i;

function langsIn(seg) {
  if (IGNORE.test(seg)) return [];
  const hits = Object.keys(LANGS).filter((k) => LANGS[k].test(seg));
  if (!hits.length) return hits;
  const words = seg.split(/\s+/).length;
  if (hits.length > 1 || words <= 4 || LANG_CONTEXT.test(seg)) return hits;
  // Only adjective-like English words and no language context: drop those.
  return hits.filter((k) => {
    const stripped = seg.replace(EN_WORD[k], " ");
    return LANGS[k].test(stripped);
  });
}

// lines: array of text lines (bullets, paragraphs, section titles).
function analyze(lines, { title = "" } = {}) {
  const found = { en: [], lv: [], ru: [] };
  const quotes = [];
  let ctx = "req";
  let working = false;
  let enLevel = "";

  const all = [title, ...lines].filter(Boolean);
  for (let i = 0; i < all.length; i++) {
    const line = all[i];
    const isTitle = i === 0 && title;
    // Heading lines set the context for what follows.
    if (!isTitle && HEAD_ANY.test(line) && !langsIn(line).length) {
      if (HEAD_OFFER.test(line)) ctx = "offer";
      else if (HEAD_PLUS.test(line)) ctx = "plus";
      else if (/:$/.test(line) || line.length < 40) ctx = "req";
      continue;
    }
    if (!isTitle && HEAD_PLUS.test(line) && /:/.test(line.slice(0, 60))) {
      // "Advantages: Russian language" on one line
      const rest = line.slice(line.indexOf(":") + 1);
      for (const l of langsIn(rest)) found[l].push("plus");
      if (langsIn(rest).length) quotes.push(line);
      continue;
    }
    if (WORKING.test(line) && LANGS.en.test(line)) working = true;
    if (ctx === "offer" && !WORKING.test(line)) continue;

    for (const sentence of splitSentences(line)) {
      const segs = splitSegments(sentence);
      const info = segs.map((s) => ({ s, langs: langsIn(s), mark: markerOf(s) }));
      if (!info.some((x) => x.langs.length)) continue;
      // A "German-speaking" title or "in English" phrase inside the job title
      if (isTitle) {
        for (const x of info) for (const l of x.langs) found[l].push("req");
        quotes.push(sentence);
        continue;
      }
      let used = false;
      for (let j = 0; j < info.length; j++) {
        const x = info[j];
        if (!x.langs.length) continue;
        let mark = x.mark;
        // Borrow forward through a list: "Latvian, English and Russian … advantage"
        for (let k = j + 1; !mark && k < info.length; k++) {
          if (info[k].mark) mark = info[k].mark;
          else if (!info[k].langs.length && info[k].s.length > 40) break;
        }
        // …or backward from a lead-in without languages: "Advantage: Russian"
        if (!mark && j > 0 && !info[j - 1].langs.length && info[j - 1].mark) mark = info[j - 1].mark;
        if (!mark) mark = ctx === "plus" ? "plus" : "req";
        if (ctx === "plus" && mark === "req") mark = "plus";
        for (const l of x.langs) found[l].push(mark);
        if (x.langs.includes("en") && !enLevel) {
          for (const [re, label] of LEVELS) if (re.test(x.s)) { enLevel = label; break; }
        }
        used = true;
      }
      if (used) quotes.push(sentence);
    }
  }

  const strength = (arr) => {
    if (!arr.length) return "";
    const neg = arr.includes("none");
    if (neg) return arr.includes("plus") ? "plus" : "none";
    return arr.includes("req") ? "req" : "plus";
  };
  return {
    english: strength(found.en),
    latvian: strength(found.lv),
    russian: strength(found.ru),
    englishLevel: enLevel,
    englishWorking: working,
    quote: [...new Set(quotes)].join(" | ").slice(0, 400),
  };
}

// Tier: 1 = English only · 2 = Latvian/Russian a plus · 3 = Latvian/Russian
// required · 0 = no sign that English is wanted (left out of the sheet).
function tierOf(a, adLangs, { textless = false, title = "" } = {}) {
  const enAd = adLangs.includes("en");
  const englishSignal = enAd || a.englishWorking || a.english === "req" || a.english === "plus";
  const flags = [];
  if (textless) {
    // Nothing to read but the title and the site's own "ad language" tag.
    const lvTitle = /[āčēģīķļņšūž]/i.test(title) || /[а-яё]/i.test(title);
    flags.push("Ad is an image or PDF: requirements not read");
    if (!enAd && lvTitle) return { tier: 0, flags };
    return { tier: enAd && !lvTitle ? 1 : 2, flags };
  }
  if (!englishSignal) return { tier: 0, flags };
  if (a.latvian === "req" || a.russian === "req") return { tier: 3, flags };
  if (a.latvian === "plus" || a.russian === "plus") return { tier: 2, flags };
  if (enAd || a.latvian === "none") {
    // Mostly Latvian/Russian with an English version, and silent on Latvian.
    if (enAd && adLangs[0] !== "en" && a.latvian !== "none") {
      flags.push("Ad is mainly in " + (adLangs[0] === "ru" ? "Russian" : "Latvian") + " with an English version; it doesn't say if Latvian is needed");
    }
    return { tier: 1, flags };
  }
  // Written only in Latvian/Russian, wants English, says nothing about Latvian.
  flags.push("Ad is in " + (adLangs.includes("ru") ? "Russian" : "Latvian") + " and doesn't say if " +
    (adLangs.includes("ru") ? "Russian" : "Latvian") + " is needed");
  return { tier: 2, flags };
}

const LABEL = { req: "Required", plus: "A plus", none: "Not needed", "": "Not mentioned" };

module.exports = { analyze, adLanguages, tierOf, LABEL };
