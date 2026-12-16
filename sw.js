// scripts/build.sh replaces this with a name built from the deploy's commit,
// so every deploy starts a fresh cache. This value only applies when the
// source is served directly (local development).
const CACHE_NAME = 'fullvision-dev';

// What the worker saves at install, exactly as the pages request it (query
// strings included). Only what no page loads by a tag is written here: the
// pages and routes, files the app loads on demand, fonts and the Demo class's
// pictures. Every local file login.html, teacher/app.html and
// teacher-mobile/index.html load by <script src> or <link href> is added when
// the site is built (scripts/sw-precache.mjs), so a new script tag needs no
// line here. Served from source (npm run dev) the list is only this part.
const PRECACHE_URLS = [
  '/',
  '/login.html',
  // The typeface's italic file (assets/fonts/README.md): no page names it, but
  // italic text offline is still Inter. shared/fonts.css and the upright file come from the pages.
  '/assets/fonts/InterVariable-Italic-4.1.woff2',
  // Demo Mode's sample class: the Inbox's thumbnails and the sample bulletins' pages, so an offline Demo draws them.
  // (The other full-size sample pages open from the network; they are about 2 MB together.)
  '/assets/sample-work/cell-lab-cece-1-thumb.jpg',
  '/assets/sample-work/cell-lab-fatima-1-thumb.jpg',
  '/assets/sample-work/cell-lab-fatima-2-thumb.jpg',
  '/assets/sample-work/cell-lab-jas-1-thumb.jpg',
  '/assets/sample-work/cell-lab-jordan-1-thumb.jpg',
  '/assets/sample-work/cell-lab-liam-1-thumb.jpg',
  '/assets/sample-work/cell-lab-mateo-1-thumb.jpg',
  '/assets/sample-work/cell-lab-noor-1-thumb.jpg',
  '/assets/sample-work/cell-lab-noor-2-thumb.jpg',
  '/assets/sample-work/cell-lab-priya-1-thumb.jpg',
  '/assets/sample-work/cell-lab-sam-1-thumb.jpg',
  '/assets/sample-work/light-lab-aiden-1-thumb.jpg',
  '/assets/sample-work/light-lab-ines-1-thumb.jpg',
  '/assets/sample-work/light-lab-liv-1-thumb.jpg',
  '/assets/sample-work/light-lab-marcus-1-thumb.jpg',
  '/assets/sample-work/light-lab-maya-1-thumb.jpg',
  '/assets/sample-work/light-lab-sofia-1-thumb.jpg',
  '/assets/sample-work/light-lab-sofia-2-thumb.jpg',
  // The To Grade stack's top sheet is the page itself (the thumbnail first), so Light Refraction Lab's pages are
  // kept whole too (about 440 KB).
  '/assets/sample-work/light-lab-aiden-1.jpg',
  '/assets/sample-work/light-lab-ines-1.jpg',
  '/assets/sample-work/light-lab-liv-1.jpg',
  '/assets/sample-work/light-lab-marcus-1.jpg',
  '/assets/sample-work/light-lab-maya-1.jpg',
  '/assets/sample-work/light-lab-sofia-1.jpg',
  '/assets/sample-work/light-lab-sofia-2.jpg',
  '/assets/sample-bulletins/cell-board-1.svg',
  '/assets/sample-bulletins/cell-theory-1.svg',
  '/assets/sample-bulletins/cell-theory-2.svg',
  // Demo Mode's sample picture on a quiz question (T6).
  '/assets/sample-quiz/bean-trial.svg',
  '/curriculum_by_course.json',
  '/curriculum_crosswalk.json',
  '/launch.html',
  // The PDF reader's library and worker (vendor/pdfjs/README.md), so a PDF
  // chosen offline still becomes pages. Fetched only when a PDF is opened,
  // but cached here at install like the other vendor files. The scan
  // decoders, fonts and character maps beside them are cached when first
  // used.
  '/vendor/pdfjs/pdf.min.js',
  '/vendor/pdfjs/pdf.worker.min.js',
  // Making a recording smaller on the device (shared/audio-squeeze.js, slice A12): its worker and what the
  // worker loads. libopus itself (vendor/opus/opus.wasm, 310 KB) is not here: it is fetched the first time a
  // recording is squeezed, so a visitor who never records never downloads it.
  '/shared/audio-squeeze-worker.js',
  '/shared/audio-squeeze-pcm.js',
  '/shared/audio-squeeze-stream.js',
  '/shared/audio-squeeze-resample.js',
  '/shared/audio-squeeze-webm.js',
  '/shared/audio-squeeze-read.js',
  '/shared/audio-squeeze-opus.js',
  // Sentry's SDK (vendor/sentry/README.md), loaded by shared/sentry-init.js on the first error to report.
  '/vendor/sentry/bundle.min.js',
  // The EPUB handout reader's unzip (vendor/fflate/README.md), loaded the first time a book is opened.
  '/vendor/fflate/fflate.min.js',
  '/s/keyboard-settle.js',
  '/s/home-screen-card.js',
  '/s/home-screen-card.css',
  '/shared/writing-paste-lines.js',
  '/shared/writing-paste.js',
  '/s/writing-edit.js',
  '/s/writing-keys.js',
  '/s/writing-view.js',
  '/s/writing-drafts.js',
  '/s/writing.js',
  '/s/writing.css',
  '/s/writing-returned.js',
  // Fetched the first time a Word file is chosen (docs/plans/word-files-plan.md), so one chosen offline
  // still becomes writing.
  '/shared/word-writing.js',
  '/shared/word-equations.js',
  '/vendor/mammoth/mammoth.browser.min.js',
  '/s/feedback.js',
  '/s/handouts.js',
  '/s/reflect.js',
  // Teacher desktop
  '/teacher/app.html',
  '/teacher/report-sheets.js',
  '/teacher/report-issues.js',
  '/shared/comment-bank.js',
  // Demo Mode's sample class (DEFAULT_COURSES) is read from this file on
  // every start, never from the saved classes, so an offline start needs
  // it. The address is exactly the one shared/data-demo.js _loadSeedScript imports.
  '/shared/seed-data.js',
  // The saved class copies in IndexedDB (shared/class-copies.js enable): imported when a teacher signs in, so an offline
  // start opens a class from its copy.
  '/shared/class-copies-idb.js',
  '/shared/class-copies-db.js',
  '/shared/bank-core-competencies.js',
  // Loaded on demand, never by a page's tags, and needed offline: without
  // them an offline teacher gets other words, not an error. Generate drafts
  // from each course set's wording (comment-bank.js loadSets); printed Tag
  // Rubrics and the level hovers on both apps use the bank's four
  // descriptors (competency-wording.js loadBank); the class's Excel export
  // needs its library (export-all.js).
  '/shared/bank-sets.js',
  '/shared/bank-proficiency.js',
  '/vendor/exceljs.min.js',
  '/teacher/report-qn-browse-cases.js',
  '/teacher/report-qn-voice-observations.js',
  '/teacher/report-qn-motion.js',
  '/teacher/report-wc-parts.js',
  '/teacher/report-wc-look.js',
  '/teacher/report-wc-boxes-more.js',
  '/teacher/report-wc-boxes.js',
  '/teacher/report-wc-habits.js',
  '/teacher/report-wc-draw.js',
  '/teacher/report-wc-comment.js',
  '/teacher/report-wc-class.js',
  '/teacher/report-wc-card.js',
  '/teacher/report-wc-host.js',
  '/teacher/report-wc-env.js',
  '/teacher/report-wc-act.js',
  '/teacher/report-wc.js',
  '/teacher/report-questionnaire.js',
  '/teacher/grade-report.js',
  '/teacher/report-preview.js',
  '/vendor/qrcode.js',
  // Sticker sheets (B4): jsQR and the worker that reads with it, fetched only when a scan is read.
  '/vendor/jsqr/jsQR.js',
  '/shared/scan-label-worker.js',
  '/teacher/report-feedback.js',
  '/teacher/report-feedback-cards.js',
  '/teacher/report-feedback-recording.js',
  '/teacher/report-one.js',
  '/teacher/report-one-panel.js',
  '/teacher/report-one-opts.js',
  '/teacher/report-one-page.js',
  '/teacher/report-one-comment.js',
  '/teacher/report-one-word-ops.js',
  '/teacher/report-one-words.js',
  '/teacher/report-one-copy.js',
  '/teacher/report-one-undo.js',
  '/teacher/report-one-zoom.js',
  '/teacher/report-one-head.js',
  '/teacher/report-print-paper.js',
  '/teacher/report-print-box.js',
  '/teacher/report-toolbar.js',
  '/teacher/grades-print.js',
  '/teacher/rubric-library.js',
  '/teacher/rubric-bank.js',
  '/teacher/grading-setup-copy.js',
  '/teacher/grading-setup-copy-dialog.js',
  '/teacher/page-reports.js',
  // Teacher mobile
  '/teacher-mobile/index.html',
];

