// vite.config.mjs: the Vite build of the site (docs/plans/vite-plan.md; docs/decisions/2026-12-11-vite.md). Run by
// scripts/build-vite.sh, which then copies the files Vite leaves alone: into dist/ for Netlify (scripts/build.sh), or
// dist-vite/ (npm run build:vite). The unit tests read vitest.config.js, never this file, and `npm run dev` still
// serves the source unbuilt.
import { defineConfig } from 'vite';
import { newDoor } from './scripts/new-door.mjs';

/** The five pages, each with one entry module (scripts/modules/entry.mjs writes them). */
const PAGES = ['login.html', 'teacher/app.html', 'teacher-mobile/index.html', 's/index.html', 'health.html'];

const ENTRY = '<!--fv-entry-->';
const STYLES = '<!--fv-styles-->';

/* What a page needs changed for the build, done here so the source pages stay as scripts/build.sh serves them.

   Before Vite reads a page:
   - Its stylesheets become one file, in the page's own order: each gets the page's name as a query, so Vite keeps a
     copy per page. Without it Vite moves the sheets two pages share into files of their own, linked first, and the
     cascade's order changes (the desktop's s/quiz.css would come before teacher/quiz.css).
   - Every other <link> is left as written (Vite's own `vite-ignore`): the manifest, icons, launch images and font
     keep their names, and so do three stylesheets: shared/fonts.css (it names the font files by address), the guard's
     own (data-fv-guard-styles, linked after the page's inline styles) and the print-only one (media).
   - The early list goes (data-fv-early, which shared/entry-guard.js starts with import()): it names source files,
     and a bundle's first files are already in the entry.
   - <html> gets data-fv-built, how the app knows it is a build: teacher/router.ts and s/app.ts then add no
     modulepreload hint for a source address, which a build does not have.
   After: Vite writes the entry's tag and the stylesheet's link at the end of <head>. They go back where the page had
   them, so the entry still runs after the deferred classic scripts before it and the sheets keep their place among
   the page's other styles; the entry's tag gets data-fv-entry back, which the guard looks for. The student page's
   <html> also gets data-fv-grade-files: the built file each of the two grade files it fetches after sign-in is in,
   by the path s/app.ts imports it by (GRADE_FILES), so the page can warm them on Is This You? and ask for one again
   at a fresh address. */
const GRADE_FILES = ['../shared/constants.ts', '../shared/calc.ts'];
const pages = {
  name: 'fv-pages',
  transformIndexHtml: {
    order: /** @type {const} */ ('pre'),
    /** @param {string} html @param {{ path: string }} ctx */
    handler(html, ctx) {
      let first = true;
      return html
        .replace(/<link\s[^>]*>/g, tag => {
          if (!/rel="stylesheet"/.test(tag) || /media=|data-fv-guard-styles|\/shared\/fonts\.css/.test(tag))
            return tag.replace('<link', '<link vite-ignore');
          const mark = first ? STYLES : '';
          first = false;
          return mark + tag.replace(/href="([^"?]+)[^"]*"/, `href="$1?page=${ctx.path.replace(/\.html$|\W/g, '')}"`);
        })
        .replace(/ data-fv-early="[^"]*"/, '')
        .replace('<html', '<html data-fv-built')
        .replace(/<script type="module"[^>]*data-fv-entry[^>]*><\/script>/, tag => tag + ENTRY);
    },
  },
};
const pagesAfter = {
  name: 'fv-pages-after',
  transformIndexHtml: {
    order: /** @type {const} */ ('post'),
    /** @param {string} html @param {{ path: string, bundle?: Record<string, any> }} ctx */
    handler(html, ctx) {
      if (ctx.path === '/s/index.html') {
        const chunks = Object.values(ctx.bundle || {}).filter(c => c.type === 'chunk');
        const fileOf = (/** @type {string} */ path) =>
          '/' + chunks.find(c => c.moduleIds.some((/** @type {string} */ id) => id.endsWith(path.slice(2)))).fileName;
        const files = JSON.stringify(Object.fromEntries(GRADE_FILES.map(path => [path, fileOf(path)])));
        html = html.replace('<html data-fv-built', `<html data-fv-built data-fv-grade-files='${files}'`);
      }
      const cut = (/** @type {RegExp} */ re) => {
        const tag = /** @type {RegExpMatchArray} */ (html.match(re))[0];
        html = html.replace(tag, '');
        return tag.trim();
      };
      const entry = cut(/ *<script type="module" crossorigin src="[^"]+"><\/script>\n?/);
      const styles = cut(/ *<link rel="stylesheet" crossorigin href="\/bundle\/[^"]+">\n?/);
      return html.replace(ENTRY, entry.replace('<script ', '<script data-fv-entry ')).replace(STYLES, styles);
    },
  },
};

export default defineConfig({
  publicDir: false, // scripts/build-vite.sh copies what is served as written
  plugins: [newDoor, pages, pagesAfter],
  build: {
    outDir: 'dist-vite',
    assetsDir: 'bundle', // not Vite's `assets`: the repo has an assets/ folder
    sourcemap: true, // a .map beside each file in bundle/, for Sentry (source code only; the repository is public)
    manifest: true, // dist-vite/.vite/manifest.json: what each page loads (the worker's list and the budgets read it)
    // The newest syntax the source uses, so the minifier writes nothing newer: `30_000` in
    // shared/data-profile-summaries.ts is ES2021 (measured Dec 15 2026; tests/vite-build.test.js holds it). The
    // stylesheets get the first browsers that run ES2021.
    target: 'es2021',
    cssTarget: ['chrome85', 'firefox79', 'safari14'],
    assetsInlineLimit: 0, // never a data: address: the content policy refuses one for a stylesheet
    modulePreload: { polyfill: false }, // the pages' preload links are plain ones today too
    rolldownOptions: {
      input: PAGES,
      // Files still reach each other through globals an earlier file set (the bridges, es-modules-plan.md), so they
      // must run in the entry's order. A bundle runs each shared chunk whole, which put s/feedback.ts ahead of the
      // file that makes StudentPage, and the desktop did not open. This keeps the source's order across chunks, for
      // about 22 KB on the desktop (8 KB gzipped). It comes off when the bridges do (modules slice 11).
      output: { strictExecutionOrder: true },
    },
  },
});
