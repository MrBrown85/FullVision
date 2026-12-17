/**
 * A tab left open across a release (shared/stale-release.ts; docs/plans/vite-plan.md, slice 3). When an import() fails,
 * Vite's loader fires vite:preloadError. The page reloads only when the site's page now names another entry file (the
 * release this tab runs is gone), never for a failed connection, and never over something being typed. A page with a
 * check of its own (shared/auto-update.ts) cancels fv:release-gone and reloads itself.
 */
import { appSource } from './helpers/app-source.js';
import { describe, expect, it, vi } from 'vitest';

const source = appSource(new URL('../shared/stale-release.ts', import.meta.url)).replace('export {};', '');
const PAGE = '<script data-fv-entry type="module" src="/bundle/index-NEW.js"></script>';

/** The file run in a page whose entry is `entry`, on a site that answers `answer()` for the page. */
function open({ entry = '/bundle/index-OLD.js', answer = async () => ({ ok: true, text: async () => PAGE }) } = {}) {
  const listeners = {};
  const page = {
    said: [],
    cancel: false,
    asked: [],
    reload: vi.fn(),
    active: null,
    fields: [],
    fail: () => listeners['vite:preloadError'](),
  };
  const window = {
    addEventListener: (type, fn) => (listeners[type] = fn),
    dispatchEvent: event => (page.said.push(event.type), !page.cancel),
  };
  const document = {
    querySelector: () => (entry ? { getAttribute: () => entry } : null),
    querySelectorAll: () => page.fields,
    get activeElement() {
      return page.active;
    },
  };
  const fetch = (...args) => (page.asked.push(args), answer());
  const location = { pathname: '/s/', hash: '#P3R8-WDK4', reload: page.reload };
  new Function('window', 'document', 'location', 'fetch', source)(window, document, location, fetch);
  return page;
}

describe('a failed import() in a tab left open across a release', () => {
  it('reloads when the site’s page names another entry, asking for the page alone, fresh, as a page', async () => {
    const page = open();
    await page.fail();
    expect(page.asked).toEqual([['/s/', { cache: 'no-store', headers: { Accept: 'text/html' } }]]);
    expect(page.said).toEqual(['fv:release-gone']);
    expect(page.reload).toHaveBeenCalledTimes(1);
    // A second file that failed beside it does not reload again.
    await page.fail();
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the release is still this one, or the site cannot be asked: the screen says its own', async () => {
    const answers = [
      async () => ({ ok: true, text: async () => PAGE.replace('NEW', 'OLD') }),
      async () => ({ ok: false, text: async () => 'Not found' }),
      () => Promise.reject(new TypeError('Failed to fetch')),
    ];
    for (const answer of answers) {
      const page = open({ answer });
      await page.fail();
      expect(page.said).toEqual([]);
      expect(page.reload).not.toHaveBeenCalled();
    }
    // A copy of the page from before entries has no tag to compare.
    const old = open({ entry: null });
    await old.fail();
    expect(old.reload).not.toHaveBeenCalled();
  });

  it('leaves the reload to a page that cancels fv:release-gone', async () => {
    const page = open();
    page.cancel = true;
    await page.fail();
    expect(page.said).toEqual(['fv:release-gone']);
    expect(page.reload).not.toHaveBeenCalled();
  });

  it('does not reload over a field with the cursor, or one holding something typed or chosen', async () => {
    const page = open();
    page.active = { tagName: 'TEXTAREA' };
    await page.fail();
    page.active = { tagName: 'DIV', isContentEditable: true };
    await page.fail();
    page.active = { tagName: 'BUTTON' };
    page.fields = [{ value: 'essay.jpg', defaultValue: '' }];
    await page.fail();
    expect(page.reload).not.toHaveBeenCalled();
    // A value the page drew is not typed.
    page.fields = [{ value: '1234567', defaultValue: '1234567' }];
    await page.fail();
    expect(page.reload).toHaveBeenCalledTimes(1);
  });
});
