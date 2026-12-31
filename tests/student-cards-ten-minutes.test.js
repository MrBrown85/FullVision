/**
 * Who can see what: a code just made opens its student's grades, so it leaves the teacher's screen ten minutes after it
 * was made, however often Print Again is pressed meanwhile. On the app's own screen, through data-api/cards.ts, which the live
 * site uses. The rest of the rule is in tests/student-cards-held.test.js.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { closePage, kept, openPage, useDoor } from './helpers/student-cards-page.js';
import { cardServer, settle, student } from './helpers/student-cards-server.js';

vi.mock('../data-api/cards.ts', async real => (await import('./helpers/student-cards-page.js')).switched(await real()));

const STUDENTS = [student(11, 'Ana', 'Abel'), student(12, 'Ben', 'Byrne')];
const MINUTE = 60_000;

let server, page;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date('2026-11-18T12:00:00-07:00') });
  server = await cardServer(STUDENTS);
  page = await openPage({ server, students: STUDENTS });
  await useDoor('data-api/cards.ts');
  await page.show();
});
afterEach(async () => {
  await page.close();
  expect(page.errors).toEqual([]);
  closePage();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const pressed = async words => {
  page.press(words);
  await settle();
};
const later = async time => {
  vi.advanceTimersByTime(time);
  await settle();
};
const codesHere = () => server.codes.filter(code => page.words().includes(code) || kept().includes(code));

it('counts ten minutes from when the cards were made, though Print Again was pressed since', async () => {
  await pressed('Make and Print 2 Cards');
  expect(server.codes).toHaveLength(2);
  await later(5 * MINUTE);
  await pressed('Print Again');
  await later(4 * MINUTE);
  await pressed('Print Again');
  expect(page.prints).toHaveLength(3);
  expect(codesHere()).toEqual(server.codes);

  await later(MINUTE + 1000);
  expect(codesHere()).toEqual([]);
  expect(page.has('Print Again')).toBe(false);

  // Cards made after that have ten minutes of their own.
  await page.replace(STUDENTS[0]);
  page.yes('Replace and Print');
  await settle();
  await later(9 * MINUTE);
  expect(codesHere()).toEqual([server.codes.at(-1)]);
});
