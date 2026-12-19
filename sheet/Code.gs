/**
 * Job finder — Google Sheet side.
 *
 * Paste this whole file into the sheet's Extensions → Apps Script editor and
 * run "setup" once (see SETUP-SHEET.md). From then on, every hour, the sheet
 * checks whether the crawler on GitHub has published new jobs and, if so,
 * fills the tabs. Your own columns — Status, Notes, Applied on — are never
 * overwritten.
 */

// ---------------------------------------------------------------------------
// Tabs and columns
// ---------------------------------------------------------------------------

var TABS = {
  t1: '🇬🇧 English only',
  t2: '🇬🇧+🇱🇻 Latvian a plus',
  t3: '🇱🇻 Latvian required',
  hr1: '🇭🇷 Croatian · from Latvia',
  hr2: '🇭🇷 Croatian · move abroad',
  rw: '🌍 Remote · from anywhere',
  apps: '📋 My applications',
  companies: '🏢 Companies & contacts',
  archive: '🗄 Archive',
  about: 'ℹ️ About',
};
var JOB_TABS = ['t1', 't2', 't3', 'hr1', 'hr2', 'rw', 'apps', 'archive'];
var LIST_TABS = ['t1', 't2', 't3', 'hr1', 'hr2', 'rw'];

var STATUSES = ['New', 'Interested', 'Applied', 'Interview', 'Offer', 'Rejected', 'Not for me'];
var APPLIED = { Applied: 1, Interview: 1, Offer: 1, Rejected: 1 };

// key, header, width, user-owned?
var COLS = [
  ['status', 'Status', 95, true],
  ['title', 'Job title', 260],
  ['company', 'Company', 170],
  ['category', 'Category', 170],
  ['salary', 'Salary', 150],
  ['location', 'Location', 130],
  ['remote', 'On-site / remote', 95],
  ['workFrom', 'Work from', 150],
  ['english', 'English', 90],
  ['latvian', 'Latvian', 90],
  ['russian', 'Russian', 90],
  ['croatian', 'Croatian', 100],
  ['check', '⚠ Check', 150],
  ['contactName', 'Contact person', 140],
  ['contactEmail', 'Email', 200],
  ['contactPhone', 'Phone', 120],
  ['contactRole', 'Contact is', 120],
  ['apply', 'How to apply', 160],
  ['notes', 'Notes', 200, true],
  ['appliedOn', 'Applied on', 90, true],
  ['found', 'Found', 85],
  ['posted', 'Posted', 85],
  ['deadline', 'Deadline', 85],
  ['englishLevel', 'English level', 90],
  ['quote', 'What the ad says about languages', 320],
  ['workTime', 'Work time', 110],
  ['contactSource', 'Contact found in', 110],
  ['otherContacts', 'Other contacts in the ad', 170],
  ['url', 'Ad', 60],
  ['alsoOn', 'Same job also on', 140],
  ['translate', 'Read in English', 80],
  ['website', 'Company website', 160],
  ['summary', 'Summary', 360],
  ['salaryFrom', 'Salary from (€)', 80],
  ['source', 'Source', 85],
  ['id', 'ID', 80],
];
var C = {};
COLS.forEach(function (c, i) { C[c[0]] = i; });
var NCOL = COLS.length;

var COMPANY_COLS = [
  ['name', 'Company', 220],
  ['openJobs', 'Open English-friendly jobs', 90],
  ['tier1', '🇬🇧', 45],
  ['tier2', '🇬🇧+🇱🇻', 55],
  ['tier3', '🇱🇻', 45],
  ['agency', 'Recruitment agency?', 90],
  ['contacts', 'People / contacts named in their ads', 300],
  ['websiteEmail', 'E-mail from their website', 200],
  ['websitePhone', 'Phone from their website', 120],
  ['contactPage', 'Found on page', 160],
  ['website', 'Website', 180],
  ['regNo', 'Reg. no.', 100],
  ['titles', 'Their jobs', 360],
  ['notes', 'Your notes', 220, true],
  ['key', 'Key', 80],
];

// ---------------------------------------------------------------------------
// Menu, setup, triggers
// ---------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔎 Job finder')
    .addItem('Refresh now', 'refreshNow')
    .addSeparator()
    .addItem('Change data source', 'changeSource')
    .addToUi();
}

