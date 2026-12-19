// Brew lab — browser detection for installation and data safety. Pure functions; no DOM writes.
// Batches live in the browser's localStorage. Some browsers erase it (Firefox Focus on every close;
// Firefox with "Delete cookies and site data when Firefox is closed"; private windows). An installed
// app (Chrome or Edge) or a Google Drive copy protects against that.
(function (g) {
  'use strict';
  // ua: navigator.userAgent; o: { standalone, platform, maxTouchPoints }
  function env(ua, o = {}) {
    ua = ua || '';
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (o.maxTouchPoints || 0) > 1);
    const android = /Android/.test(ua);
    const mobile = ios || android || /Mobile/.test(ua);
    let browser = 'other';
    if (/Focus\//.test(ua) || /Klar\//.test(ua)) browser = 'focus';
    else if (/FxiOS\//.test(ua) || /Firefox\//.test(ua)) browser = 'firefox';
    else if (/EdgA?\/|EdgiOS\//.test(ua)) browser = 'edge';
    else if (/SamsungBrowser\//.test(ua)) browser = 'samsung';
    else if (/OPR\/|Opera/.test(ua)) browser = 'opera';
    else if (/CriOS\/|Chrome\/|Chromium\//.test(ua)) browser = 'chrome';
    else if (/Safari\//.test(ua)) browser = 'safari';
    const os = ios ? 'ios' : android ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac OS X|Macintosh/.test(ua) ? 'mac' : /Linux|CrOS/.test(ua) ? 'linux' : 'other';
    const standalone = !!o.standalone;
    // Firefox and Firefox Focus: storage may be erased by browser settings or on close; no desktop install.
    const risk = !standalone && (browser === 'firefox' || browser === 'focus');
    return { ua, os, browser, mobile, standalone, risk };
  }

  // Installation steps for this browser, as short HTML-free lines.
  function installSteps(e) {
    if (e.standalone) return ['Running as an installed app.'];
    if (e.browser === 'focus') return ['Firefox Focus erases all site data when it closes, including batches.', 'Open the app address in Chrome, then menu ⋮ → Add to Home screen → Install.'];
    if (e.os === 'ios') return e.browser === 'safari'
      ? ['Share button → Add to Home Screen → Add.']
      : ['Open the app address in Safari, then Share button → Add to Home Screen → Add.'];
    if (e.os === 'android') {
      if (e.browser === 'chrome') return ['Menu ⋮ → Add to Home screen → Install (or Install app).'];
      if (e.browser === 'edge') return ['Menu … → Add to phone → Install.'];
      if (e.browser === 'samsung') return ['Menu ≡ → Add page to → Home screen.'];
      if (e.browser === 'firefox') return ['Firefox Focus erases site data when it closes; Firefox follows its own site-data settings.', 'Preferred: open the app address in Chrome, then menu ⋮ → Add to Home screen → Install.'];
      return ['Open the app address in Chrome, then menu ⋮ → Add to Home screen → Install.'];
    }
    if (e.browser === 'chrome') return ['Install icon at the right end of the address bar (monitor with a down arrow), or menu ⋮ → Cast, save and share → Install page as app.'];
    if (e.browser === 'edge') return ['App-available icon in the address bar, or menu … → Apps → Install this site as an app.'];
    if (e.browser === 'safari' && e.os === 'mac') return ['File → Add to Dock (Safari 17 or later).'];
    if (e.browser === 'firefox') return ['Firefox on desktop does not install web apps.', `Open the app address in ${e.os === 'mac' ? 'Chrome' : 'Edge or Chrome'}, then use the install icon at the right end of the address bar.`];
    return ['Open the app address in Chrome or Edge, then use the install icon at the right end of the address bar.'];
  }

  // Data-safety level for the sidebar indicator.
  // s: { linked: Drive connected on this device, syncState: Drive status.state, lastSync: ISO, persisted: bool|null }
  function level(e, s = {}) {
    if (s.linked && s.syncState === 'ok') return { id: 'synced', label: 'Copy in Google Drive', detail: 'Batches are saved on this device and in Google Drive.' };
    if (s.linked) return { id: e.risk ? 'risk' : 'device', label: s.syncState === 'signin' ? 'Drive sign-in needed' : 'Drive sync pending', detail: 'Changes since the last sync exist only on this device until Drive sync runs.' };
    if (e.risk) return { id: 'risk', label: 'Data at risk', detail: e.browser === 'focus' ? 'Firefox Focus erases site data when it closes.' : 'Firefox can erase site data on close or when history is cleared, depending on its settings.' };
    return { id: 'device', label: 'On this device only', detail: e.standalone ? 'Saved in the installed app on this device. Google Drive keeps a second copy.' : 'Saved in this browser only. Clearing browsing data erases it; Google Drive keeps a second copy.' };
  }

  g.Safety = { env, installSteps, level };
})(typeof window !== 'undefined' ? window : globalThis);
