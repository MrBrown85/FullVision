/**
 * A browser spec that lands on the teacher app (/dashboard or /teacher-mobile/)
 * and then moves pages, reloads or runs code in the page must first wait for
 * boot to finish: `await appBooted(page)` (e2e/app-booted.js). Before that the
 * address already reads /dashboard while boot is still loading the class
 * behind its loading screen, and boot's own first draw clears what the spec
 * did. e2e/help-panel.spec.js failed about one run in five that way (#2699);
 * on main at 9023f3b95, five specs moved pages during boot 316 times in 560
 * slowed runs.
 *
 * Checked: the first statement after each such `waitForURL`. A spec that waits
 * on something boot draws first (a locator, `waitForFunction`) is fine.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const E2E = resolve(__dirname, '../e2e');

/* Specs that act during boot on purpose. file:line of the waitForURL. */
const ON_PURPOSE = new Map([
  ['account-open-failed.spec.js:31', 'makes the next boot fail, then reloads to see it'],
  ['demo-mode-pill.spec.js:102', 'leaves for the sign-in page at once'],
  ['signup-confirmation.spec.js:91', 'leaves for the sign-in page at once'],
  ['mobile-bulletins.spec.js:20', 'only writes localStorage, then reloads'],
  ['outbox-idb.spec.js:354', 'tests a class that waits for an outbox loading late, so its tab acts during boot'],
  [
    'reduce-motion-identity.spec.js:139',
    'its saved fingerprint (e2e/fixtures/reduce-motion-off.json) was taken from a page moved during boot; re-record it with FV_WRITE_FP=1 and add appBooted together',
  ],
]);

const ACTS = /Router\.navigate|page\.goto\(|page\.reload\(|page\.evaluate\(/;
/* Opening an app page by its address is landing on the app too. Since slice 9 Demo Mode's class arrives by import(),
   after the page's load event, so goto() returns before it: the next line must wait, not act or hand back (a return,
   or the end of a top-level helper). */
const OPENS_APP =
  /^\s*await (\w+)\.goto\(\s*['"`]\/(dashboard|gradebook|assignments|bulletins|student|observations|reports|class)/;
const ACTS_AFTER_OPEN = /Router\.navigate|\.goto\(|\.reload\(|\.evaluate\(|^\s*return\b|^\}/;

function movesDuringBoot() {
  const found = [];
  for (const f of readdirSync(E2E).filter(n => n.endsWith('.spec.js'))) {
    const lines = readFileSync(resolve(E2E, f), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!/waitForURL\(.*(dashboard|teacher-mobile)/.test(line)) return;
      let j = i + 1;
      while (j < lines.length && (/^\s*$/.test(lines[j]) || /^\s*\/\//.test(lines[j]))) j++;
      const next = lines[j] || '';
      if (!/appBooted\(/.test(next) && ACTS.test(next)) found.push(`${f}:${i + 1}`);
    });
    lines.forEach((line, i) => {
      if (!OPENS_APP.test(line)) return;
      let j = i + 1;
      while (j < lines.length && (/^\s*$/.test(lines[j]) || /^\s*\/\//.test(lines[j]))) j++;
      const next = lines[j] || '';
      if (!/appBooted\(/.test(next) && ACTS_AFTER_OPEN.test(next)) found.push(`${f}:${i + 1}`);
    });
  }
  return found;
}

describe('browser specs wait for the teacher app to boot before acting', () => {
  it('every spec that acts right after landing on the app calls appBooted first', () => {
    const unexpected = movesDuringBoot().filter(at => !ON_PURPOSE.has(at));
    expect(
      unexpected,
      'add `await appBooted(page);` (import { appBooted } from ./app-booted.js) after these waitForURL lines',
    ).toEqual([]);
  });

  it('lists no spec as acting on purpose that no longer does', () => {
    const now = new Set(movesDuringBoot());
    expect([...ON_PURPOSE.keys()].filter(at => !now.has(at))).toEqual([]);
  });
});