// Where the crawler publishes its results. "Change data source" in the menu
// overrides it (for a fork or a private copy).
var DEFAULT_REPO = 'tarmonstart/job-search-tool';

// Run this once from the Apps Script editor (▶ Run). It asks nothing: it makes
// the tabs, installs the hourly update and fills the sheet. Progress and any
// error appear in the editor's "Execution log" below the code.
function setup() {
  var props = PropertiesService.getDocumentProperties();
  if (!props.getProperty('REPO')) props.setProperty('REPO', DEFAULT_REPO);
  console.log('Data source: ' + props.getProperty('REPO'));
  ensureTabs_();
  console.log('Tabs ready.');
  // One hourly check; it only rewrites the sheet when the crawler published something new.
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'checkForUpdates') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('checkForUpdates').timeBased().everyHours(1).create();
  console.log('Hourly update installed. Fetching jobs…');
  var res = sync_(true);
  console.log(res);
  try { SpreadsheetApp.getActive().toast(res, 'Job finder', 10); } catch (e) {}
  if (/^Could not/.test(res)) throw new Error(res);
  return res;
}

// Menu: point the sheet at another repository (and token, for a private one).
function changeSource() {
  var ui = SpreadsheetApp.getUi();
  var props = PropertiesService.getDocumentProperties();
  var repo = ui.prompt(
    'Job finder: where is the data?',
    'GitHub repository as owner/name. Now: ' + (props.getProperty('REPO') || DEFAULT_REPO),
    ui.ButtonSet.OK_CANCEL
  );
  if (repo.getSelectedButton() !== ui.Button.OK) return;
  var r = repo.getResponseText().trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
  if (r) props.setProperty('REPO', r);
  var tok = ui.prompt(
    'GitHub token (only for a PRIVATE repository)',
    'Paste a fine-grained token with read-only "Contents" access to that one repository.\n' +
      'Leave empty if the repository is public' +
      (props.getProperty('TOKEN') ? ' — or to keep the token you saved before.' : '.'),
    ui.ButtonSet.OK_CANCEL
  );
  if (tok.getSelectedButton() === ui.Button.OK && tok.getResponseText().trim()) {
    props.setProperty('TOKEN', tok.getResponseText().trim());
  }
  ui.alert('Job finder', sync_(true), ui.ButtonSet.OK);
}

function refreshNow() {
  SpreadsheetApp.getActive().toast('Fetching the latest jobs…', 'Job finder', 5);
  var res = sync_(true);
  SpreadsheetApp.getActive().toast(res, 'Job finder', 8);
}

function checkForUpdates() {
  sync_(false);
}

// ---------------------------------------------------------------------------
// Instant reactions to your edits
// ---------------------------------------------------------------------------

function onEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  var name = sh.getName();
  var tabKey = keyOfTab_(name);
  if (!tabKey || JOB_TABS.indexOf(tabKey) < 0) return;
  if (e.range.getColumn() !== C.status + 1 || e.range.getNumRows() !== 1 || e.range.getRow() < 2) return;
  var status = String(e.value || '');
  var row = e.range.getRow();
  if (APPLIED[status]) {
    var dateCell = sh.getRange(row, C.appliedOn + 1);
    if (!dateCell.getValue()) dateCell.setValue(new Date()).setNumberFormat('yyyy-mm-dd');
    if (tabKey !== 'apps') moveRow_(sh, row, tab_('apps'));
  }
}

