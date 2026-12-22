// The new web app's build (docs/decisions/2026-12-21-rebuild-in-react-and-swift.md). The app teachers use today is built
// by vite.config.mjs, and nothing here ships with it.
//
//   npx vite --config vite.app.config.mjs           the new app at http://localhost:8350
//   npx vite build --config vite.app.config.mjs     into dist-app/
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const ROOT = import.meta.dirname;
const OUT = resolve(ROOT, 'dist-app');

/** The files the data layer names by address. */
const AS_WRITTEN = ['vendor/supabase.min.js', 'curriculum_data.js', 'curriculum_by_course.json', 'favicon.svg'];
const copyAsWritten = {
  name: 'fv-as-written',
  apply: /** @type {const} */ ('build'),
  closeBundle() {
    for (const file of AS_WRITTEN) {
      mkdirSync(resolve(OUT, file, '..'), { recursive: true });
      copyFileSync(resolve(ROOT, file), resolve(OUT, file));
    }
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

/** The database's address and public key: from .env or the environment when they are there. Otherwise the page keeps its
    placeholders, for the site's edge function to fill in as it does today's. */
const withKeys = {
  name: 'fv-keys',
  /** @param {string} html @param {{ server?: import('vite').ViteDevServer }} page */
  transformIndexHtml(html, { server }) {
    const keys = { ...loadEnv(server ? 'development' : 'production', ROOT, 'SUPABASE_'), ...process.env };
    return html.replace(/__(SUPABASE_(?:URL|KEY))__/g, (kept, name) => keys[name] || kept);
  },
};

export default defineConfig({
  publicDir: false,
  plugins: [
    onePage,
    withKeys,
    react(),
    babel({ include: /\/(app|features|ui)\/.*\.tsx?$/, presets: [reactCompilerPreset()] }),
    copyAsWritten,
  ],
  server: { port: 8350, strictPort: true },
  build: { outDir: OUT, emptyOutDir: true, sourcemap: true, rolldownOptions: { input: 'app/index.html' } },
});
