// @ts-check
/* module-script.js — the script tag for an app file a page fetches on demand that is a module
   (docs/plans/es-modules-plan.md): the data banks, the sentence bank, Demo Mode's sample class and the Word
   equations. It adds the file's modulepreload link to the page first, as every module tag a page has comes with
   one (e2e/modules-pilot.spec.js), and hands back the script, not yet in the page: the caller sets its onload and
   onerror, then appends it. */

/** @param {string} src the file's address, as a script's src */
export function moduleScript(src) {
  const el = document.createElement('script');
  el.type = 'module';
  el.src = src;
  const pre = document.createElement('link');
  pre.rel = 'modulepreload';
  pre.href = el.src;
  document.head.appendChild(pre);
  return el;
}

window.moduleScript = moduleScript; // bridge for the tests that run an importer's text (tests/helpers/app-source.js)
