/* Where the build under test serves a source file, for the browser specs (docs/plans/vite-plan.md): Vite gives each
   file an address made from its contents, so a spec asks here. Read by scripts/e2e-server.mjs and the specs. Never call
   builtFile or entryFile as a spec loads: the tests are listed before any build exists. tests/e2e-build.test.js. */
import { existsSync, readFileSync } from 'node:fs';

/** The folder scripts/e2e-server.mjs serves: FV_DIST when it names one, else dist/, the build Netlify deploys.
    @param {Record<string, string | undefined>} [env] */
export function distFolder(env = process.env) {
  return env.FV_DIST || 'dist';
}

/** Where the build serves the source file a spec holds, blocks or watches for ('teacher/rubric-bank.ts', or with a
    leading slash): the same address for a file copied as written, else the chunk Vite's manifest gives it, its own (a
    file loaded on demand) or the one named for it. null where it has none, so it is inside a bigger chunk.
    @param {string} src @param {string} [dir] @returns {string | null} */
export function builtFile(src, dir = distFolder()) {
  const rel = src.replace(/^\//, '');
  if (existsSync(`${dir}/${rel}`)) return src;
  const chunks = JSON.parse(readFileSync(`${dir}/.vite/manifest.json`, 'utf-8'));
  const name = rel.replace(/^.*\/|\.(?:js|ts)$/g, '');
  const chunk = chunks[rel] || Object.values(chunks).find(c => !c.src && c.name === name && c.file.endsWith('.js'));
  return chunk ? src.slice(0, src.length - rel.length) + chunk.file : null;
}

/** The page's one entry file, as its own tag in the build's folder names it ('teacher/app.html' gives
    '/bundle/app-C4OANh9S.js'): the file to fail where the one a spec means is inside it.
    @param {string} page @param {string} [dir] */
export function entryFile(page, dir = distFolder()) {
  const tag = /<script[^>]*data-fv-entry[^>]*>/.exec(readFileSync(`${dir}/${page}`, 'utf-8'));
  return /src="([^"]+)"/.exec(tag ? tag[0] : '')?.[1] || '';
}