// The desktop app's pages (teacher/router.js _routes). Each is app.html under
// another address, so one cached copy serves them all: the copy is stored as
// /teacher/app.html, and an offline reload of /gradebook?course=… gets it.
const APP_SHELL = '/teacher/app.html';
const APP_ROUTES = [
  '/dashboard',
  '/assignments',
  '/student',
  '/gradebook',
  '/bulletins',
  '/observations',
  '/observations/starters',
  '/reports',
];

function isAppRoute(url) {
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname;
  return url.origin === self.location.origin && APP_ROUTES.includes(path);
}

// The address a page of this site is cached under, the one PRECACHE_URLS
// names: the desktop app's routes share app.html; a folder is its
// index.html (/teacher-mobile/ is /teacher-mobile/index.html, as the server
// serves it); the query string is dropped, since the server sends the same
// page for any query (/login.html?demo=1 is /login.html). Without this, the
// phone app, opened as /teacher-mobile/, and Demo Mode, opened as
// /login.html?demo=1, missed the precached copies offline.
function pageKey(url) {
  if (url.origin !== self.location.origin) return url.href;
  if (isAppRoute(url)) return APP_SHELL;
  return url.pathname.length > 1 && url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
}

// scripts/build.sh replaces this line in dist/sw.js with each precached
// file's fingerprint (scripts/sw-fingerprints.mjs): { address: SHA-256 of the
// file in base64 }. HTML pages have none. null (the source, served directly
// in development and by tests) installs exactly as before fingerprints.
const PRECACHE_FINGERPRINTS = null;

