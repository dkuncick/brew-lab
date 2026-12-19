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
docs/                 GitHub Pages site root
  index.html          home page
  privacy.html        privacy policy (linked from the Google OAuth consent screen)
  site.css, fonts/, icons/
  app/                the PWA
    index.html        shell and styles
    chem.js           chemistry engine (pure functions, SI units)
    yeast.js          yeast engine (pitch rate, viability, starter growth)
    styles.js         water guidance by style family (ion and mash pH ranges)
    safety.js         browser detection for install steps and the data-safety indicator
    app.js            views
    store.js          local-first document store (localStorage)
    drive.js          Google Identity Services sign-in and Drive sync
    config.js         public config: Google OAuth client ID (not a secret)
    sw.js             service worker (offline cache)
    manifest.webmanifest
tests/
  chem.test.js        node --test tests/chem.test.js
  yeast.test.js       node --test tests/yeast.test.js
  brew.test.js        node --test tests/brew.test.js (IBU, strike water, calibration, style families)
  safety.test.js      node --test tests/safety.test.js (browser detection, install steps)
  drive-sync.e2e.js   two-device sync against an in-memory Drive (Playwright)
```

### Releasing a change

Bump `APP_VERSION` in `docs/app/app.js` and `VERSION` in `docs/app/sw.js` together (a test checks this). Installed copies then offer a reload.

### Rules

- No secrets in this repository. The Google client ID is public by design. A Home Assistant token will be entered in the app and kept on the device only.
- No IP addresses, hostnames or home address in committed files.
- Brew data lives in Google Drive, not here.

## Fridge controller

Planned: ESP32 with ESPHome, reported to Home Assistant. Not in this repository yet.
