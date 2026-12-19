# Job finder (Latvia)

Reads every public job ad on **cv.lv**, **cvmarket.lv** and **ss.lv** twice a day,
works out **which languages each job needs**, merges the same job posted on several
sites into one row, and fills a **Google Sheet** with tabs ordered by how
English-friendly the job is:

| Tab | What's in it |
|---|---|
| 🇬🇧 **English only** | Ad in English or English is the working language; Latvian/Russian not asked for |
| 🇬🇧+🇱🇻 **Latvian a plus** | English wanted; Latvian or Russian "an advantage" |
| 🇱🇻 **Latvian required** | English wanted, but Latvian or Russian is a must |
| 📋 **My applications** | Everything you set to Applied / Interview / Offer / Rejected |
| 🏢 **Companies & contacts** | One row per employer: people named in their ads, HR e-mail from their website, website |
| 🗄 **Archive** | Ads that were taken down (kept 60 days) |
| ℹ️ **About** | Last run, counts per site, how the sorting works |

Jobs that never mention English and aren't written in English are left out (the
About tab shows how many).

Every job row has: title (linked to the ad), company, salary (gross/net, per month
or hour), location, on-site/hybrid/remote, English / Latvian / Russian
(required · a plus · not needed), the exact sentence from the ad about languages,
contact person, e-mail, phone, how to apply, posted date, deadline, a link to
read the ad in English, the company website and a short summary. **Status**,
**Notes** and **Applied on** are your own columns and are never overwritten.

No accounts, no logins, nothing that can get banned: public pages only. ss.lv
hides phone numbers behind a click on purpose, so those rows link to the ad
instead. LinkedIn isn't included because it needs a login.

## Setup

- **The sheet:** see [SETUP-SHEET.md](SETUP-SHEET.md) (about 10 minutes, once).
- **The crawler** runs by itself on GitHub Actions
  ([`.github/workflows/crawl.yml`](.github/workflows/crawl.yml)) at about 07:15 and
  14:15 Rīga time. *Actions → Collect jobs → Run workflow* runs it now.

## Run it yourself

Needs Node.js 18+; nothing to install.

```bash
node find-jobs.js
```

That writes `out/jobs.json` (what the sheet reads) and `out/jobs.csv`. The first
run reads every ad (~15–25 min); after that only new ones are read (a few minutes).

## How the language sorting works

`lib/lang.js` reads the ad bullet by bullet, in English, Latvian and Russian:

- *"Fluent English and Latvian, Russian is a plus"* → English required, Latvian
  required, Russian a plus
- *"Latviešu valodas zināšanas (angļu valoda – priekšrocība)"* → Latvian required,
  English a plus
- Everything under a heading like *Nice to have:* / *Priekšrocības:* counts as "a plus";
  *We offer: English courses* is ignored.
- *"our Latvian portfolio"* is not a language requirement.

When it's unsure, the job goes in the more English-friendly tab with a ⚠ note, so
nothing good gets buried. Examples: an ad that is only an image, or an ad written
in Latvian that wants English but says nothing about Latvian.

## Croatian-speaker jobs

`find-croatian.js` looks for jobs that need **Croatian** and that someone living in Latvia can actually take. It reads himalayas.app, Workable's job search, EURES (europa.eu, vacancies that require Croatian) and mojposao.hr (remote jobs only). The filter (`lib/croatian/classify.js`) is strict:

- **🇭🇷 Croatian · from Latvia:** Croatian is a working language, the job is remote, and Latvia is allowed (no country limit, or the EU / Europe / anywhere). Remote jobs from Croatian employers that don't say whether you can work from abroad are marked ⚠.
- **🇭🇷 Croatian · move abroad:** Croatian *and* English are asked for and the job is in another country, usually Greece, Bulgaria or Romania. "Relocation help" means the ad offers flights, housing or a relocation package. The same job re-posted by several agencies or for several countries becomes one row.
- **Left out** (counted on the About tab with the reason): Croatian only as a country in a list, remote jobs only for people living in Croatia or another single country, hybrid or on-site jobs in Croatia, hands-on jobs mislabelled "remote", and jobs done in another language (e.g. German support).

It runs right after `find-jobs.js` in the same GitHub job and writes `out/croatian.json`; `state/mojposao.json` remembers which mojposao.hr jobs were already checked.

## Remote jobs from anywhere

`find-remote.js` collects fully remote jobs from himalayas.app (only jobs open to people living in Latvia), We Work Remotely, RemoteOK and Remotive, posted in the last 30 days. The filter (`lib/remote/classify.js`) keeps a job only if the board allows anyone, Europe/EU/EMEA or Latvia, **and** the ad text does not take that back. Left out, with the reason counted on the About tab:

- jobs only for the US, UK, Canada, Asia, LATAM… (board label, country list or job title);
- ads that say you must live in a certain country, need US work authorisation, US working hours, or a US licence (nurses, therapists);
- hybrid or office-day jobs, sales territories ("– West"), jobs needing a language besides English, and ads not in English.

Kept jobs go to the **🌍 Remote · from anywhere** tab. "Work from" says who may apply; flags mark contract/freelance work, AI-training gigs and US companies that may not really hire abroad. It writes `out/remote.json`.

## Files

```
find-jobs.js            the run: collect → classify → merge → out/jobs.json
lib/sources/*.js        one collector per site
lib/lang.js             which languages a job needs, and the tab it goes in
lib/salary.js           salary from free text (ss.lv)
lib/dedupe.js           same job on several sites → one row
lib/companies.js        contacts per company, HR e-mail from company websites
lib/cache.js            ads already read are not fetched again
sheet/Code.gs           the Google Sheet side (Apps Script)
state/                  caches kept between runs (committed by the workflow)
out/                    jobs.json + jobs.csv
```