// Where a finished install records the fingerprints it was built with, inside
// its own cache, for the next version's install to read. Written last, so a
// cache that has it is complete.
const FINGERPRINTS_KEY = '/__sw-precache-fingerprints.json';

// Whether a response's Content-Type fits the address it answered. The host
// can answer a script's address with an HTML error, sign-in or quota page and
// status 200; keeping that would break the app until the next release. Only
// the media type is compared (no "; charset="), in any case. A missing type is
// refused for scripts, stylesheets and pages, and accepted for the rest. An
// address of a kind not listed here is accepted.
function typeFitsAddress(address, contentType) {
  const url = new URL(address, self.location.origin);
  const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1];
  const type = (contentType || '').split(';')[0].trim().toLowerCase();
  if (ext === undefined) {
    // A page route (the app shell's addresses, "/" or a folder) is a page.
    return isAppRoute(url) || url.pathname.endsWith('/') ? type === 'text/html' : true;
  }
  switch (ext.toLowerCase()) {
    case 'js':
    case 'mjs':
      return /^(text|application)\/(x-)?(java|ecma)script$/.test(type);
    case 'css':
      return type === 'text/css';
    case 'html':
      return type === 'text/html';
    case 'json':
      return !type || /^application\/(.+\+)?json$/.test(type);
    case 'svg':
      return !type || type === 'image/svg+xml';
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'webp':
    case 'gif':
    case 'avif':
    case 'ico':
      return !type || type.startsWith('image/');
    case 'woff':
    case 'woff2':
    case 'ttf':
    case 'otf':
      return (
        !type ||
        /^(font\/|application\/(x-)?font|application\/vnd\.ms-fontobject$|application\/octet-stream$)/.test(type)
      );
    default:
      return true;
  }
}

// A response fit to keep for this address: OK, and a type that fits it. Logs
// one warning naming the address and the type received when it does not.
function isFitToKeep(response, address) {
  if (!response || !response.ok) return false;
  const type = response.headers.get('Content-Type');
  if (typeFitsAddress(address, type)) return true;
  console.warn('Service worker: not keeping ' + address + '. It answered with ' + (type || 'no type') + '.');
  return false;
}

async function sha256(buffer) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

// Whether a response's bytes are the ones a fingerprint names. The response
// itself is left unread, to be stored or handed on.
async function hasFingerprint(response, want) {
  return (await sha256(await response.clone().arrayBuffer())) === want;
}

