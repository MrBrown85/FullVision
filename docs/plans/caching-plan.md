# Caching: a Fast Repeat Visit, and No One Left on Old Code

The plan for S19-C5, C6 and C7 (2026-11-12). The full plan, with its measurements and the option table, is in git history.

## Built and released

- Step 1, the read-only live check: `scripts/check-live-caching.mjs`.
- Step 2, option (e): the edge function runs on HTML only (PR 1289).
- Step 3, option (d): an install keeps files whose fingerprint is unchanged (PR 1290; `scripts/sw-fingerprints.mjs`, `sw.js` `precacheKeepingUnchanged`).
- Step 6, option (a) with the guard: the worker answers a page's files from its saved copy when the page names the worker's release (PR 1419, released in PR 1439 on 2026-11-13; `sw.js`, "The saved copy first"; `scripts/sw-release-pages.mjs`). Every way out is the network, as before. `node scripts/check-repeat-visit.mjs --expect-no-files` checks it on the live site.
- The security headers moved into `netlify.toml` in one step (Dec 3 2026).
- Option (b), hashed file names, came with the Vite build (`docs/decisions/2026-12-11-vite.md`). Option (c), a short cache with stale-while-revalidate, is not recommended: it mixes old and new files after a release.

## Left

- **Step 4.** Now that (e) works, the install can fetch with `cache: 'no-cache'` instead of `'reload'` (`sw.js`), so a file missing from the old cache becomes a 304, not a download. Proof: `tests/sw-precache.test.js` and `e2e/sw-keep-unchanged.spec.js`.
- **Step 5, close the on-demand mix. Needs Colin.** When `shared/auto-update.js` knows a newer version has taken over, opening Reports does a full page load at a safe moment instead of fetching scripts; otherwise as today. Proof: a browser test that releases a new build while a tab is open and checks that Reports runs one version. Unsure: whether Vite's hashed files still leave this mix.

## Not proven

- Safari on an iPhone or iPad: the guard needs the browser's id for a page to match when the page and its files are fetched. If it does not, the worker uses the network: as fast as before, no faster.
- Real school Wi-Fi and Chromebook speeds, and whether managed Chromebooks keep the browser's copy between sign-ins.

Escape hatch for any release: Ctrl+Shift+R skips the worker for one load. Never send `Clear-Site-Data: "storage"`: it would wipe the outbox.
