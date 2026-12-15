/* Demo Mode leaves the sign-in page for the Dashboard at once, which cancels the service worker's load that page
   began (login.html catches the failed registration, and the Dashboard registers the worker again). WebKit logs a
   cancelled load as "Cannot load …/sw.js due to access control checks.", and Playwright's WebKit reports every
   logged error as a page error, thrown or not; a thrown one has a stack. A spec that fails on any page error skips
   this one message and nothing else. Issue 2587; the same rule is in e2e/student-settings.spec.js (PR 2609). */

/** @param {Error} e */
export function cancelledSwLoad(e) {
  return !e.stack && /\/sw\.js due to access control checks\.$/.test(e.message);
}