// One file for an install, or an error. The answer must be OK, of a type that
// fits the address and, for a file with a fingerprint, the bytes this release
// was built with. Status 200 and a script's type do not make it this
// release's file: a server or a cache on the way can answer with the previous
// release's bytes while a release goes out, and that copy would then be
// served on every load until the next release. A file whose bytes do not
// match is asked for once more under an address no cache has seen; still
// wrong, it fails the install. A page has no fingerprint (each answer carries
// its own nonce); one that names another release fails the install too.
async function downloadForInstall(url) {
  const want = PRECACHE_FINGERPRINTS ? PRECACHE_FINGERPRINTS[url] : null;
  const response = await fetch(new Request(url, { cache: 'reload' }));
  if (!isFitToKeep(response, url)) throw new Error('Service worker: ' + url + ' is not the file it should be.');
  if (!want) {
    const release = await releaseNamedBy(response);
    if (release && release !== CACHE_NAME) throw new Error('Service worker: ' + url + ' is from another release.');
    return response;
  }
  if (await hasFingerprint(response, want)) return response;
  const again = await fetch(
    new Request(url + (url.includes('?') ? '&' : '?') + 'sw=' + encodeURIComponent(want), { cache: 'reload' }),
  );
  if (isFitToKeep(again, url) && (await hasFingerprint(again, want))) return again;
  console.warn('Service worker: not keeping ' + url + ". Its bytes are not this release's.");
  throw new Error('Service worker: ' + url + " is not this release's file.");
}

async function downloadAll(cache, urls) {
  // Like addAll, nothing is stored if any download fails, is not a 200, has a
  // type that does not fit or is not this release's bytes. So this version
  // never takes over with a page where a script should be, or with another
  // release's file among its own, and the previous one keeps working.
  // It ends when the last download does, failed or not, so whoever waits on it
  // (waitUntil) keeps the worker awake for all of its requests.
  const settled = await Promise.allSettled(urls.map(downloadForInstall));
  const failed = settled.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
  const responses = settled.map(result => result.value);
  await Promise.all(responses.map((response, i) => cache.put(urls[i], response)));
}

// The other versions' caches that finished an install with fingerprints,
// newest first. A cache from a worker without fingerprints, or one whose
// install never finished, has no record and is never copied from.
async function previousCaches() {
  const found = [];
  for (const name of (await caches.keys()).filter(key => key !== CACHE_NAME).reverse()) {
    try {
      const cache = await caches.open(name);
      const record = await cache.match(FINGERPRINTS_KEY);
      const files = record && (await record.json()).files;
      if (files && typeof files === 'object') found.push({ cache, files });
    } catch {
      // An unreadable record: that cache is not used.
    }
  }
  return found;
}

// A stored copy fit to keep: a complete 200 from this site for exactly this
// address (query string included), not opaque, partial or redirected.
function isWholeCopy(response, url) {
  return (
    !!response &&
    response.status === 200 &&
    response.type === 'basic' &&
    !response.redirected &&
    response.url === new URL(url, self.location.origin).href
  );
}

// Copy url from a previous cache when the old version recorded the same
// fingerprint and the stored bytes themselves hash to it. True when copied;
// false sends the address to the download list.
async function keepUnchanged(cache, sources, url) {
  const want = PRECACHE_FINGERPRINTS[url];
  if (!want) return false;
  for (const source of sources) {
    if (source.files[url] !== want) continue;
    try {
      const stored = await source.cache.match(url);
      if (!isWholeCopy(stored, url) || !isFitToKeep(stored, url)) continue;
      // The copy put in the cache is the same stream as the bytes hashed.
      const copy = stored.clone();
      if ((await sha256(await stored.arrayBuffer())) !== want) continue;
      await cache.put(url, copy);
      return true;
    } catch {
      // Any error: download it instead.
    }
  }
  return false;
}

