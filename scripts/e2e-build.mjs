/* Which build the browser specs run against (docs/plans/vite-plan.md, slice 2). FV_BUILD=vite builds and serves
   dist-vite/, the Vite build; unset, dist/, the build Netlify deploys. One switch, read here by playwright.config.js,
   scripts/e2e-server.mjs and the specs, and by scripts/build-e2e.sh in its own words. CI's required checks run dist/
   only; .github/workflows/vite-build.yml runs the Vite build nightly and never gates. tests/e2e-build.test.js. */
import { existsSync, readFileSync } from 'node:fs';

/** 'vite' or '' from the environment; any other value throws, so a typo never quietly tests dist/.
    @param {Record<string, string | undefined>} [env] */
export function whichBuild(env = process.env) {
  const build = env.FV_BUILD || '';
  if (build && build !== 'vite') throw new Error(`FV_BUILD must be vite or unset, not '${build}'.`);
  return build;
}

/** The folder scripts/e2e-server.mjs serves: FV_DIST when it names one, else the build's own.
    @param {Record<string, string | undefined>} [env] */
export function distFolder(env = process.env) {
  return env.FV_DIST || (whichBuild(env) === 'vite' ? 'dist-vite' : 'dist');
}

/** Why a spec that needs the service worker is skipped on the Vite build. */
export const NO_WORKER_YET =
  'The Vite build has no working service worker until slice 3 of docs/plans/vite-plan.md: sw.js still lists source files, so its install fails.';

/** Skips the tests in scope on the Vite build: call it at the top of a spec file or a describe whose tests need the
    service worker (an installed app, a start with the network off, a release taking over). On dist/ it does nothing.
    @param {{ skip: (condition: boolean, why: string) => void }} test @param {string} [build] */
export function needsServiceWorker(test, build = whichBuild()) {
  test.skip(build === 'vite', NO_WORKER_YET);
}

/** Skips the tests in scope on the Vite build, where they test something only source files have: the generated entry
    module, a tag or a mark per file, a file the build has inside a bigger chunk. `why` says which, in a phrase.
    @param {{ skip: (condition: boolean, why: string) => void }} test @param {string} why @param {string} [build] */
export function needsSourceFiles(test, why, build = whichBuild()) {
  test.skip(build === 'vite', `Not on the Vite build: ${why}.`);
}

/** Where a build serves the source file a spec holds, blocks or watches for ('teacher/rubric-bank.js', or with a
    leading slash). On dist/, and for a file the Vite build copies as written, the same address. On the Vite build, the
    chunk Vite's manifest gives the file: its own (a file loaded on demand) or the one named for it. null where it has
    none, so it is inside a bigger chunk and the test cannot mean the same thing (needsSourceFiles).
    @param {string} src @param {string} [build] @param {string} [dir] @returns {string | null} */
export function builtFile(src, build = whichBuild(), dir = 'dist-vite') {
  const rel = src.replace(/^\//, '');
  if (build !== 'vite' || existsSync(`${dir}/${rel}`)) return src;
  const chunks = JSON.parse(readFileSync(`${dir}/.vite/manifest.json`, 'utf-8'));
  const name = rel.replace(/^.*\/|\.js$/g, '');
  const chunk = chunks[rel] || Object.values(chunks).find(c => !c.src && c.name === name && c.file.endsWith('.js'));
  return chunk ? src.slice(0, src.length - rel.length) + chunk.file : null;
}

/** The page's one entry file, as its own tag in the build's folder names it ('teacher/app.html' gives
    '/bundle/app-C4OANh9S.js' on the Vite build): the file to fail where the one a spec means is inside it.
    @param {string} page @param {string} [dir] */
export function entryFile(page, dir = distFolder()) {
  const tag = /<script[^>]*data-fv-entry[^>]*>/.exec(readFileSync(`${dir}/${page}`, 'utf-8'));
  return /src="([^"]+)"/.exec(tag ? tag[0] : '')?.[1] || '';
}