function moveRow_(from, row, to) {
  var range = from.getRange(row, 1, 1, NCOL);
  var vals = range.getValues()[0];
  var forms = range.getFormulas()[0];
  var merged = vals.map(function (v, i) { return forms[i] || retext_(v); });
  to.insertRowBefore(2);
  to.getRange(2, 1, 1, NCOL).setValues([merged]);
  from.deleteRow(row);
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

function sync_(force) {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) return 'Another update is running — try again in a minute.';
  try {
    var payload = fetchPayload_('out/jobs.json');
    // The Croatian list is optional: if it cannot be read, its tabs stay as they are.
    var hr = null;
    try { hr = fetchPayload_('out/croatian.json'); } catch (e) { console.warn('croatian.json: ' + e.message); }
    // So is the remote-jobs list.
    var rem = null;
    try { rem = fetchPayload_('out/remote.json'); } catch (e) { console.warn('remote.json: ' + e.message); }
    var stamp = payload.generatedAt + '|' + (hr ? hr.generatedAt : '-') + '|' + (rem ? rem.generatedAt : '-');
    var props = PropertiesService.getDocumentProperties();
    if (!force && props.getProperty('LAST_GENERATED') === stamp) return 'Already up to date.';
    if (!payload.jobs || !payload.jobs.length) return 'The crawler returned no jobs — the sheet was left as it was.';
    // Read the rows first: ensureTabs_ may rewrite headers of an older layout.
    var existing = readExisting_();
    ensureTabs_();
    var n = writeJobs_(payload, existing, hr, rem);
    writeCompanies_(payload);
    writeAbout_(payload, n, hr, rem);
    props.setProperty('LAST_GENERATED', stamp);
    var total = payload.jobs.length + (hr ? hr.jobs.length : 0) + (rem ? rem.jobs.length : 0);
    return 'Updated: ' + n.newJobs + ' new job' + (n.newJobs === 1 ? '' : 's') + ', ' + total + ' open in total.';
  } catch (err) {
    console.error(err);
    return 'Could not update: ' + err.message;
  } finally {
    lock.releaseLock();
  }
}