async function precacheKeepingUnchanged() {
  const cache = await caches.open(CACHE_NAME);
  const sources = await previousCaches();
  const kept = await Promise.all(PRECACHE_URLS.map(url => keepUnchanged(cache, sources, url)));
  await downloadAll(
    cache,
    PRECACHE_URLS.filter((url, i) => !kept[i]),
  );
  await cache.put(
    FINGERPRINTS_KEY,
    new Response(JSON.stringify({ files: PRECACHE_FINGERPRINTS }), {
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

// Install: pre-cache all app files. Built, it copies the files that did not
// change from the previous version's cache and downloads the rest; any failed
// download fails the install, so this version never takes over with a partial
// cache and the previous one keeps working.
self.addEventListener('install', event => {
  event.waitUntil(
    (PRECACHE_FINGERPRINTS
      ? precacheKeepingUnchanged()
      : caches.open(CACHE_NAME).then(cache => downloadAll(cache, PRECACHE_URLS))
    ).then(() => self.skipWaiting()),
  );
});

// Activate: clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Store a fresh copy only if it's a real success from this site. Caching an
// error page (a Netlify 503, a 404) would replace the good copy and serve the
// error offline, or until the next deploy.
function cacheIfGood(request, response) {
  if (!response || !response.ok || response.type !== 'basic') return;
  // The page still gets what the host sent; the cache does not keep a type
  // that does not fit the address.
  if (!isFitToKeep(response, response.url || (typeof request === 'string' ? request : request.url))) return;
  // Keeping a copy must never cost the page its answer.
  try {
    const clone = response.clone();
    caches
      .open(CACHE_NAME)
      .then(cache => cache.put(request, clone))
      .catch(() => {});
  } catch {
    // Not kept.
  }
}

// ── The saved copy first, with a guard (docs/plans/caching-plan.md, (a)) ──
//
// A file this release's install saved is answered from that copy without
// asking the network, but only for a page known to belong to this release.
// Pages are always asked of the network first, and each names its release in
// a tag scripts/build.sh fills in with this worker's cache name:
//   <meta name="fv-release" content="fullvision-…" />
// The worker reads that tag from the page it hands to the browser and
// remembers it under the browser's id for that page. A file is answered from
// the saved copy only when all of these hold; anything else takes the network
// first, as every request did before:
//   - the address has a fingerprint: the install saved it and it is not a
//     page (the source, served directly, has none, so nothing changes there);
//   - the page asking is one this worker handed over, and it named this
//     release;
//   - the copy is in this release's cache.
// Every copy of an installed file in that cache has this release's bytes:
// the install, the install done again and the one write at run time
// (keepIfThisRelease) each check the fingerprint first, and nothing else
// writes under an installed file's address.
// So a page from a newer release, a page with no tag, and a page the worker
// has lost track of (the browser stops an idle worker, and it starts again
// with nothing remembered) all get their files from the network. No page runs
// new HTML beside this release's saved files: a page that named another
// release is never given this release's copy of an installed file, not even
// when the network fails.
const RELEASE_TAG = /<meta name="fv-release" content="([^"]*)"/;

// The release each open page named: the browser's id for the page -> name.
// Kept in memory only. A page that is not here uses the network.
const pageReleases = new Map();
const PAGES_REMEMBERED = 100;

function rememberPage(clientId, release) {
  if (!clientId) return;
  pageReleases.delete(clientId);
  if (!release) return;
  pageReleases.set(clientId, release);
  // The oldest page is forgotten first.
  while (pageReleases.size > PAGES_REMEMBERED) pageReleases.delete(pageReleases.keys().next().value);
}

// The release a page names, or null: not a good HTML answer, no tag, or it
// could not be read.
async function releaseNamedBy(response) {
  try {
    if (!response || !response.ok) return null;
    const type = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (type !== 'text/html') return null;
    const named = (await response.clone().text()).match(RELEASE_TAG);
    return named && named[1] ? named[1] : null;
  } catch {
    return null;
  }
}

// This release's saved copy of an address, or null. Only this release's cache
// is read, never a newer one still being filled. The address is the whole
// key, query string included; the host's Vary header is not part of it.
async function savedCopy(request) {
  try {
    const cache = await caches.open(CACHE_NAME);
    return (await cache.match(request, { ignoreVary: true })) || null;
  } catch {
    return null;
  }
}

// A file the install saved for this release: its address has a fingerprint.
function isInstalledFile(url) {
  return (
    !!PRECACHE_FINGERPRINTS &&
    url.origin === self.location.origin &&
    Object.prototype.hasOwnProperty.call(PRECACHE_FINGERPRINTS, url.pathname + url.search)
  );
}

// ── An install that is gone ──
//
// Sign Out and Leave Demo Mode delete every cache on the device
// (shared/supabase.js signOut), this release's install with them, and the
// browser does not run an install again until the next release. So the worker
// does. When a page of this release asks for an installed file and the copy
// is missing, it looks for the record a finished install writes last and,
// finding none, installs again behind the page. It is the same install: a
// file is copied from another finished cache or downloaded, every one is
// checked against its fingerprint, nothing is stored unless every one is
// right, and the record is written last. Until it is done, a missing file
// comes from the network and is kept when its bytes are this release's.
// One try each time the browser starts the worker: a try that fails (the
// network is down, or already serving the next release) is left for the next
// start, or for the next release's own install.
let reinstall = null;
let reinstallFailed = false;

// Keep the worker running until work behind a request is done.
function stayAwakeFor(event, work) {
  try {
    event.waitUntil(work);
  } catch {
    // The work goes on for as long as the worker runs.
  }
}

function reinstallIfGone(event) {
  if (!PRECACHE_FINGERPRINTS || reinstall || reinstallFailed) return;
  reinstall = (async () => {
    const cache = await caches.open(CACHE_NAME);
    if (await cache.match(FINGERPRINTS_KEY)) return;
    await precacheKeepingUnchanged();
  })()
    .catch(() => {
      reinstallFailed = true;
    })
    .then(() => {
      reinstall = null;
    });
  stayAwakeFor(event, reinstall);
}

// The network's answer for an installed file whose copy is missing, kept when
// its bytes are this release's. Any other bytes go to the page and are not
// kept: the network may already be serving the next release.
function keepIfThisRelease(event, url, response) {
  if (!response || !response.ok || response.type !== 'basic') return;
  const address = url.pathname + url.search;
  if (!isFitToKeep(response, address)) return;
  try {
    const copy = response.clone();
    stayAwakeFor(
      event,
      (async () => {
        if (!(await hasFingerprint(copy, PRECACHE_FINGERPRINTS[address]))) return;
        await (await caches.open(CACHE_NAME)).put(address, copy);
      })().catch(() => {}),
    );
  } catch {
    // Not kept.
  }
}

// A page: the network first, the saved page when the network fails.
async function answerPage(event, url, cacheKey) {
  const isNavigation = event.request.mode === 'navigate';
  let response;
  try {
    response = await fetch(event.request);
  } catch {
    // Network failed: the saved page, and the saved files with it when it
    // names this release.
    const saved = await savedCopy(cacheKey);
    if (isNavigation) rememberPage(event.resultingClientId, await releaseNamedBy(saved));
    return (
      saved ||
      new Response('Offline — please check your connection.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain' },
      })
    );
  }
  const release = await releaseNamedBy(response);
  if (isNavigation) rememberPage(event.resultingClientId, release);
  // An installed file opened as a page (its address typed into a tab) is not
  // kept: the network may be serving the next release's file, and the
  // install's copy is never written over. The key here has no query string,
  // so the address asked for and the key are both checked.
  if (isInstalledFile(url) || isInstalledFile(new URL(cacheKey, self.location.origin))) return response;
  // A page from another release is not kept: offline, the saved page must be
  // the one the saved files belong to. One of this release's own pages that
  // arrives with no tag is from a release without tags (an undo of this
  // build): not kept either, or offline it would run this release's files.
  // Pages no release tags ("/", help, s/) are kept as before.
  const tagged = !!PRECACHE_FINGERPRINTS && cacheKey !== '/' && PRECACHE_URLS.includes(cacheKey);
  if (release === CACHE_NAME || (!release && !tagged)) cacheIfGood(cacheKey, response);
  return response;
}

