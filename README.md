# brew-lab

Brewing app, fridge controller, and brew records.

## Brew lab (the app)

A static, installable web app (PWA) served by GitHub Pages:

- Home page: https://dkuncick.github.io/brew-lab/
- App: https://dkuncick.github.io/brew-lab/app/
- Privacy policy: https://dkuncick.github.io/brew-lab/privacy.html

Runs entirely in the browser, works offline once loaded, installs as an app on Windows and Mac (Chrome or Edge), Android (Chrome, Edge, Samsung Internet) and iPhone/iPad (Safari: Share, Add to Home Screen). The app address shows an install screen for the current browser on first visit. No server. Data is kept on each device and synced through the user's Google Drive (`drive.file` scope) as plain JSON and CSV files in a **Brew lab** folder.

Features: Plan (recipe, IBU, style water guidance, malt substitutes, brew sheet), Brew day (guided steps, timers, measurements), Fermentation, Review (predicted vs measured, calibration), equipment profile, batch record (grain, hops, yeast, other), water calculator (salt solve, mash pH proton balance, acid dose, brew-day trim), lab notebook (timestamped readings, predicted vs measured), yeast page (pitch rate, liquid pack viability, starter steps and timeline, dry yeast sachets and rehydration, slurry repitch, per-batch yeast log and strain history), per-batch shopping list, Drive sync, backup export and restore.

### Layout

```
site/                 site root, deployed to GitHub Pages
  index.html          home page
  privacy.html        privacy policy (linked from the Google OAuth consent screen)
  site.css, fonts/, icons/
  app/                the PWA
    index.html        shell and styles
    chem.js           chemistry engine (pure functions, SI units)
    yeast.js          yeast engine (pitch rate, viability, starter growth)
    styles.js         water guidance by style family (ion and mash pH ranges)
    records.js        structure check of stored, restored and synced records
    safety.js         browser detection for install steps and the data-safety indicator
    app.js            views
    store.js          local-first document store (localStorage)
    drive.js          Google Identity Services sign-in and Drive sync
    config.js         public config: Google OAuth client ID (not a secret)
    sw.js             service worker (offline cache)
    manifest.webmanifest
tests/
  chem.test.js        chemistry
  yeast.test.js       yeast
  brew.test.js        IBU, strike water, calibration, style families
  safety.test.js      browser detection, install steps
  security.test.js    content security policy, record check, pinned workflow actions
  drive-sync.e2e.js   two-device sync against an in-memory Drive (Playwright; serves site/ itself)
  batch-record.e2e.js brew-day readings, kept equipment values, clean copy (Playwright)
  safeguards.e2e.js   damaged records, dose limits, content security policy, Disconnect (Playwright)
.github/workflows/pages.yml   tests on every pull request and push; deploy of site/ to Pages after tests pass on main
package.json          npm test, npm run e2e
```

### Tests

```
npm ci
npm test                                   # unit tests
npx playwright install --with-deps chromium
npm run e2e                                # end-to-end Drive sync and batch record
```

### Deployment

GitHub Actions (`.github/workflows/pages.yml`) runs both test suites on every pull request, so each PR shows a pass or fail check. A push to `main` runs the same tests and, only if they pass, uploads `site/` and deploys it to GitHub Pages. A failing test leaves the live site unchanged. Pages source: Settings → Pages → Build and deployment → Source: GitHub Actions.

### Releasing a change

Bump `APP_VERSION` in `site/app/app.js` and `VERSION` in `site/app/sw.js` together, and write one line on what changed in `NEWS` (a test checks this). Installed copies pick up the new version on the next open.

### Rules

- No secrets in this repository. The Google client ID is public by design. The Home Assistant address and webhook ID for Send to fridge are entered in the app and kept in the private Google Drive folder and on the devices; the exported backup file leaves them out.
- No IP addresses, hostnames or home address in committed files.
- Brew data lives in Google Drive, not here.

## Fridge controller

ESP32 with ESPHome, optionally reported to Home Assistant. Wiring drawings, 3D print files, firmware, Home Assistant setup, pin map and tests: [firmware/fridge-controller](firmware/fridge-controller/).

## License

Copyright © 2026 dkuncick. Licensed under the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0): free to use, modify and share for any noncommercial purpose; commercial use is not licensed. Full terms and third-party licenses in [LICENSE](LICENSE).
