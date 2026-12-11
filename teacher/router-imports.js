// @ts-check
/* router-imports.js: the files teacher/router.js loads on demand that are modules (docs/plans/es-modules-plan.md,
   slice 9). Each has its own import() with a literal path, so a build that follows imports finds every one. The
   router still runs a list's files in its own order (_onDemand in router.js), one after the other: a file named
   here is loaded with its import(), any other with a script tag. scripts/modules/convert.mjs writes these lines
   when it converts a file the router loads, in the router's order; tests/reports-on-demand.test.js checks that
   each key is the file its import() names. */
/** @type {Record<string, () => Promise<unknown>>} */
export const RouterImports = {};

window.RouterImports = RouterImports; // bridge until teacher/router.js imports it
