// The new web app's build (docs/decisions/2026-12-21-rebuild-in-react-and-swift.md). The app teachers use today is built
// by vite.config.mjs, and nothing here ships with it.
//
//   npx vite --config vite.app.config.mjs           the new app at http://localhost:8350
//   npx vite build --config vite.app.config.mjs     into dist-app/
import { copyFileSync, cpSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { copyHelpMedia, helpArticles } from './scripts/new-app-help.mjs';
import {
  headersAt,
  headersFile,
  NOT_HERE,
  ONE_SITE_REDIRECTS,
  REDIRECTS,
  settingsFile,
  siteFrom,
} from './scripts/new-app-site.mjs';
import { isPagesOwn, stylesFirst } from './scripts/new-app-files.mjs';
import { buildWorker, fingerprint } from './scripts/new-app-worker.mjs';

const ROOT = import.meta.dirname;
/** The save tests build both data layers side by side (playwright.saves.config.js). */
const OUT = resolve(ROOT, process.env.FV_APP_OUT || 'dist-app');

/** Beside today's pages on one site (scripts/build-new-site.sh), its files go where that site keeps a file for a year and
    says so when one is gone (netlify.toml, /bundle/). */
const FILES_IN = process.env.FV_BESIDE ? 'bundle' : 'assets';

/** The files that are asked for by address. */
const AS_WRITTEN = [
  'shared/sentry-init.js',
  // Ends an entrance the browser has stopped drawing, so no box stays unseen.
  'shared/motion-safety.js',
  'vendor/sentry/bundle.min.js',
  'vendor/supabase.min.js',
  'vendor/exceljs.min.js',
  // Started by address: a recording this device can't play is converted here (shared/audio-squeeze.ts), and a transcript
  // is made here (shared/transcribe.ts).
  ...['worker', 'pcm', 'stream', 'resample', 'webm', 'read', 'opus'].map(part => `shared/audio-squeeze-${part}.js`),
  'shared/transcribe-worker.js',
  'vendor/opus/opus.wasm',
  'vendor/transformers/ort-wasm-simd-threaded.js',
  // The sticker reader, asked for by address with the first scan of a class that has stickers (shared/scan-label-pool.ts).
  'shared/scan-label-worker.js',
  'shared/scan-label-look.js',
  'vendor/jsqr/jsQR.js',
  'vendor/qrcode.js',
  'curriculum_data.js',
  'curriculum_by_course.json',
  'curriculum_crosswalk.json',
  'favicon.svg',
];
const copyAsWritten = {
  name: 'fv-as-written',
  apply: /** @type {const} */ ('build'),
  async closeBundle() {
    for (const file of AS_WRITTEN) {
      mkdirSync(resolve(OUT, file, '..'), { recursive: true });
      copyFileSync(resolve(ROOT, file), resolve(OUT, file));
    }
    // By the names app/manifest.json has for them. Not in assets/, where a name changes with its file.
    cpSync(resolve(ROOT, 'assets/icons'), resolve(OUT, 'icons'), { recursive: true });
    // Read by address with the first PDF, and its fonts and decoders as one needs them (shared/photo-readers.ts).
    cpSync(resolve(ROOT, 'vendor/pdfjs'), resolve(OUT, 'vendor/pdfjs'), { recursive: true });
    // Demo Mode's samples (hand-ins, recordings, handouts, quiz and bulletin pictures), asked for by address.
    for (const folder of ['work', 'audio', 'bulletins', 'quiz', 'handouts', 'files'].map(
      kind => `assets/sample-${kind}`,
    ))
      cpSync(resolve(ROOT, folder), resolve(OUT, folder), { recursive: true });
    copyHelpMedia(ROOT, OUT);
    await buildWorker(ROOT, OUT, process.env.FV_BESIDE);
  },
};

/** Every address is the one page; the router reads it. */
/** @type {import('vite').Connect.NextHandleFunction} */
const toOnePage = (req, _res, next) => {
  const path = (req.url || '/').split('?')[0];
  if (req.headers.accept?.includes('text/html') && (path === '/login.html' || !/\.\w+$/.test(path)))
    req.url = '/app/index.html';
  next();
};
const onePage = {
  name: 'fv-one-page',
  /** @param {import('vite').ViteDevServer} server */
  configureServer: server => void server.middlewares.use(toOnePage),
  /** @param {import('vite').PreviewServer} server */
  configurePreviewServer: server => void server.middlewares.use(toOnePage),
};

/** The site's settings and rules (scripts/new-app-site.mjs), from .env or the environment. */
const settings = () => siteFrom({ ...loadEnv('production', ROOT, ['SUPABASE_', 'FV_TRIAL']), ...process.env });
const site = {
  name: 'fv-site',
  /** @param {import('vite').ViteDevServer} server */
  configureServer(server) {
    server.middlewares.use('/env.js', (_req, res) => {
      res.setHeader('Content-Type', 'text/javascript');
      // With no keys there is Demo Mode.
      res.end(process.env.SUPABASE_URL || loadEnv('', ROOT, 'SUPABASE_').SUPABASE_URL ? settingsFile(settings()) : '');
    });
  },
  /** @param {import('vite').PreviewServer} server */
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      const { pathname } = new URL(req.url ?? '/', 'http://localhost');
      for (const [name, value] of Object.entries(headersAt(settings(), pathname))) res.setHeader(name, value);
      next();
    });
  },
  /** These keep their names, so the page asks for each by its contents: a new page never runs an old copy of one.
      @param {string} html @param {{ server?: import('vite').ViteDevServer }} page */
  transformIndexHtml(html, { server }) {
    if (server) return html;
    return (
      html
        // How a page left open tells that its release is gone (shared/stale-release.ts).
        .replace('<script type="module"', '<script data-fv-entry type="module"')
        .replace('"/env.js"', `"/env.js?v=${fingerprint(settingsFile(settings()))}"`)
        .replace(
          /"\/((?:vendor|shared)\/[^"]+\.js)"/g,
          (_, file) => `"/${file}?v=${fingerprint(readFileSync(resolve(ROOT, file)))}"`,
        )
    );
  },
  /** @this {import('rolldown').PluginContext} */
  generateBundle() {
    const files = {
      'env.js': settingsFile(settings()),
      _headers: headersFile(settings()),
      _redirects: FILES_IN === 'bundle' ? ONE_SITE_REDIRECTS : REDIRECTS,
      '404.html': NOT_HERE,
    };
    for (const [fileName, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName, source });
  },
};

export default defineConfig({
  publicDir: false,
  plugins: [
    onePage,
    site,
    helpArticles,
    ...stylesFirst(ROOT),
    react(),
    babel({ include: /\/(app|features|ui)\/.*\.tsx?$/, presets: [reactCompilerPreset()] }),
    copyAsWritten,
  ],
  server: { port: 8350, strictPort: true },
  build: {
    outDir: OUT,
    assetsDir: FILES_IN,
    emptyOutDir: true,
    sourcemap: true,
    rolldownOptions: {
      input: 'app/index.html',
      output: {
        codeSplitting: {
          groups: [
            { name: 'start', tags: ['$initial'], priority: 2 },
            { name: 'pages', test: isPagesOwn(ROOT), minShareCount: 3, priority: 1 },
          ],
        },
      },
    },
  },
});
