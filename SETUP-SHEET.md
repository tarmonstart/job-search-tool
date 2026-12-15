# Setting up the Google Sheet (about 10 minutes, once)

The crawler runs on GitHub twice a day and saves the jobs into this repository
(`out/jobs.json`). A small script inside your Google Sheet picks that file up
every hour and fills the tabs. You do this setup once.

## 1. Make a GitHub token (only because the repository is private)

The sheet needs permission to read one file from this private repository.

1. On GitHub: your profile picture → **Settings** → **Developer settings** →
   **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. **Token name:** `job sheet`. **Expiration:** 1 year (or longer if offered).
3. **Repository access:** *Only select repositories* → pick **job-search-tool**.
4. **Permissions** → *Repository permissions* → **Contents: Read-only**.
   Nothing else.
5. **Generate token** and copy it (it starts with `github_pat_`). Keep the tab
   open; you paste it in step 3.

This token can only *read* this one repository. It can't change anything, and it
can't see your other repositories.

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

## 3. Answer the two questions

Switch back to the **sheet** tab; two boxes appear there:

1. **Repository:** `tarmonstart/job-search-tool` → OK
2. **Token:** paste the `github_pat_…` token → OK

The tabs are created and filled with jobs (this takes up to a minute). Done.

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
- **"GitHub refused the token"**: the token expired or was made for the wrong
  repository. Make a new one (step 1) and run *Set up* again; it replaces the old one.
- **Nothing new for days**: on GitHub, open the repository → **Actions** →
  *Collect jobs* to see whether the runs are failing.
