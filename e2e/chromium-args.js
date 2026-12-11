/* Chromium's command-line switches (a fake microphone, autoplay), for a spec's launchOptions. WebKit's launcher on
   Linux stops with "Unknown option --autoplay-policy" and the test never starts (CI, Dec 10 2026), so a run of the
   WebKit projects alone, which playwright.config.js marks with FV_WEBKIT_ONLY, gets none. The specs that need a
   fake microphone stub getUserMedia in the page or skip themselves in WebKit. */
export const chromiumArgs = args => (process.env.FV_WEBKIT_ONLY ? [] : args);
