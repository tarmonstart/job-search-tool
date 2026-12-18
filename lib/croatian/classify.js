"use strict";
// Decides, strictly, whether a job is for a Croatian speaker and where the
// worker has to be. A job is kept only if
//   1. Croatian is a working language of the job (not just "Croatia" in a
//      list of countries), and
//   2. it can be done from Latvia (remote, open to Latvia / the EU / anywhere)
//      → tab "hr1", or it is in another country and says it helps you move
//      there (relocation) → tab "hr2".
// Everything else is dropped with a reason, so the About tab can say why.

const LATVIA_OK = /^(latvia|lv|europe|european union|eu|eea|emea|worldwide|anywhere|global)$/i;

// Croatian as a language the job needs.
const HR_TITLE = /croatian|hrvatsk|serbo-?croat/i;
const HR_NEED = new RegExp(
  [
    "(native|fluent|fluency|proficien\\w*|excellent|strong|very good|good|business|advanced|c1|c2|b2)[^.\\n]{0,40}\\bcroatian\\b",
    "\\bcroatian\\b[^.\\n]{0,30}(speak\\w*|language|native|fluent|fluency|required|mandatory|skills|proficien\\w*|level|c1|c2|b2|speakers?|market)",
    "hrvatsk\\w* jezik",
  ].join("|"),
  "i"
);
// "… in German / Italian" titles: the job is done in that language.
const OTHER_WORK_LANG = /\b(na|u) (njemačk|talijansk|francusk|engleskom jeziku samo|slovensk|mađarsk|češk|slovačk|poljsk|nizozemsk|švedsk|norvešk|dansk|finsk)\w*|\b(german|italian|french|dutch|swedish|norwegian|danish|finnish|polish|czech|slovak|hungarian|slovenian|greek|spanish|portuguese)[- ]speaking\b|deutschsprachig/i;

// Where the worker must be.
const RELOCATION = /relocat\w*|relocation package|flight (ticket|tickets)|free (hotel|accommodation)|accommodation (is )?(provided|support|included)|help (you )?(to )?move|move to (greece|portugal|spain|bulgaria|romania|germany|cyprus|malta|poland|ireland|the netherlands|turkey|egypt|morocco)|work (from|in) (athens|thessaloniki|sofia|lisbon|porto|barcelona|madrid|bucharest|cluj|berlin|warsaw|krak[oó]w|dublin|amsterdam|istanbul|cairo|limassol|nicosia|valletta|malta|crete|rhodes|piraeus|greece|bulgaria|portugal|spain|romania|cyprus|poland|germany|ireland)|based in (athens|thessaloniki|sofia|lisbon|porto|barcelona|madrid|bucharest|berlin|warsaw|dublin|greece|bulgaria|portugal|spain|romania|cyprus|malta|poland|germany)|(remote|work) in greece|in-office|on-?site in/i;
const RELOC_HELP = /relocat\w*|flight (ticket|tickets)|free (hotel|accommodation)|accommodation (is )?(provided|support|included)|help (you )?(to )?move/i;
const HOME_COUNTRY_ONLY = /(must|need to|should|have to) (be )?(based|living|live|reside|located)[^.\n]{0,25}\bcroatia\b|\b(resident|residents) (of|in) croatia\b|\bcroatia[- ]based (candidates|applicants)?\b|(based|located|living) in croatia\b|prebivališt\w*|boravišt\w*|u republici hrvatskoj|na području (rh|republike hrvatske)|valid croatian (work )?permit/i;
const ANYWHERE = /work from anywhere|from anywhere|fully remote|100\s?% remote|remote[- ]first|from any (eu |european )?country|anywhere in (the )?(eu|europe|world)|within (the )?(eu|europe|emea)|(eu|europe|emea)[- ]based|location:? (remote|worldwide|europe)|rad na daljinu iz (bilo|inozemstva)|iz bilo kojeg mjesta|bez obzira na lokaciju/i;
const ENGLISH = /\benglish\b|engleski|engleskog/i;
const LEVEL = /\b(native|mother tongue|materinj\w*|fluent|c2|c1|b2|b1|a2|a1|advanced|intermediate|basic|excellent|very good|good|prednost)\b/i;

