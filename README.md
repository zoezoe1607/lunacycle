# LunaCycle — Period & Moon Tracker

A private, installable phone app for tracking menstrual days, symptoms, moods, cycle predictions, and moon phases.

Built to match the fields in your Notion **Moon Phases** template, but without needing Notion, a backend, a paid API, or a deployment budget. Your app data stays in your browser's local storage unless you export it.

## Delivery plan

The token-efficient delivery workflow, follow-up sessions, progress log, changelog, and phase checklists live in [lunacycle-delivery/README.md](lunacycle-delivery/README.md). That folder is for local project management and is intentionally not included in the public deployment bundle.

## What it does

- Log bleeding days, flow, cramps, energy, symptoms, moods, exercise, meds, intimacy, and notes.
- Groups consecutive bleeding days into periods automatically.
- Estimates:
  - current cycle day
  - current cycle phase
  - next period
  - fertile window
  - estimated ovulation
  - next 3 cycles
- Calculates moon phases on-device — no moon API cost.
- Shows which moon phase each logged period started near.
- Works offline after the first load.
- Can be installed on your phone like an app.
- Imports/exports JSON backups.

## Important privacy note

Do **not** upload `notion-import.private.json` to GitHub or any public host.

That file contains the period data exported from your Notion workspace. The app code is safe to publish; the private import file is not. It is already listed in `.gitignore`, but still — don't drag it into a public website upload like a gremlin.

## Run it locally

From this folder:

```bash
python3 -m http.server 8080
```

Then open:

```text
http://localhost:8080
```

This is good for testing. For real phone installation, use the free HTTPS deployment below.

Run the lightweight prediction tests with:

```bash
node tests/prediction-tests.js
```

## Deploy for $0 with GitHub Pages

The local git repo is already initialized with only the public files committed (private data and internal docs are gitignored). Two ways to deploy:

### Option A — Push with git (fastest)

1. Create a free GitHub account if you don't already have one.
2. Create a new repository, for example `lunacycle`.
3. Run:

```bash
git remote add origin https://github.com/YOUR-USERNAME/lunacycle.git
git push -u origin main
```

4. Skip to **Turn on Pages** below.

### Option B — Upload through the GitHub website

1. Create a free GitHub account if you don't already have one.
2. Create a new public repository, for example `lunacycle`.
3. Upload these files/folders only:
   - `index.html`
   - `styles.css`
   - `app.js`
   - `manifest.webmanifest`
   - `sw.js`
   - `.nojekyll`
   - `assets/`
   - `tests/` (optional, for the prediction test harness)
   - `README.md` (optional, but useful for the repo)
4. Do **not** upload:
   - `notion-import.private.json`
   - `SYSTEM_INSTRUCTION.md`
   - `lunacycle-delivery/`

### Turn on Pages

1. In the repo, go to **Settings → Pages**.
2. Under **Build and deployment**, choose:
   - Source: **Deploy from a branch**
   - Branch: **main**
   - Folder: **/(root)**
3. Save and wait a minute or two.
4. GitHub will give you a URL like:

```text
https://YOUR-USERNAME.github.io/lunacycle/
```

That is your free hosted app.

## Install it on your phone

### iPhone

1. Open the GitHub Pages URL in **Safari**.
2. Tap **Share**.
3. Tap **Add to Home Screen**.
4. Open the new home-screen icon.

iOS usually does not show the app's built-in install button. That's Apple being Apple, not the app being broken.

### Android

1. Open the GitHub Pages URL in **Chrome**.
2. Tap the browser menu.
3. Tap **Install app** or **Add to Home Screen**.

## Import your Notion data on your phone

1. Move `notion-import.private.json` to your phone using a private method:
   - AirDrop to Files
   - iCloud Drive
   - another private storage app you trust
2. Install LunaCycle to your home screen first.
3. Open the installed app.
4. Go to **Data & settings**.
5. Tap **Import data**.
6. Choose `notion-import.private.json`.
7. Check the calendar and forecast.

On iPhone, do the import inside the installed home-screen app, not just Safari. iOS can treat home-screen app storage differently, and we are not playing storage roulette with your data.

After import, the data lives in the app's local storage on that phone. If you clear browser/site data, switch browsers, or switch devices, it will not magically follow you. Export a backup occasionally.

## Updating after deployment

If you change app files after deploying, bump `CACHE_NAME` in `sw.js` before uploading the new files. The service worker uses that cache name to know when to replace old cached files. If you forget, phones may keep serving the old app like stubborn little gremlins.

## How predictions work

The app calculates predictions from your logged period start dates:

- It finds the first day of each consecutive bleeding streak.
- It measures gaps between those start dates.
- It uses the median of recent usable cycles instead of a fragile average, because one weird gap can wreck an average.
- Cycle gaps outside 21–45 days are treated as unreliable for the median. If no usable gaps exist, it falls back to your manual cycle-length setting instead of trusting one suspicious gap.
- If the estimate is more than one full cycle old, the app calls it stale and asks you to log a new period start.
- Estimated ovulation is calculated as about 14 days before the next expected period.
- Fertile window is estimated as the 5 days before ovulation through about 1 day after.

Moon phases are calculated locally using the average synodic month. They are accurate enough for phase labels and pattern-spotting, but they are not a medical prediction engine. Research suggests any lunar association with menstrual timing is weak, inconsistent, or reduced in modern app-scale data — useful for reflection, not reliable personal prediction. See examples from [Science Advances](https://www.science.org/doi/10.1126/sciadv.adg9646) and [Fertility and Sterility](https://pubmed.ncbi.nlm.nih.gov/38206269/). The app shows moon phases alongside your data; it does **not** pretend the moon controls your uterus.

## Leaving Notion

LunaCycle is a replacement for Notion cycle tracking, not a companion to it. Migration is one-time:

1. Import `notion-import.private.json` (your historical data) once, on your phone.
2. Log everything new in LunaCycle from then on.
3. Export a JSON backup from the app occasionally.

There is no Notion sync, and none is planned — no tokens, no backend, no ongoing tie to Notion.

## Health disclaimer

This app is not medical advice, contraception, fertility treatment, or a diagnosis tool. Predictions are estimates based on logged history. If your cycle is consistently irregular, unusually painful, suddenly changes, or you think something is off, talk to a qualified clinician.
