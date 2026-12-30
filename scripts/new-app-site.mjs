// How the new web app is served: its settings, the headers on every answer, and its addresses. The build writes these for
// Netlify (env.js, _headers and _redirects in dist-app/), and the browser tests' server sends the same headers, so what
// the live policy would block is blocked in the tests too.
//
// Every page is the same file, so nothing runs on the server for it: the page holds no script of its own, and the policy
// allows only this site's files. Today's site has scripts written into its pages, so it needs a fresh code for each one
// (netlify/edge-functions/inject-env.js).

/** Where error reports go: the host in shared/sentry-init.js's address. */
const REPORTS = 'https://o4511109636685824.ingest.de.sentry.io';

/** @typedef {{ url: string, key: string, isTrial: boolean, hasPhoneApp?: boolean }} Site */

/** @param {Record<string, string | undefined>} env @returns {Site} */
export function siteFrom(env) {
  const { SUPABASE_URL: url = '', SUPABASE_KEY: key = '', FV_TRIAL, FV_SITE } = env;
  // A policy names the server exactly, so a wildcard or a ";" here must never reach it.
  if (!/^https:\/\/[a-z0-9.-]+$/.test(url) || !key)
    throw new Error('The new web app needs SUPABASE_URL (https://…, nothing after the name) and SUPABASE_KEY.');
  return { url, key, isTrial: FV_TRIAL === '1', hasPhoneApp: FV_SITE === 'new' };
}

/** What the page reads as it starts (shared/supabase.ts, data-api/trial.ts, data-api/phoneApp.ts). The key is the public one. @param {Site} site */
export const settingsFile = ({ url, key, isTrial, hasPhoneApp }) =>
  `window.__ENV = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_KEY: key, TRIAL: isTrial, ...(hasPhoneApp && { PHONE_APP: true }) })};\n`;

/** @param {Site} site @returns {Record<string, string>} */
export const headersFor = ({ url, isTrial }) => ({
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    // The page's parts set sizes and places on themselves as they draw.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    // And a Help video, from the videos' own site (netlify/edge-functions/inject-env.js).
    "media-src 'self' blob: https://fullvision-help-video.netlify.app",
    "font-src 'self'",
    `connect-src 'self' ${url} ${url.replace('https', 'wss')} ${REPORTS}`,
    "worker-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join('; '),
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  ...(isTrial ? { 'X-Robots-Tag': 'noindex, nofollow' } : {}),
});

/** The two that run WebAssembly, and nothing else may: one turns a recording the browser can't play into one it can
    (vendor/opus/opus.wasm), and one writes a recording's words out (vendor/transformers/). Each is a worker, with a policy of
    its own in place of the page's: today's for the first, word for word (netlify.toml). Today's site sends none with the
    second, which leaves it open to everything, so here it has the first's. */
const WASM_WORKERS = ['/shared/audio-squeeze-worker.js', '/shared/transcribe-worker.js'];
const WASM_POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'none'";

/** What one address is answered with. @param {Site} site @param {string} path @returns {Record<string, string>} */
export const headersAt = (site, path) => ({
  ...headersFor(site),
  ...(WASM_WORKERS.includes(path) ? { 'Content-Security-Policy': WASM_POLICY } : {}),
});

/** Netlify's _headers file. A built file is named after its contents, so a browser keeps it for a year. Netlify has a
    browser check everything else for a new copy each time. @param {Site} site */
export const headersFile = site =>
  ['/*', ...Object.entries(headersFor(site)).map(([name, value]) => `  ${name}: ${value}`)].join('\n') +
  '\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n' +
  WASM_WORKERS.map(path => `${path}\n  Content-Security-Policy: ${WASM_POLICY}\n`).join('');

/** Netlify's _redirects file. A real file is served as it is. A built file that is gone says so, and any other address
    is the one page, whose router reads it. */
export const REDIRECTS = '/assets/*  /404.html  404\n/*  /app/index.html  200\n';

/** The new app's own addresses (app/pages.ts, app/routes.tsx), for the day it is served at fullvision.ca beside what stays
    there: the front page, the student page, today's phone app, Help, Privacy and the owner's page. */
export const APP_PAGES = [
  '/login.html',
  '/dashboard',
  '/assignments',
  '/assignments/new',
  '/bulletins',
  '/observations',
  '/observations/starters',
  '/gradebook',
  '/reports',
  '/student',
  '/settings',
  '/class-settings',
  '/quizzes',
  '/add-work',
];
/** Today's own page for a computer. Sent on with 302, which no browser keeps, so today's app can be served again. */
const LEFT_PAGE = '/teacher/app.html';

/** fullvision.ca's _redirects once the new app is there. Netlify reads these before the rules in netlify.toml, which still
    say what every other address is. */
export const ONE_SITE_REDIRECTS =
  [...APP_PAGES.map(page => `${page}  /app/index.html  200`), `${LEFT_PAGE}  /dashboard  302`].join('\n') + '\n';

/** The page addresses the new app's service worker answers for. Beside other pages it leaves theirs alone: with no internet, or
    a slow line, a student would else be shown the teacher's app at /s/. /launch.html, where a Home Screen copy opens, is a page
    of its own that picks the phone app or this one, as this app does when that page can't be had. @param {boolean} isOneSite */
export const pagesKept = isOneSite =>
  isOneSite
    ? `^(?:${[...APP_PAGES, LEFT_PAGE, '/launch.html'].map(page => page.replaceAll('.', '\\.')).join('|')})/?(?:\\?|$)`
    : '';

/** For a built file that is gone. No page is ever answered with this. */
export const NOT_HERE = '<!doctype html><title>Not Found</title>\n';
