// @ts-check
/* A tab left open across a release (docs/plans/vite-plan.md, "The Service Worker").

   On the Vite build a screen loaded on demand is a file named after its contents, and a new release drops the old
   names. A tab still running the old release then asks for a file that is gone: the import() fails, and Vite's loader
   says so with `vite:preloadError`. It says the same when the connection failed, so this file first asks the site for
   the page again. Only when that page no longer names this page's entry file is the release gone, and then it says
   `fv:release-gone` on window. The teacher's pages take it from there (shared/auto-update.js, which knows the
   outbox). Nobody does on the student page, which has no worker and no outbox: it reloads here, unless something is
   being typed. The reload brings the new release, whose page names its own entry, so one failure never asks twice.

   Served unbuilt, and on scripts/build.sh's build, nothing fires the first event and none of this runs. */

/** Whether the site now serves another release than this page runs. False when it cannot be asked. */
async function releaseGone() {
  try {
    const entry = /** @type {Element} */ (document.querySelector('script[data-fv-entry]')).getAttribute('src');
    // As a page, so a service worker answers it from the network first (sw.js, answerPage).
    const page = await fetch(location.pathname, { cache: 'no-store', headers: { Accept: 'text/html' } });
    return page.ok && !(await page.text()).includes(String(entry));
  } catch {
    return false;
  }
}

/** A field has the cursor, or holds something typed or chosen since it was drawn. */
function typing() {
  const at = /** @type {HTMLElement | null} */ (document.activeElement);
  if (at && (at.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(at.tagName))) return true;
  const fields = /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('input, textarea'));
  return [...fields].some(el => el.value !== el.defaultValue);
}

let reloading = false;
window.addEventListener('vite:preloadError', async () => {
  if (!(await releaseGone()) || reloading) return;
  // Cancelled: the page has a check of its own and took it.
  if (!window.dispatchEvent(new Event('fv:release-gone', { cancelable: true })) || typing()) return;
  reloading = true;
  location.reload();
});

export {};
