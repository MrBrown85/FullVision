/**
 * The browser tests that wait for the live data layer are named one by one (e2e/waiting.js). A name that fits no test would
 * leave the list longer than it is, and a grade, a save or who sees what may not wait without saying what guards it meanwhile.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { WAITING } from '../e2e/waiting.js';
import { titlesIn } from './test-titles.js';

const REASONS = ['fake', 'store', 'fault', 'wanted', 'never', 'carry', 'slow'];
/** Failed on the live layer and nobody has said why yet, since that day. */
const SORTING = /^being sorted since \d{4}-\d{2}-\d{2}$/;
const all = Object.entries(WAITING).flatMap(([file, titles]) =>
  Object.entries(titles).map(([title, said]) => ({ name: `${file} › ${title}`, said })),
);

it('every test that waits is there, once', () => {
  const env = { ...process.env, FV_LAYER: 'new', FV_WAITING: '1', FV_FLAKY: '' };
  const listed = all.length
    ? execFileSync('npx', ['playwright', 'test', '--list', '--reporter=list', '--project=chromium'], {
        env,
        encoding: 'utf8',
      })
    : '';
  const found = [...listed.matchAll(/^ {2}\[chromium\] › ([^ ]+?):\d+:\d+ › (.+)$/gm)].map(
    ([, file, title]) => `${file} › ${title}`,
  );
  expect(found.toSorted()).toEqual(all.map(({ name }) => name).toSorted());
}, 60_000);

it('each says why, and one about a grade, a save or access says what guards it meanwhile', () => {
  for (const { name, said } of all) {
    const [why, about, match = ''] = said;
    if (!SORTING.test(why)) expect(REASONS, name).toContain(why);
    if (!about) continue;
    expect(['grade', 'save', 'access'], name).toContain(about);
    const [, file, title] = /^([^:]+): (.+)$/s.exec(match) ?? [];
    expect(title, `${name} names no match`).toBeTruthy();
    if (file === 'none') continue;
    expect(existsSync(file), `${name}: ${file}`).toBe(true);
    // The whole title of a test there, so whoever names it has read what it says it holds.
    expect(titlesIn(file), name).toContain(title);
  }
});
