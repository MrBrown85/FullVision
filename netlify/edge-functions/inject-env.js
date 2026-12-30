/**
 * Netlify Edge Function: inject-env
 * Replaces __SUPABASE_URL__ and __SUPABASE_KEY__ placeholders in HTML responses
 * with values from Netlify environment variables.
 */
// No report-uri or report-to: a browser's CSP report carries the page's
// address with its query (/student?id=<student id>&course=<class id>), and
// it goes to the endpoint directly, past the Sentry scrubber in
// shared/sentry-init.js. Sentry is in the EU; student data stays in Canada.

// The sealed frame a teacher's web page or EPUB handout opens in
// (shared/handout-frame.html, shared/handout-viewer.ts; Colin's call of Nov
// 17 2026). Its scripts must run, so it gets a policy of its own, and
// `sandbox` without allow-same-origin gives it an origin of its own even if
// the address is opened alone: nothing in it reaches a page's storage,
// cookies or sign-in. Nothing in it loads from the internet: no script,
// style, font, picture, media, fetch or frame from any other address, so no
// third party sees a student's address or what they type (Colin's privacy
// call, Nov 17 2026); inline content and data: still work. With no
// allow-popups it opens no window: a web link a student clicks is opened by
// the viewer, after the student confirms. Only FullVision
// may frame it (this overrides
// X-Frame-Options: DENY from netlify.toml, which browsers ignore when
// frame-ancestors is set; it is dropped here as well).
const HANDOUT_FRAME_PATH = '/shared/handout-frame.html';
const HANDOUT_FRAME_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' data: blob:",
  "style-src 'unsafe-inline' data: blob:",
  'img-src data: blob:',
  'font-src data: blob:',
  'media-src data: blob:',
  "connect-src 'none'",
  "frame-src 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
  'sandbox allow-scripts allow-forms allow-modals',
].join('; ');

const SENTRY_INGEST = 'https://o4511109636685824.ingest.de.sentry.io';

/** " https://<host> wss://<host>" for an https SUPABASE_URL, else "". */
function supabaseSources(url) {
  try {
    const { protocol, host } = new URL(url);
    // Only a plain host name (letters, digits, dots, hyphens, optional port): a
    // wildcard or a ";" in the value would otherwise widen or cut off the policy.
    return protocol === 'https:' && /^[a-z0-9.-]+(:\d+)?$/.test(host) ? ` https://${host} wss://${host}` : '';
  } catch {
    return '';
  }
}

export default async function handler(request, context) {
  const response = await context.next();
  const contentType = response.headers.get('content-type') || '';

  // Only process HTML responses
  if (!contentType.includes('text/html')) {
    return response;
  }

  let html = await response.text();

  if (new URL(request.url).pathname === HANDOUT_FRAME_PATH) {
    const frameHeaders = new Headers(response.headers);
    frameHeaders.delete('content-length');
    frameHeaders.delete('x-frame-options');
    frameHeaders.set('Content-Security-Policy', HANDOUT_FRAME_CSP);
    frameHeaders.set('Referrer-Policy', 'no-referrer');
    frameHeaders.set('Cache-Control', 'no-cache');
    return new Response(html, { status: response.status, headers: frameHeaders });
  }

  const supabaseUrl = Netlify.env.get('SUPABASE_URL') || '';
  const supabaseKey = Netlify.env.get('SUPABASE_KEY') || '';

  html = html.replaceAll('__SUPABASE_URL__', supabaseUrl);
  html = html.replaceAll('__SUPABASE_KEY__', supabaseKey);

  // Generate a per-request nonce and inject into all script/style tags
  const nonce = crypto.randomUUID();
  html = html.replace(/<(script|style)(?=[\s>])/gi, `<$1 nonce="${nonce}"`);

  // Build new headers without Content-Length (it changed after replacement)
  const headers = new Headers(response.headers);
  headers.delete('content-length');

  // Set CSP with nonce (replaces static unsafe-inline headers)
  // Scripts come from this site only: Sentry's SDK too (vendor/sentry/README.md).
  // connect-src names each host exactly: this deploy's own Supabase project
  // (its API, storage links, edge functions and realtime), and none when
  // SUPABASE_URL is missing; Netlify's real-user analytics
  // (/.netlify/scripts/rum posts there); and the ingest host of the DSN in
  // shared/sentry-init.js (tests/csp-directives.test.js holds them).
  // The owner's page (/health) reads GitHub's public data for the repository
  // from the browser, with no key: only that page may reach api.github.com.
  const path = new URL(request.url).pathname;
  const github = path === '/health' || path === '/health.html' ? ' https://api.github.com' : '';
  // A Help video plays from the videos' own site (help/video/videos.json names it): that one host, on the Help
  // pages and in the app's Help panel. Never on the Student Page, where nothing loads from another address.
  const helpVideos = path === '/s' || path.startsWith('/s/') ? '' : ' https://fullvision-help-video.netlify.app';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'unsafe-inline'`,
    "img-src 'self' data: blob:",
    // Recordings play only object URLs the page fetched itself (shared/audio-player.ts).
    `media-src 'self' blob:${helpVideos}`,
    "font-src 'self'",
    `connect-src 'self'${supabaseSources(supabaseUrl)} ${SENTRY_INGEST}${github}`,
    "worker-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // No page uses <base>, <object> or <embed>; injected markup can't either.
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
  headers.set('Content-Security-Policy', csp);

  return new Response(html, {
    status: response.status,
    headers,
  });
}
