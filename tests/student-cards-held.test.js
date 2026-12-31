/**
 * Who can see what: the codes of students' cards just made are on the page only to be printed again or shown, and they
 * leave it after ten minutes, or as the page is put away. A code opens the student's grades, and a teacher's screen is
 * often left open in front of a class.
 *
 * On the app's own screen, through data-api/cards.ts, which the live site uses. The rule is the old computer app's
 * (tests/student-cards.test.js: "Print Again is gone after ten minutes", "goes by the clock … with the timer held back",
 * "back from the browser's Back cache").
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { closePage, kept, openPage, useDoor } from './helpers/student-cards-page.js';
import { cardServer, settle, student } from './helpers/student-cards-server.js';

vi.mock('../data-api/cards.ts', async real => (await import('./helpers/student-cards-page.js')).switched(await real()));

const [ana, ben] = [student(11, 'Ana', 'Abel'), student(12, 'Ben', 'Byrne')];
const MINUTE = 60_000;

let server, page;
beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date('2026-11-18T12:00:00-07:00') });
  server = await cardServer([ana, ben]);
  page = await openPage({ server, students: [ana, ben] });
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

async function pressed(words) {
  page.press(words);
  await settle();
}
async function later(time) {
  vi.advanceTimersByTime(time);
  await settle();
}
/** Which of the cards made have their code somewhere on the page, or on this device. */
const codesHere = () => server.codes.filter(code => page.words().includes(code) || kept().includes(code));

it('has the codes of the cards just made for ten minutes, and then nowhere', async () => {
  await pressed('Make and Print 2 Cards');
  expect(server.codes).toHaveLength(2);
  await later(9 * MINUTE);
  expect(codesHere()).toEqual(server.codes);
  expect(page.has('Print Again')).toBe(true);

  await later(MINUTE + 1000);
  expect(codesHere()).toEqual([]);
  expect(page.has('Print Again')).toBe(false);
});

it('goes by the clock: a computer asleep for three hours has no codes once it is awake', async () => {
  await pressed('Make and Print 2 Cards');
  // Asleep, no timer runs. The first one after it wakes is a second away.
  vi.setSystemTime(Date.now() + 180 * MINUTE);
  await later(1000);
  expect(codesHere()).toEqual([]);
  expect(page.has('Print Again')).toBe(false);
});

it('takes away a card shown on the screen after ten minutes too', async () => {
  await server.give([ana]);
  await page.show();
  await later(MINUTE); // the list is read again, and has her card
  const before = server.codes.length;
  page.press('Ana Abel');
  await settle();
  page.press('Replace and Show');
  await settle();
  page.yes('Replace and Show');
  await settle();
  expect(server.codes).toHaveLength(before + 1);
  const code = server.codes.at(-1);
  expect(server.opens(code)).toBe(ana.id);
  expect(page.words()).toContain(code);
  await later(10 * MINUTE + 1000);
  expect(page.words()).not.toContain(code);
});

it('has no code once the page has been put away', async () => {
  await pressed('Make and Print 2 Cards');
  expect(codesHere()).toEqual(server.codes);
  page.putAway();
  await settle();
  expect(codesHere()).toEqual([]);
  expect(page.has('Print Again')).toBe(false);
});

// Left out by name: "ten minutes from when they were made, though Print Again was pressed since". The live site counts ten
// more from each Print Again (features/class-settings/web/useCards.ts, useHeld); the old app did not. It is in the list of
// live faults, and its test comes with the fix.