// Anything else: the saved copy first when the guard allows it, otherwise the
// network first with the saved copy as the fallback.
async function answerFile(event, url) {
  const installed = isInstalledFile(url);
  const named = pageReleases.get(event.clientId);
  let missing = false;
  if (installed && named === CACHE_NAME) {
    const saved = await savedCopy(event.request);
    if (saved) return saved;
    missing = true;
    reinstallIfGone(event);
  }
  try {
    const response = await fetch(event.request);
    // The install's copies are never replaced at run time: the network may
    // already be serving the next release, and this cache must stay exactly
    // this one. A missing copy is put back only when the answer's bytes are
    // this release's. A file the install did not save is kept when first used.
    if (!installed) cacheIfGood(event.request, response);
    else if (missing) keepIfThisRelease(event, url, response);
    return response;
  } catch {
    // A page that named another release never gets this release's copy of an
    // installed file, even when the network fails: a missing file is loud, a
    // mix of releases is not.
    const saved = installed && named && named !== CACHE_NAME ? null : await savedCopy(event.request);
    return saved || new Response('', { status: 503 });
  }
}

// Fetch strategy:
// - Supabase API calls, and anything but a GET: left to the browser, never
//   cached
// - HTML pages: network first, fall back to the saved page
// - Files the install saved, asked for by a page of this release: the saved
//   copy, no network (the guard above)
// - Everything else: network first, fall back to the saved copy
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Never cache Supabase API calls — these are live data
  if (url.hostname.includes('supabase.co')) {
    return; // Let the browser handle it normally
  }

  // The transcript model and its runtime (shared/transcribe.js) keep their
  // own copy in Cache Storage; a second 90 MB copy here would be waste.
  if (url.pathname.startsWith('/models/') || url.pathname.endsWith('/ort-wasm-simd-threaded.wasm')) {
    return;
  }

  // Never cache POST/PUT/DELETE requests
  if (event.request.method !== 'GET') {
    return;
  }

  // The help site's videos (13 to 19 MB each, fetched in ranges as they play) are
  // left to the browser: a cache of partial answers is no use offline.
  if (url.pathname.startsWith('/help/video/')) {
    return;
  }
  // So are the front page's scroll clips (assets/splash/video/), which the page fetches whole as it nears each one.
  if (url.pathname.startsWith('/assets/splash/video/')) {
    return;
  }

  if (
    event.request.mode === 'navigate' ||
    (event.request.headers.get('accept') && event.request.headers.get('accept').includes('text/html'))
  ) {
    event.respondWith(answerPage(event, url, pageKey(url)));
    return;
  }

  event.respondWith(answerFile(event, url));
});

