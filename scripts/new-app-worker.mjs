// Builds the new web app's service worker (app/worker.ts) into its folder, once every other file is there, with the list
// of files it keeps. Workbox's own list maker is not used: it brings a second set of build tools.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';
import { pagesKept } from './new-app-site.mjs';

const PAGE = '/app/index.html';
/** Read by Netlify or by a developer, or (curriculum_data.js) only where the other copy of it can't be fetched. Or 100 MB
    of help pictures and videos, or the PDF reader, which few devices need. Or Demo Mode's sample hand-ins and bulletins, which
    most teachers never open. Or what converts a recording or writes one out, which few recordings need. */
const NOT_KEPT =
  /\.map$|^\/(?:help|vendor\/pdfjs)\/|^\/assets\/sample-(?:work|audio|bulletins)\/|^\/vendor\/(?:opus|transformers)\/|^\/models\/|^\/shared\/(?:audio-squeeze|transcribe)-|^\/(_headers|_redirects|404\.html|sw\.js|curriculum_data\.js)$/;

/** The words that change when a file does. @param {string | Buffer} contents */
export const fingerprint = contents => createHash('sha256').update(contents).digest('base64url').slice(0, 12);

/** @param {string} folder @returns {{ url: string, revision: string | null, integrity?: string }[]} */
export function filesToKeep(folder) {
  const page = readFileSync(resolve(folder, '.' + PAGE), 'utf8');
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => resolve(entry.parentPath, entry.name).slice(resolve(folder).length))
    .filter(path => !NOT_KEPT.test(path))
    .sort()
    .map(path => {
      const contents = readFileSync(resolve(folder, '.' + path));
      const revision = fingerprint(contents);
      // The host may add to a page as it serves it, so only the others are checked against the build.
      if (path === PAGE) return { url: path, revision };
      const integrity = 'sha256-' + createHash('sha256').update(contents).digest('base64');
      // An address that changes with its file needs no revision beside it.
      const named = `${path}?v=${revision}`;
      if (page.includes(`"${named}"`)) return { url: named, revision: null, integrity };
      return { url: path, revision: /^\/(?:assets|bundle)\//.test(path) ? null : revision, integrity };
    });
}

/** @param {string} root @param {string} folder */
export async function buildWorker(root, folder) {
  await build({
    configFile: false,
    root,
    publicDir: false,
    logLevel: 'warn',
    define: {
      FILES: JSON.stringify(filesToKeep(folder)),
      PAGE: JSON.stringify(PAGE),
      PAGES_KEPT: JSON.stringify(pagesKept(process.env.FV_SITE === 'new')),
      'process.env.NODE_ENV': '"production"',
    },
    build: {
      outDir: folder,
      emptyOutDir: false,
      rolldownOptions: { input: resolve(root, 'app/worker.ts'), output: { format: 'iife', entryFileNames: 'sw.js' } },
    },
  });
}
