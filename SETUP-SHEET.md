# Setting up the Google Sheet (about 5 minutes, once)

The crawler runs on GitHub twice a day and saves the jobs into this repository
(`out/jobs.json`). A small script inside your Google Sheet picks that file up
every hour and fills the tabs. You do this setup once.

## 1. GitHub token: skip this (the repository is public)

The sheet reads `out/jobs.json` straight from this repository. While the
repository is **public**, it needs no token: go on to step 2.

Only if you later make the repository **private**, the sheet needs permission:
on GitHub, your profile picture → **Settings** → **Developer settings** →
**Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
Pick *Only select repositories* → **job-search-tool**, and under *Repository
permissions* give only **Contents: Read-only**. Then run
**🔎 Job finder → Change data source** in the sheet and paste the token
(it starts with `github_pat_`).

## 2. Make the sheet and paste the script

1. Open <https://sheets.new> — a blank Google Sheet. Name it, e.g. **Jobs in Latvia**.
2. Menu **Extensions → Apps Script**. A code editor opens in a new tab.
3. Delete everything in the editor (`function myFunction() {}`), then paste the
   whole of [`sheet/Code.gs`](sheet/Code.gs) from this repository.
4. Click the 💾 **Save** icon. Name the project anything (e.g. *Job finder*).
5. In the toolbar's function dropdown pick **setup**, then **▶ Run**.
6. Google asks for permission ("Authorization required"):
   **Review permissions** → choose your account → *Google hasn't verified this
   app* → **Advanced** → **Go to Job finder (unsafe)** → **Allow**.
   (It says "unsafe" because it's your own script, not one from the Google store.
   It asks to edit this spreadsheet, fetch the jobs file from GitHub and run
   on a timer.)

## 3. Wait for it to finish

Setup asks nothing. Under the code, the **Execution log** shows its progress:
*Tabs ready* → *Hourly update installed* → *Updated: … new jobs*. Filling the
sheet takes a minute or two. When the log says *Execution completed*, go back
to the sheet: all tabs are filled. Done.

If the log shows a red error instead, copy it: that's what needs fixing.

## Day to day

- **Status** (first column) is a dropdown: New · Interested · Applied · Interview ·
  Offer · Rejected · Not for me. Set it to **Applied** and the job moves to
  **📋 My applications** at once, with today's date in *Applied on*.
- **Notes** and **Applied on** are yours too. Updates never overwrite them. Your
  columns have orange headers.
- **New** jobs are yellow, **Interested** green, **Not for me** greyed out and kept
  at the bottom.
- Every header has a filter button (▼), e.g. *Salary from (€)* ≥ 1500, or
  *On-site / remote* = Remote.
- **🔎 Job finder → Refresh now** (in the menu bar) pulls the latest data at once.
  The menu doesn't show in the phone app, but the hourly update works there too.
- **ℹ️ About** says when jobs were last collected and how many came from each site.

## If something goes wrong

- **"jobs.json not found"**: the crawler hasn't finished its first run yet, or the
  repository name is mistyped. Run *Set up / change data source* again.
- **"GitHub refused the token"**: only possible with a private repository. The
  token expired or was made for the wrong repository: make a new one (step 1) and
  run *Set up* again; it replaces the old one.
- **Nothing new for days**: on GitHub, open the repository → **Actions** →
  *Collect jobs* to see whether the runs are failing.
