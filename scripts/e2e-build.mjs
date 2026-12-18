/* Which build the browser specs run against (docs/plans/vite-plan.md, slices 2 and 5). Unset, the build Netlify
   deploys: the Vite build, as scripts/build.sh writes it into dist/. FV_BUILD=old builds and serves dist-old/, the old
   build of source files as written (scripts/build-old.sh), kept until slice 6. One switch, read here by
   playwright.config.js, scripts/e2e-server.mjs and the specs, and by scripts/build-e2e.sh in its own words. CI's
   required checks run dist/; .github/workflows/old-build.yml runs the old build nightly and never gates.
   tests/e2e-build.test.js. */
import { existsSync, readFileSync } from 'node:fs';

/** 'vite' (the build that ships), or '' for the old build when FV_BUILD=old; any other value throws, so a typo
    never quietly tests the wrong one. @param {Record<string, string | undefined>} [env] */
export function whichBuild(env = process.env) {
  const build = env.FV_BUILD || '';
  if (build && build !== 'old') throw new Error(`FV_BUILD must be old or unset, not '${build}'.`);
  return build ? '' : 'vite';
}

/** The folder scripts/e2e-server.mjs serves: FV_DIST when it names one, else the build's own.
    @param {Record<string, string | undefined>} [env] */
export function distFolder(env = process.env) {
  return env.FV_DIST || (whichBuild(env) === 'vite' ? 'dist' : 'dist-old');
}

/** Skips the tests in scope on the Vite build, where they test something only source files have: the generated entry
    module, a tag or a mark per file, a file the build has inside a bigger chunk. `why` says which, in a phrase.
    @param {{ skip: (condition: boolean, why: string) => void }} test @param {string} why @param {string} [build] */
export function needsSourceFiles(test, why, build = whichBuild()) {
  test.skip(build === 'vite', `Not on the Vite build: ${why}.`);
}

/** Where a build serves the source file a spec holds, blocks or watches for ('teacher/rubric-bank.ts', or with a
    leading slash). On the old build, and for a file the Vite build copies as written, the same address. On the Vite
    build, the chunk Vite's manifest gives the file: its own (a file loaded on demand) or the one named for it. null
    where it has none, so it is inside a bigger chunk and the test cannot mean the same thing (needsSourceFiles). A
    file scripts/build.sh only carries for tabs still on the old release (.vite/carried.txt) is not one the build
    serves a page. @param {string} src @param {string} [build] @param {string} [dir] @returns {string | null} */
export function builtFile(src, build = whichBuild(), dir = distFolder()) {
  const rel = src.replace(/^\//, '');
  // The old build serves an app .ts as the .js it was (scripts/source-as-js.mjs).
  if (build !== 'vite' && /\.ts$/.test(src) && !existsSync(`${dir}/${rel}`)) return src.replace(/\.ts$/, '.js');
  const list = `${dir}/.vite/carried.txt`;
  const carried = existsSync(list) && readFileSync(list, 'utf-8').split('\n').includes(rel);
  if (build !== 'vite' || (existsSync(`${dir}/${rel}`) && !carried)) return src;
  const chunks = JSON.parse(readFileSync(`${dir}/.vite/manifest.json`, 'utf-8'));
  const name = rel.replace(/^.*\/|\.(?:js|ts)$/g, '');
  const chunk = chunks[rel] || Object.values(chunks).find(c => !c.src && c.name === name && c.file.endsWith('.js'));
  return chunk ? src.slice(0, src.length - rel.length) + chunk.file : null;
}

/** The text of a file as the build under test serves it, by the name the browser asks for ('teacher/router.js' on
    the old build): what a spec that wraps a module sends in its place. @param {string} asked @param {string} [dir] */
export function builtText(asked, dir = distFolder()) {
  return readFileSync(`${dir}/${asked.replace(/^\//, '')}`, 'utf-8');
}

/** The page's one entry file, as its own tag in the build's folder names it ('teacher/app.html' gives
    '/bundle/app-C4OANh9S.js' on the Vite build): the file to fail where the one a spec means is inside it.
    @param {string} page @param {string} [dir] */
export function entryFile(page, dir = distFolder()) {
  const tag = /<script[^>]*data-fv-entry[^>]*>/.exec(readFileSync(`${dir}/${page}`, 'utf-8'));
  return /src="([^"]+)"/.exec(tag ? tag[0] : '')?.[1] || '';
}
