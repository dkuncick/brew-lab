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
    // In-app browsers (Android WebView, iOS app views, Facebook/Instagram/Google app): no install.
    const webview = /; wv\)/.test(ua) || /FBAN|FBAV|Instagram|Line\/|GSA\/|Snapchat/.test(ua) || (ios && /AppleWebKit/.test(ua) && !/Safari\//.test(ua));
    if (webview) browser = 'webview';
    else if (/Focus\//.test(ua) || /Klar\//.test(ua)) browser = 'focus';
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
    // How this browser installs: 'prompt' (one-tap dialog), 'ios' (Share → Add to Home Screen), 'other'.
    const install = standalone ? 'installed' : !ios && ['chrome', 'edge', 'samsung', 'opera'].includes(browser) ? 'prompt' : ios && browser === 'safari' ? 'ios' : 'other';
    return { ua, os, browser, mobile, standalone, risk, install };
  }

  // Installation steps for this browser, as short HTML-free lines.
  function installSteps(e) {
    if (e.standalone) return ['Running as an installed app.'];
    if (e.browser === 'webview') return ['This page is open inside another app, which cannot install web apps.', `Copy the app address and open it in ${e.os === 'ios' ? 'Safari' : 'Chrome'}.`];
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

  // Data status: one line for the sidebar and Settings, plus the single next step.
  // s: { linked: Drive connected on this device, syncState: Drive status.state, hasClient: client ID available }
  // next: 'connect' | 'signin' | 'retry' | null
  function level(e, s = {}) {
    const st = s.syncState;
    if (s.linked) {
      if (st === 'ok') return { id: 'synced', label: 'Saved to Google Drive', detail: 'Batches are kept on this device and in Google Drive.', next: null };
      if (st === 'busy') return { id: 'synced', label: 'Syncing with Google Drive', detail: 'Copying changes to Google Drive.', next: null };
      if (st === 'offline') return { id: 'device', label: 'Offline: saved on this device', detail: 'Changes are copied to Google Drive when the connection returns.', next: null };
      if (st === 'error') return { id: e.risk ? 'risk' : 'device', label: 'Drive sync failed', detail: 'Changes since the last sync are only on this device.', next: 'retry' };
      return { id: e.risk ? 'risk' : 'device', label: 'Drive sign-in needed', detail: 'Changes since the last sync are only on this device until sign-in.', next: 'signin' };
    }
    const next = s.hasClient === false ? null : 'connect';
    if (e.risk) return { id: 'risk', label: 'Data at risk: not backed up', detail: e.browser === 'focus' ? 'Firefox Focus erases site data when it closes.' : 'Firefox can erase site data on close or when history is cleared, depending on its settings.', next };
    return { id: 'device', label: 'Not backed up', detail: e.standalone ? 'Saved in the installed app on this device only.' : 'Saved in this browser only; clearing browsing data erases it.', next };
  }

  g.Safety = { env, installSteps, level };
})(typeof window !== 'undefined' ? window : globalThis);
