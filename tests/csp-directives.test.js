/**
 * The CSP the edge function sends (netlify/edge-functions/inject-env.js),
 * read from a real response: scripts only from 'self' and the nonce, and
 * no <base> or plugin content from injected markup.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

async function cspFor(
  html,
  path = '/',
  headers = {},
  env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k' },
) {
  globalThis.Netlify = { env: { get: name => env[name] || '' } };
  const src = readFileSync(new URL('../netlify/edge-functions/inject-env.js', import.meta.url), 'utf-8');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const res = await mod.default(new Request('https://fullvision.ca' + path), {
    next: async () => new Response(html, { headers: { 'content-type': 'text/html', ...headers } }),
  });
  return path === '/' || path === '/health' ? res.headers.get('Content-Security-Policy') || '' : res;
}

const SENTRY_DSN = readFileSync(new URL('../shared/sentry-init.js', import.meta.url), 'utf-8').match(
  /SENTRY_DSN = '([^']+)'/,
)[1];
const SENTRY_INGEST = new URL(SENTRY_DSN).origin;
const NETLIFY_RUM = 'https://ingesteer.services-prod.nsvcs.net';

const directivesOf = csp =>
  Object.fromEntries(
    csp.split(';').map(d => {
      const [name, ...rest] = d.trim().split(/\s+/);
      return [name, rest.join(' ')];
    }),
  );

describe('Content-Security-Policy', () => {
  it("allows scripts only from 'self' and the nonce, and no <base> or <object>", async () => {
    const csp = await cspFor('<html><head><script src="/x.js"></script></head><body></body></html>');
    const directives = Object.fromEntries(
      csp.split(';').map(d => {
        const [name, ...rest] = d.trim().split(/\s+/);
        return [name, rest.join(' ')];
      }),
    );
    expect(directives['script-src']).toMatch(/^'self' 'nonce-[^']+'/);
    expect(directives['script-src']).not.toContain('unsafe-inline');
    // Eval stays shut, and WebAssembly needs no exception: the transcript engine (shared/transcribe.js) runs
    // Whisper in a worker that compiles it, and a real run under this policy proved it (A10b).
    expect(directives['script-src'].split(' ')).not.toContain("'wasm-unsafe-eval'");
    expect(directives['script-src'].split(' ')).not.toContain("'unsafe-eval'");
    expect(directives['base-uri']).toBe("'self'");
    expect(directives['object-src']).toBe("'none'");
    expect(directives['frame-ancestors']).toBe("'none'");
  });

  /* Recordings play object URLs the page fetched itself (shared/audio-player.js;
     docs/plans/audio-submissions-plan.md): media from 'self' and blob:, nothing else. */
  it("lets pages play media only from 'self' and blob:", async () => {
    const d = directivesOf(await cspFor('<html></html>'));
    expect(d['media-src']).toBe("'self' blob:");
    expect(d['img-src']).toBe("'self' data: blob:");
    expect(d['default-src']).toBe("'self'");
  });

  /* The sealed frame a teacher's web page or EPUB opens in (shared/handout-frame.html; 2026111706):
     its own policy, sealed by the sandbox directive whoever opens it, framed only by FullVision. */
  it('gives the handout frame a sealed policy of its own, and only that address', async () => {
    const res = await cspFor('<html><body><script>x</script></body></html>', '/shared/handout-frame.html', {
      'x-frame-options': 'DENY',
    });
    const d = directivesOf(res.headers.get('Content-Security-Policy'));
    expect(d.sandbox).toBe('allow-scripts allow-forms allow-modals');
    expect(d.sandbox).not.toContain('allow-same-origin');
    // No window of any kind: a web link is opened by the viewer, after the student confirms.
    expect(d.sandbox).not.toContain('allow-popups');
    expect(d.sandbox).not.toContain('allow-top-navigation');
    expect(d['frame-ancestors']).toBe("'self'");
    expect(d['default-src']).toBe("'none'");
    expect(d['form-action']).toBe("'none'");
    expect(d['script-src']).toBe("'unsafe-inline' 'unsafe-eval' data: blob:");
    // Nothing from the internet (Colin's privacy call, Nov 17 2026): inline and data: only.
    expect(d['img-src']).toBe('data: blob:');
    expect(d['style-src']).toBe("'unsafe-inline' data: blob:");
    expect(d['font-src']).toBe('data: blob:');
    expect(d['media-src']).toBe('data: blob:');
    expect(d['connect-src']).toBe("'none'");
    expect(d['frame-src']).toBe("'none'");
    expect(res.headers.get('Content-Security-Policy')).not.toMatch(/https?:|\*/);
    expect(res.headers.get('x-frame-options')).toBeNull();
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    // Any other page keeps the nonce policy, and cannot be framed.
    const other = directivesOf(await cspFor('<html></html>'));
    expect(other['frame-ancestors']).toBe("'none'");
    expect(other.sandbox).toBeUndefined();
  });

  /* Every host a page may reach is named exactly (Dec 10 2026): this deploy's
     Supabase project, Netlify's analytics, the DSN's Sentry ingest host, and
     GitHub on /health only. A wildcard lets a page post to anyone's project
     on the same service. Scripts come from this site only, Sentry's included
     (vendor/sentry/README.md). */
  it('names each host exactly, with no wildcard in connect-src or script-src', async () => {
    const d = directivesOf(await cspFor('<html></html>'));
    expect(d['connect-src']).toBe(`'self' https://x.supabase.co wss://x.supabase.co ${NETLIFY_RUM} ${SENTRY_INGEST}`);
    expect(d['script-src']).toMatch(/^'self' 'nonce-[^']+'$/);
    const health = directivesOf(await cspFor('<html></html>', '/health'));
    expect(health['connect-src']).toBe(d['connect-src'] + ' https://api.github.com');
    for (const policy of [d, health]) {
      for (const name of ['connect-src', 'script-src', 'default-src']) expect(policy[name]).not.toContain('*');
    }
  });

  it('lets a deploy with no https SUPABASE_URL reach no Supabase host', async () => {
    for (const url of ['', 'not a url', 'http://x.supabase.co']) {
      const d = directivesOf(await cspFor('<html></html>', '/', {}, { SUPABASE_URL: url }));
      expect(d['connect-src']).toBe(`'self' ${NETLIFY_RUM} ${SENTRY_INGEST}`);
    }
  });

  it('npm run dev:local sends the same connect-src', () => {
    const dev = readFileSync(new URL('../scripts/dev-local.mjs', import.meta.url), 'utf-8');
    const line = dev.match(/`connect-src [^`]+`/)[0];
    expect(line).not.toContain('*');
    expect(line).toBe("`connect-src 'self'${supabaseSources(SUPABASE_URL)} " + NETLIFY_RUM + ' ' + SENTRY_INGEST + '`');
  });
});
