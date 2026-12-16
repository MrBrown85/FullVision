/* Which build the browser specs run against (docs/plans/vite-plan.md, slice 2). FV_BUILD=vite builds and serves
   dist-vite/, the Vite build; unset, dist/, the build Netlify deploys. One switch, read here by playwright.config.js,
   scripts/e2e-server.mjs and the specs, and by scripts/build-e2e.sh in its own words. CI's required checks run dist/
   only; .github/workflows/vite-build.yml runs the Vite build nightly and never gates. tests/e2e-build.test.js. */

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