// Listen for version update messages
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ── The App Icon Count: push (docs/plans/badge-push-plan.md) ──
// Teachers only (Colin, Nov 30): a student's icon number is set when they
// open their page, and the student page has no worker.
//
// A push carries { count, kind: 'teacher' } and nothing else: no name, class or title. Every
// push shows a notification, whatever it carries: iPhone ends a subscription
// after three pushes that show nothing, so no branch here may skip
// showNotification. Each has the same tag, so the phone holds one at a time,
// the newest: "4 to grade". Then the icon takes the number, and 0 clears it.
// A tap opens /launch.html, which picks the phone or the desktop.
const PUSH_START = '/launch.html';
/** @type {any} */
const pushScope = self;

/** The payload is {count, kind: 'teacher'} (supabase/functions/badge-push); only the count is read.
 * @param {any} event @returns {number | null} the count, or null when there is none to read */
function pushCountOf(event) {
  try {
    const data = event.data ? event.data.json() : null;
    const n = data ? data.count : null;
    // Only a whole number from 0 up is a count: null, words or a missing count are none.
    return Number.isInteger(n) && n >= 0 ? n : null;
  } catch {
    return null;
  }
}

/** @param {number | null} count */
async function showPush(count) {
  const shown = pushScope.registration.showNotification('FullVision', {
    body: count === null ? '' : count + ' to grade',
    tag: 'fv-count',
    icon: '/assets/icons/icon-192.png',
    badge: '/assets/icons/icon-192.png',
    data: { url: PUSH_START },
  });
  try {
    const nav = pushScope.navigator;
    if (count !== null && nav && typeof nav.setAppBadge === 'function') {
      await (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge());
    }
  } catch {
    // The icon keeps its number; the notification still shows.
  }
  await shown;
}

pushScope.addEventListener('push', (/** @type {any} */ event) => {
  event.waitUntil(showPush(pushCountOf(event)));
});

// A tap on the notification brings the app forward, or opens it at its start.
async function openFromPush() {
  const open = await pushScope.clients.matchAll({ type: 'window' });
  const app = open.find((/** @type {any} */ client) => typeof client.focus === 'function');
  if (app) return app.focus();
  return pushScope.clients.openWindow(PUSH_START);
}

pushScope.addEventListener('notificationclick', (/** @type {any} */ event) => {
  event.notification.close();
  event.waitUntil(openFromPush());
});

// The browser replaced or ended this device's subscription (it expired, or
// the push service rotated it): subscribe again with the same server key. The
// server is told the next time the app opens (shared/app-badge-teacher.js
// connect), and the old address is deleted when the push service refuses it.
async function resubscribe(event) {
  const old = event.oldSubscription;
  const key = old && old.options ? old.options.applicationServerKey : null;
  if (!key) return;
  try {
    await pushScope.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  } catch {
    // The app subscribes again when it opens.
  }
}

pushScope.addEventListener('pushsubscriptionchange', (/** @type {any} */ event) => {
  event.waitUntil(resubscribe(event));
});
// ── End of the App Icon Count ──