function textOf(j) {
  return (j.title + "\n" + (j.lines || []).join("\n")).replace(/\s+/g, " ");
}

// The sentence(s) that talk about Croatian, for the "languages" column.
function quote(j) {
  const hits = (j.lines || []).filter((l) => /croatian|hrvatsk|english|engleski/i.test(l) && l.length < 300)
    .map((l) => l.replace(/^[-•*·\s]+/, "").trim());
  return [...new Set(hits)].slice(0, 3).join(" · ").slice(0, 400);
}

// What the ad text says beats the site's level field (mojposao.hr often shows "A1" by default).
function languageLevel(j, re) {
  const line = (j.lines || []).find((s) => re.test(s) && LEVEL.test(s));
  const m = line && LEVEL.exec(line.slice(Math.max(0, line.search(re) - 60), line.search(re) + 60));
  if (m) return { prednost: "A plus", materinji: "Native" }[m[0].toLowerCase()] || m[0];
  const l = (j.languages || []).find((x) => re.test(x.lang));
  return l ? ({ prednost: "A plus", materinji: "Native" }[String(l.level).toLowerCase()] || l.level) : "";
}

function classify(j) {
  const text = textOf(j);
  const flags = [];
  const countries = (j.countries || []).filter(Boolean);
  const uniqCountries = [...new Set(countries.map((c) => c.toLowerCase()))];

  // 1. Croatian must be a working language.
  const croatianAd = j.adLang === "hr";
  const hrListed = (j.languages || []).some((l) => /croat|hrvat/i.test(l.lang));
  const hrInTitle = HR_TITLE.test(j.title);
  const hrNeeded = hrInTitle || hrListed || HR_NEED.test(text);
  if (croatianAd) {
    if (OTHER_WORK_LANG.test(j.title)) return { keep: false, reason: "Done in another language (title)" };
    if (/skilled trades|construction|manufactur|logistics|cleaning|hospitality|retail/i.test(require("../category").categorize(j.title, j.category)) ||
        /monter|elektri[cč]ar|vozač|skladišt|radnik|čista[cč]|kuhar|konobar|zidar|serviser|mehani[cč]ar|bravar|zavariva[cč]|na terenu|terensk|prodajni predstavnik/i.test(j.title))
      return { keep: false, reason: "Marked remote, but it is a hands-on job" };
    const foreignNative = (j.languages || []).filter((l) => !/english|croat|hrvat/i.test(l.lang) && /materinj|native|c1|c2|b2/i.test(l.level));
    if (foreignNative.length && !hrListed) return { keep: false, reason: "Needs another language (" + foreignNative.map((l) => l.lang).join(", ") + ")" };
  } else if (!hrNeeded) {
    return { keep: false, reason: "Croatian is not asked for" };
  } else if (OTHER_WORK_LANG.test(j.title) && !hrInTitle) {
    return { keep: false, reason: "Done in another language (title)" };
  }
  // Ads that list Croatian among many languages ("Multilingual opportunities").
  const langCount = (text.match(/\b(croatian|czech|slovak|polish|hungarian|romanian|bulgarian|serbian|slovenian|greek|turkish|german|french|italian|spanish|portuguese|dutch|swedish|danish|norwegian|finnish|russian|ukrainian|hebrew|arabic)\b/gi) || [])
    .map((s) => s.toLowerCase()).filter((v, i, a) => a.indexOf(v) === i).length;
  if (!hrInTitle && !croatianAd && langCount >= 5) flags.push("Croatian is one of " + langCount + " languages in the ad");
  if (j.source && /eures/.test(j.source) && /^de$/i.test(j.adLang) && !ENGLISH.test(text)) {
    return { keep: false, reason: "Ad in German, German needed" };
  }
  if (/deutschkenntnis|deutsch (sprach|kenntnis)|gute deutsch|german (is )?(required|mandatory|fluent)|fluent (in )?german/i.test(text) && !/no german/i.test(text)) {
    return { keep: false, reason: "German also required" };
  }

  // 2. Where the worker must be.
  const relocation = RELOCATION.test(text);
  const homeOnly = HOME_COUNTRY_ONLY.test(text);
  const anywhere = ANYWHERE.test(text);
  const openToLatvia = uniqCountries.length === 0 || uniqCountries.some((c) => LATVIA_OK.test(c));
  const onlyCroatia = uniqCountries.length > 0 && uniqCountries.every((c) => /croatia|hrvatska/.test(c));

  let track = "";
  let workFrom = "";
  let reason = "";
  if (j.workplace === "hybrid") reason = "Hybrid (needs an office nearby)";
  else if (relocation || j.workplace === "on-site") {
    const place = relocationPlace(j, text) || firstCountry(j.title) || (/croatia/i.test(j.location || "") ? firstCountry(text) : "") || j.location || countries.join(", ");
    if (/croatia|hrvatska|zagreb|split|rijeka|osijek|zadar/i.test(place) && !relocation) reason = "On-site in Croatia";
    else if (/latvia|riga|rīga/i.test(place)) { track = "hr2"; workFrom = place + " (on-site)"; }
    else if (!relocation && j.source && /eures/.test(j.source)) { track = "hr2"; workFrom = place + " (on-site, move needed)"; flags.push("No relocation help mentioned"); }
    else if (relocation) {
      track = "hr2";
      const help = RELOC_HELP.test(text);
      workFrom = (place || "Abroad") + (help ? " (relocation help)" : " (you move there)");
      if (!help) flags.push("No relocation help mentioned");
    }
    else reason = "On-site, no relocation help";
  } else if (homeOnly || onlyCroatia) reason = "Remote, but you must live in Croatia";
  else if (!openToLatvia) reason = "Remote, but only from " + countries.join(", ");
  else {
    track = "hr1";
    workFrom = uniqCountries.length ? countries.join(", ") : anywhere ? "Anywhere" : croatianAd ? "Not stated (Croatian employer)" : "Not stated";
    if (!anywhere && !uniqCountries.length) {
      if (croatianAd) flags.push("Croatian employer: the ad doesn't say you can work from abroad. Ask before applying");
      else flags.push("Ad doesn't say which countries; check");
    }
  }
  if (!track) return { keep: false, reason };
  // Moving abroad only makes sense with a language you can work in there.
  if (track === "hr2" && !ENGLISH.test(text) && j.adLang !== "en") return { keep: false, reason: "Abroad, but English not asked for" };

  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const enLevel = ENGLISH.test(text) ? languageLevel(j, /english|engleski/i) || "Asked for" : "";
  return {
    keep: true,
    track,
    workFrom,
    croatian: cap(croatianAd && !hrNeeded ? "Ad in Croatian" : languageLevel(j, /croatian|hrvatsk/i) || (hrInTitle ? "Required (in title)" : "Required")),
    english: cap(enLevel) || (j.adLang === "en" ? "Ad in English" : ""),
    languageQuote: quote(j),
    flags,
  };
}

// "Work in Sofia, Bulgaria", "based in Athens" → the place.
function relocationPlace(j, text) {
  const m = /(?:work (?:in|from)|based in|relocat\w* to|move to|remote in|from) ((?:athens|thessaloniki|sofia|lisbon|porto|barcelona|madrid|bucharest|cluj|berlin|warsaw|krak[oó]w|dublin|amsterdam|istanbul|cairo|limassol|nicosia|malta|crete|rhodes|piraeus|greece|bulgaria|portugal|spain|romania|cyprus|poland|germany|ireland|turkey|egypt)(?:,? (?:greece|bulgaria|portugal|spain|romania|cyprus|poland|germany|ireland))?)/i.exec(text);
  if (!m) return "";
  return m[1].replace(/\b\w/g, (c) => c.toUpperCase());
}

const COUNTRIES = /\b(greece|bulgaria|portugal|spain|romania|cyprus|malta|poland|germany|ireland|netherlands|turkey|egypt|austria|slovenia|italy|luxembourg|belgium|france|czechia|hungary)\b/i;
function firstCountry(s) {
  const m = COUNTRIES.exec(String(s || ""));
  return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : "";
}

module.exports = { classify };
