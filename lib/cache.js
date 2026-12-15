"use strict";
// Per-ad cache: an ad already read (and not changed since) is not fetched
// again. Entries for ads that have disappeared are dropped when saved.
// Lives in state/cache.json, committed back to the repo by the workflow.
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "..", "state", "cache.json");
// Bump when the language detector or the job fields change, so every ad is
// re-read and re-classified once.
const SCHEMA = 4;

function open() {
  let data = {};
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (raw.schema === SCHEMA) data = raw.entries || {};
  } catch {}
  const touched = new Set();
  return {
    get(key, version) {
      const e = data[key];
      if (!e || e.v !== version) return null;
      touched.add(key);
      return e.job;
    },
    put(key, version, job) {
      data[key] = { v: version, job };
      touched.add(key);
    },
    // Keep an untouched entry only if its source failed this run (so one bad
    // run doesn't throw away everything we know about that site).
    save(failedSources = []) {
      const keep = {};
      for (const [k, e] of Object.entries(data)) {
        if (touched.has(k) || failedSources.some((s) => k.startsWith(s + ":"))) keep[k] = e;
      }
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify({ schema: SCHEMA, entries: keep }));
    },
  };
}

module.exports = { open };