function fetchPayload_(file) {
  var props = PropertiesService.getDocumentProperties();
  var repo = props.getProperty('REPO') || DEFAULT_REPO;
  var headers = { Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' };
  var token = props.getProperty('TOKEN');
  if (token) headers.Authorization = 'Bearer ' + token;
  var url = 'https://api.github.com/repos/' + repo + '/contents/' + file + '?ref=main';
  var res = UrlFetchApp.fetch(url, { headers: headers, muteHttpExceptions: true });
  var code = res.getResponseCode();
  if (code === 404) throw new Error(file + ' not found in ' + repo + ' (wrong name, private repo without a token, or the crawler has not run yet).');
  if (code === 401 || code === 403) throw new Error('GitHub refused the token (' + code + '). Make a new one and enter it in 🔎 Job finder → Change data source.');
  if (code !== 200) throw new Error('GitHub answered ' + code + '.');
  return JSON.parse(res.getContentText('UTF-8'));
}

// Read every job row we already have, wherever it is.
function readExisting_() {
  var map = {};
  JOB_TABS.forEach(function (k) {
    var sh = SpreadsheetApp.getActive().getSheetByName(TABS[k]);
    if (!sh) return;
    var last = sh.getLastRow();
    if (last < 2) return;
    // Columns are matched by their header, so a sheet made with an older
    // column layout is read correctly (and rewritten in the current one).
    var width = sh.getLastColumn();
    var headers = sh.getRange(1, 1, 1, width).getValues()[0];
    var srcCol = COLS.map(function (c) { return headers.indexOf(c[1]); });
    var range = sh.getRange(2, 1, last - 1, width);
    var vals = range.getValues();
    var forms = range.getFormulas();
    for (var i = 0; i < vals.length; i++) {
      var cells = srcCol.map(function (j) {
        if (j < 0) return '';
        // Text read back has lost its protective apostrophe: add it again.
        return forms[i][j] || retext_(vals[i][j]);
      });
      var id = String(cells[C.id] || '').replace(/^'/, '');
      if (!id) continue;
      // An id Sheets stored as a number has lost its leading zeros.
      if (/^\d+$/.test(id) && id.length < 10) id = ('0000000000' + id).slice(-10);
      cells[C.id] = "'" + id;
      map[id] = { tab: k, cells: cells };
    }
  });
  return map;
}

function writeJobs_(payload, existing, hr, rem) {
  var today = Utilities.formatDate(new Date(), 'Europe/Riga', 'yyyy-MM-dd');
  var rows = { t1: [], t2: [], t3: [], hr1: [], hr2: [], rw: [], apps: [], archive: [] };
  var seen = {};
  var newJobs = 0;
  var jobs = payload.jobs.concat(hr ? hr.jobs : [], rem ? rem.jobs : []);
  var sources = {};
  [payload, hr, rem].forEach(function (p) { if (p) Object.keys(p.sources || {}).forEach(function (s) { sources[s] = p.sources[s]; }); });

  jobs.forEach(function (j) {
    seen[j.id] = 1;
    var old = existing[j.id];
    var cells = jobCells_(j);
    if (old) {
      cells[C.status] = old.cells[C.status] || 'New';
      cells[C.notes] = old.cells[C.notes];
      cells[C.appliedOn] = old.cells[C.appliedOn];
      cells[C.found] = old.cells[C.found] || today;
    } else {
      cells[C.status] = 'New';
      cells[C.found] = today;
      newJobs++;
    }
    var dest = APPLIED[cells[C.status]] ? 'apps' : typeof j.tier === 'number' ? 't' + j.tier : j.tier;
    rows[dest].push(cells);
  });

  // Jobs no longer online.
  var failedSources = {};
  Object.keys(sources).forEach(function (s) { if (!sources[s].ok) failedSources[s] = 1; });
  Object.keys(existing).forEach(function (id) {
    if (seen[id]) return;
    var old = existing[id];
    var cells = old.cells.slice();
    // A site that failed this run: keep its jobs where they were.
    if (failedSources[cells[C.source]] && old.tab !== 'archive') { rows[old.tab].push(cells); return; }
    // The Croatian list could not be read this time: keep its rows.
    if (!hr && /^'?hr/.test(String(cells[C.id])) && old.tab !== 'archive') { rows[old.tab].push(cells); return; }
    if (!rem && /^'?rw/.test(String(cells[C.id])) && old.tab !== 'archive') { rows[old.tab].push(cells); return; }
    var gone = /removed from the site on (\d{4}-\d{2}-\d{2})/i.exec(String(cells[C.check]));
    var goneDate = gone ? gone[1] : today;
    if (!gone) cells[C.check] = 'Ad removed from the site on ' + today + (cells[C.check] ? '; ' + cells[C.check] : '');
    if (APPLIED[cells[C.status]]) { rows.apps.push(cells); return; }
    // Archive keeps 60 days, longer if you wrote a note.
    var age = (Date.parse(today) - Date.parse(goneDate)) / 864e5;
    if (age > 60 && !cells[C.notes]) return;
    rows.archive.push(cells);
  });

  var order = { New: 0, Interested: 1, '': 2, Applied: 0, Interview: 0, Offer: 0, Rejected: 3, 'Not for me': 9 };
  var byFound = function (a, b) {
    var oa = order[a[C.status]] != null ? order[a[C.status]] : 2;
    var ob = order[b[C.status]] != null ? order[b[C.status]] : 2;
    if (oa !== ob) return oa - ob;
    var f = dateStr_(b[C.found]).localeCompare(dateStr_(a[C.found]));
    return f || dateStr_(b[C.posted]).localeCompare(dateStr_(a[C.posted])) ||
      String(a[C.company]).localeCompare(String(b[C.company])) || String(a[C.id]).localeCompare(String(b[C.id]));
  };
  LIST_TABS.forEach(function (k) { rows[k].sort(byFound); });
  rows.apps.sort(function (a, b) { return dateStr_(b[C.appliedOn]).localeCompare(dateStr_(a[C.appliedOn])); });
  rows.archive.sort(function (a, b) { return String(b[C.check]).localeCompare(String(a[C.check])); });

  Object.keys(rows).forEach(function (k) { writeRows_(tab_(k), rows[k], NCOL); });
  return { newJobs: newJobs, t1: rows.t1.length, t2: rows.t2.length, t3: rows.t3.length, hr1: rows.hr1.length, hr2: rows.hr2.length, rw: rows.rw.length, apps: rows.apps.length, archive: rows.archive.length };
}

function jobCells_(j) {
  var c = new Array(NCOL);
  for (var i = 0; i < NCOL; i++) c[i] = '';
  c[C.title] = link_(j.url, j.title + (j.adsCount > 1 ? '  (' + j.adsCount + ' ads)' : ''));
  c[C.company] = txt_(j.company);
  c[C.salary] = salaryText_(j);
  c[C.location] = txt_(j.location);
  c[C.remote] = txt_(j.remote);
  c[C.workFrom] = txt_(j.workFrom);
  c[C.croatian] = txt_(j.croatian);
  c[C.english] = txt_(j.english + (j.englishWorking ? ' (working language)' : ''));
  c[C.latvian] = txt_(j.latvian);
  c[C.russian] = txt_(j.russian);
  c[C.check] = txt_(j.flags);
  c[C.contactName] = txt_(j.contactName);
  c[C.contactEmail] = txt_(j.contactEmail);
  c[C.contactPhone] = txt_(j.contactPhone);
  c[C.contactRole] = txt_(j.contactRole);
  c[C.apply] = j.applyUrl ? link_(j.applyUrl, j.applyMethod) : txt_(j.applyMethod);
  c[C.posted] = txt_(j.published);
  c[C.deadline] = txt_(j.deadline);
  c[C.englishLevel] = txt_(j.englishLevel);
  c[C.quote] = txt_(j.languageQuote);
  c[C.category] = txt_(j.category);
  c[C.workTime] = txt_(j.workTime);
  c[C.contactSource] = txt_(j.contactSource);
  c[C.otherContacts] = txt_(j.otherContacts);
  c[C.url] = link_(j.url, 'Open');
  c[C.alsoOn] = j.alsoOn && j.alsoOn.length ? link_(j.alsoOn[0], hostOf_(j.alsoOn[0]) + (j.alsoOn.length > 1 ? ' +' + (j.alsoOn.length - 1) : '')) : '';
  c[C.translate] = /en/.test(j.adLanguages || '') ? '' : link_('https://translate.google.com/translate?sl=auto&tl=en&u=' + encodeURIComponent(j.url), 'Translate');
  c[C.website] = j.companyWebsite ? link_(j.companyWebsite, hostOf_(j.companyWebsite)) : '';
  c[C.summary] = txt_(j.summary);
  c[C.salaryFrom] = j.salaryPeriod === 'month' && j.salaryFrom ? j.salaryFrom : '';
  c[C.source] = txt_(j.source);
  c[C.id] = "'" + j.id; // always text: some ids look like numbers (0720669002)
  return c;
}

function salaryText_(j) {
  if (j.salaryText) return j.salaryText;
  if (j.salaryFrom == null && j.salaryTo == null) return 'Not stated';
  var f = function (n) { return n == null ? '' : '€' + (n % 1 ? n.toFixed(2) : n.toLocaleString('en-US')); };
  var range = j.salaryFrom != null && j.salaryTo != null ? f(j.salaryFrom) + '–' + f(j.salaryTo).replace('€', '')
    : j.salaryFrom != null ? 'from ' + f(j.salaryFrom) : 'up to ' + f(j.salaryTo);
  return range + ' /' + (j.salaryPeriod || 'month') + (j.salaryGross ? ' ' + j.salaryGross.toLowerCase() : '');
}

function writeCompanies_(payload) {
  var sh = tab_('companies');
  var n = COMPANY_COLS.length;
  var notesCol = 13, keyCol = 14;
  var notes = {};
  var last = sh.getLastRow();
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, n).getValues().forEach(function (r) {
      if (r[keyCol]) notes[r[keyCol]] = { notes: retext_(r[notesCol]), name: r[0] };
    });
  }
  var rows = [];
  var listed = {};
  (payload.companies || []).forEach(function (c) {
    listed[c.key] = 1;
    rows.push([
      txt_(c.name), c.openJobs, c.tier1 || '', c.tier2 || '', c.tier3 || '', c.isAgency ? 'Yes' : '',
      txt_(c.contacts), txt_(c.websiteEmail), txt_(c.websitePhone),
      c.contactPage ? link_(c.contactPage, hostOf_(c.contactPage)) : '',
      c.website ? link_(c.website, hostOf_(c.website)) : '', c.regNo ? "'" + c.regNo : '', txt_(c.jobTitles),
      notes[c.key] ? notes[c.key].notes : '', c.key,
    ]);
  });
  // Companies you wrote notes about stay, even with no open jobs.
  Object.keys(notes).forEach(function (k) {
    if (listed[k] || !notes[k].notes) return;
    var r = [];
    for (var i = 0; i < n; i++) r.push('');
    r[0] = txt_(notes[k].name); r[1] = 0; r[notesCol] = notes[k].notes; r[keyCol] = k;
    rows.push(r);
  });
  writeRows_(sh, rows, n);
}

// "   IT & software  ·  218" lines, in the crawler's category order.
function categoryCounts_(payload) {
  var count = {};
  payload.jobs.forEach(function (j) { count[j.category] = (count[j.category] || 0) + 1; });
  var order = payload.categories || Object.keys(count).sort();
  return order.filter(function (c) { return count[c]; }).map(function (c) {
    return ['   ' + c, count[c]];
  });
}

// The Croatian part of the About tab.
function croatianAbout_(hr, n) {
  var lines = [['', ''], ['Croatian-speaker jobs', '']];
  if (!hr) return lines.concat([['   Not available', 'The Croatian list could not be read this time; its tabs were left as they were.']]);
  var when = Utilities.formatDate(new Date(hr.generatedAt), 'Europe/Riga', 'yyyy-MM-dd HH:mm');
  lines.push(['   Last collected', when + ' (Rīga time)']);
  Object.keys(hr.sources || {}).forEach(function (s) {
    var x = hr.sources[s];
    lines.push(['   ' + s, x.ok ? x.ads + ' ads read, ' + x.kept + ' kept' : 'FAILED this run, its jobs were kept as they were']);
  });
  lines.push(['   🇭🇷 Croatian · from Latvia', n.hr1]);
  lines.push(['   🇭🇷 Croatian · move abroad', n.hr2]);
  var dropped = hr.counts && hr.counts.dropped || {};
  Object.keys(dropped).sort(function (a, b) { return dropped[b] - dropped[a]; }).forEach(function (r) {
    lines.push(['   Left out: ' + r, dropped[r]]);
  });
  return lines.concat([
    ['🇭🇷 Croatian · from Latvia', 'Croatian is a working language, the job is remote, and Latvia is allowed: no country limit, or the EU / Europe / anywhere. Remote jobs from Croatian employers that do not say whether you can work from abroad are marked ⚠: ask before applying.'],
    ['🇭🇷 Croatian · move abroad', 'Croatian and English are both asked for, and the job is in another country (often Greece, Bulgaria or Romania). "relocation help" means the ad offers flights, housing or a relocation package. Most of these come through recruitment agencies, and one job is often posted many times; those copies are merged into one row.'],
    ['Left out', 'Jobs where Croatian is only a country in a list, remote jobs only for people living in Croatia or another single country, hybrid and on-site jobs in Croatia, and jobs done in another language (for example German support).'],
  ]);
}

// The remote-jobs part of the About tab.
function remoteAbout_(rem, n) {
  var lines = [['', ''], ['Remote jobs from anywhere', '']];
  if (!rem) return lines.concat([['   Not available', 'The remote list could not be read this time; its tab was left as it was.']]);
  var when = Utilities.formatDate(new Date(rem.generatedAt), 'Europe/Riga', 'yyyy-MM-dd HH:mm');
  lines.push(['   Last collected', when + ' (Rīga time)']);
  Object.keys(rem.sources || {}).forEach(function (s) {
    var x = rem.sources[s];
    lines.push(['   ' + s, x.ok ? x.ads + ' ads read, ' + (x.recent != null ? x.recent + ' from the last ' + rem.counts.maxAgeDays + ' days, ' : '') + x.kept + ' kept' : 'FAILED this run, its jobs were kept as they were']);
  });
  lines.push(['   🌍 Remote · from anywhere', n.rw]);
  var dropped = rem.counts && rem.counts.dropped || {};
  // Group "Only for USA", "Only for UK"… so the list stays short.
  var grouped = {};
  Object.keys(dropped).forEach(function (r) {
    var g = /^Only for /.test(r) ? 'Only for people in another country or region (board says so)' :
      /^Title names another place/.test(r) ? 'Title names another country or region' :
      /another language/.test(r) ? 'Needs another language besides English' : r;
    grouped[g] = (grouped[g] || 0) + dropped[r];
  });
  Object.keys(grouped).sort(function (a, b) { return grouped[b] - grouped[a]; }).forEach(function (r) {
    lines.push(['   Left out: ' + r, grouped[r]]);
  });
  return lines.concat([
    ['🌍 Remote · from anywhere', 'Fully remote jobs, posted in the last ' + rem.counts.maxAgeDays + ' days, that a person living in Latvia may take, in English. "Work from" says who may apply: Anywhere, Europe, or a list of countries that includes Latvia.'],
    ['Left out', 'Jobs only for the US, UK, Canada and other places; ads whose text says you must live in a certain country, have US work authorisation or work US hours; hybrid jobs; jobs needing a language besides English; US-licensed health jobs; ads not in English.'],
    ['Flags', '"Contract / freelance": you would invoice as self-employed (in Latvia: register as a self-employed person). "AI-training gig": project-based hourly work for AI companies. "US company": check they really hire abroad.'],
  ]);
}

function writeAbout_(payload, n, hr, rem) {
  var sh = tab_('about');
  sh.clear();
  var when = Utilities.formatDate(new Date(payload.generatedAt), 'Europe/Riga', 'yyyy-MM-dd HH:mm');
  var src = Object.keys(payload.sources || {}).map(function (s) {
    var x = payload.sources[s];
    return ['   ' + s, x.ok ? x.ads + ' ads read, ' + x.english + ' English-friendly' : 'FAILED this run — its jobs were kept as they were'];
  });
  var lines = [
    ['Job finder', ''],
    ['', ''],
    ['Jobs last collected', when + ' (Rīga time)'],
    ['Sheet last updated', Utilities.formatDate(new Date(), 'Europe/Riga', 'yyyy-MM-dd HH:mm')],
    ['', ''],
    ['Sources', ''],
  ].concat(src).concat([
    ['', ''],
    ['Jobs after merging duplicates', payload.counts.all],
    ['   🇬🇧 English only', n.t1],
    ['   🇬🇧+🇱🇻 Latvian a plus', n.t2],
    ['   🇱🇻 Latvian required', n.t3],
    ['   Left out (no sign English is wanted)', payload.counts.excluded],
    ['   📋 My applications', n.apps],
    ['   🗄 Archive', n.archive],
    ['', ''],
    ['Jobs per category', ''],
  ].concat(categoryCounts_(payload)).concat(croatianAbout_(hr, n)).concat(remoteAbout_(rem, n)).concat([
    ['', ''],
    ['How jobs are sorted into tabs', ''],
    ['🇬🇧 English only', 'The ad is in English, or English is the working language, and Latvian/Russian are not asked for (or are "not required").'],
    ['🇬🇧+🇱🇻 Latvian a plus', 'English is wanted and Latvian or Russian is "an advantage" / "nice to have". Also: ads written only in Latvian that ask for English but say nothing about Latvian (marked ⚠).'],
    ['🇱🇻 Latvian required', 'English is wanted, but Latvian or Russian is required.'],
    ['Left out', 'Ads that never mention English and are not written in English.'],
    ['⚠ Check', 'The tool was unsure: read the ad before you rely on the tab it is in.'],
    ['', ''],
    ['Your columns', 'Status, Notes and Applied on are yours: updates never overwrite them.'],
    ['Status', 'New → Interested → Applied → Interview → Offer / Rejected, or Not for me (greyed out; it stays hidden at the bottom even if the job is re-posted).'],
    ['', 'Setting Applied, Interview, Offer or Rejected moves the job to 📋 My applications at once and fills in "Applied on".'],
    ['Ads that disappear', 'Go to 🗄 Archive (kept 60 days; for ever if it has a note). Jobs you applied to stay in My applications, marked "Ad removed".'],
    ['Updates', 'The crawler runs twice a day on GitHub; this sheet checks for new data every hour. 🔎 Job finder → Refresh now forces it.'],
    ['Category', 'Every job has exactly one, chosen from its title (English, Latvian or Russian) and, if that is unclear, from the job site\'s own category. Filter the Category column (▼) to see one field.'],
  ]));
  sh.getRange(1, 1, lines.length, 2).setValues(lines);
  sh.getRange('A1').setFontSize(16).setFontWeight('bold');
  sh.getRange(1, 1, lines.length, 1).setFontWeight('bold');
  sh.setColumnWidth(1, 260);
  sh.setColumnWidth(2, 720);
  sh.getRange(1, 2, lines.length, 1).setWrap(true).setHorizontalAlignment('left');
}

// ---------------------------------------------------------------------------
// Sheet helpers
// ---------------------------------------------------------------------------

function ensureTabs_() {
  var ss = SpreadsheetApp.getActive();
  var order = ['t1', 't2', 't3', 'hr1', 'hr2', 'rw', 'apps', 'companies', 'archive', 'about'];
  order.forEach(function (k, i) {
    var sh = ss.getSheetByName(TABS[k]);
    if (!sh) {
      sh = ss.insertSheet(TABS[k], i);
      if (k === 'companies') formatTab_(sh, COMPANY_COLS, false);
      else if (k !== 'about') formatTab_(sh, COLS, true);
    } else if (k !== 'about') {
      // A tab with an older column layout: redo its headers and formatting.
      var cols = k === 'companies' ? COMPANY_COLS : COLS;
      var have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].join('|');
      var want = cols.map(function (c) { return c[1]; }).join('|');
      if (have !== want) {
        sh.showColumns(1, sh.getMaxColumns());
        formatTab_(sh, cols, k !== 'companies');
      }
    }
  });
  // Remove the empty default "Sheet1" once our tabs exist.
  ['Sheet1', 'Taulukko1', 'Lapa1', 'Лист1'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (s && s.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
}

function formatTab_(sh, cols, isJobs) {
  var n = cols.length;
  if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());
  if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
  if (sh.getMaxRows() < 500) sh.insertRowsAfter(sh.getMaxRows(), 500 - sh.getMaxRows());
  var header = sh.getRange(1, 1, 1, n);
  header.setValues([cols.map(function (c) { return c[1]; })])
    .setFontWeight('bold').setBackground('#1f3b57').setFontColor('#ffffff')
    .setWrap(true).setVerticalAlignment('middle');
  sh.setRowHeight(1, 42);
  cols.forEach(function (c, i) {
    sh.setColumnWidth(i + 1, c[2]);
    if (c[3]) sh.getRange(1, i + 1).setBackground('#b45309'); // your own columns stand out
  });
  sh.setFrozenRows(1);
  sh.setFrozenColumns(isJobs ? 2 : 1);
  var body = sh.getRange(2, 1, sh.getMaxRows() - 1, n);
  body.setVerticalAlignment('top').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  sh.hideColumns(n); // ID / key

  if (isJobs) {
    sh.getRange(2, C.salaryFrom + 1, sh.getMaxRows() - 1, 1).setNumberFormat('#,##0');
    [C.appliedOn, C.found, C.posted, C.deadline].forEach(function (col) {
      sh.getRange(2, col + 1, sh.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');
    });
    var statusRange = sh.getRange(2, C.status + 1, sh.getMaxRows() - 1, 1);
    statusRange.setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(true).build()
    );
    var all = sh.getRange(2, 1, sh.getMaxRows() - 1, n);
    var rule = function (status, bg, fg, strike) {
      var b = SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$A2="' + status + '"').setRanges([all]);
      if (bg) b.setBackground(bg);
      if (fg) b.setFontColor(fg);
      if (strike) b.setStrikethrough(true);
      return b.build();
    };
    sh.setConditionalFormatRules([
      rule('Not for me', null, '#9ca3af', true),
      rule('New', '#fff8db'),
      rule('Interested', '#e7f6e7'),
      rule('Interview', '#e0ecff'),
      rule('Offer', '#c9f2c9'),
      rule('Rejected', null, '#9ca3af'),
    ]);
  }
  if (!sh.getFilter()) sh.getRange(1, 1, sh.getMaxRows(), n).createFilter();
}

function writeRows_(sh, rows, n) {
  var need = rows.length + 1;
  if (sh.getMaxRows() < need + 50) sh.insertRowsAfter(sh.getMaxRows() - 1, need + 200 - sh.getMaxRows());
  var last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, n).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, n).setValues(rows);
}

function tab_(k) {
  var sh = SpreadsheetApp.getActive().getSheetByName(TABS[k]);
  if (!sh) { ensureTabs_(); sh = SpreadsheetApp.getActive().getSheetByName(TABS[k]); }
  return sh;
}

function keyOfTab_(name) {
  for (var k in TABS) if (TABS[k] === name) return k;
  return null;
}

// A value read from the sheet, made safe to write back.
function retext_(v) {
  return typeof v === 'string' ? txt_(v) : v;
}

// Text that Sheets must not read as a formula or a number ("+371 …", "-", "=").
function txt_(v) {
  if (v == null) return '';
  var s = String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function link_(url, label) {
  if (!url) return txt_(label);
  var q = function (s) { return String(s).replace(/"/g, '""'); };
  return '=HYPERLINK("' + q(url) + '","' + q(String(label).slice(0, 200)) + '")';
}

function hostOf_(url) {
  var m = /^https?:\/\/(?:www\.)?([^\/?#]+)/i.exec(String(url));
  return m ? m[1] : String(url);
}

function dateStr_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, 'Europe/Riga', 'yyyy-MM-dd');
  return String(v || '');
}
