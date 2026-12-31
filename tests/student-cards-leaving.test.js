/**
 * Leaving Class Settings while students' sign-in cards are being made, reading the list as something is pressed, and
 * unlocking, in a signed-in class on the app's own screen.
 *
 * Holds, for who can see what: an answer that comes after the teacher has gone prints nothing over another page and leaves
 * no code on the device, and a Yes said too late makes nothing. For a save: a list read before a press never undoes what
 * the press did, and an unlock the server refuses shows Locked again. It takes the place of tests/student-cards.test.js,
 * which held these on the old computer app (deleted Dec 29, 2026).
 *
 * Each runs twice: through data-api/cards.ts, and through data-api/cards.ts, which the live site puts in its place. The server
 * is a stand-in over the real teacher-cards handler (tests/helpers/student-cards-server.js).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closePage, kept, openPage, OTHER_CLASS, useDoor } from './helpers/student-cards-page.js';
import { cardServer, CLASS, gate, settle, student } from './helpers/student-cards-server.js';

vi.mock('../data-api/cards.ts', async real => (await import('./helpers/student-cards-page.js')).switched(await real()));

const [ana, ben] = [student(11, 'Ana', 'Abel'), student(12, 'Ben', 'Byrne')];
const LEAVING = [
  ['Class Settings closes', page => page.close()],
  ['another tab is shown', page => page.show(CLASS, 'students')],
  ['another class is shown', page => page.show(OTHER_CLASS)],
];
const YES = 'Replace and Print';

describe.each(['data-api/cards.ts', 'data-api/cards.ts'])('cards through %s', door => {
  let server, page;

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(async () => {
    await page.close();
    expect(page.errors).toEqual([]);
    for (const code of server.codes) expect(kept()).not.toContain(code);
    closePage();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** The page open on a class where these have a printed card already. */
  async function open(students, printed = []) {
    server = await cardServer(students);
    if (printed.length) await server.give(printed);
    page = await openPage({ server, students });
    await useDoor(door);
    await page.show();
  }
  async function pressed(words) {
    page.press(words);
    await settle();
  }
  async function answered(words) {
    page.yes(words);
    await settle();
  }
  /** The last sheet opens each of these students' pages. */
  const expectSheet = (...students) =>
    expect((page.prints.at(-1) ?? []).map(({ code }) => server.opens(code))).toEqual(students.map(({ id }) => id));

  describe('leaving while cards are being made', () => {
    it.each(LEAVING)('prints nothing and keeps no code when %s before the answer comes', async (_, leave) => {
      await open([ana, ben]);
      const slow = gate();
      server.faults.holdReply = () => slow.opened;
      await pressed('Make and Print 2 Cards');
      await leave(page);
      slow.go();
      await settle();
      // They were made, and nobody has them.
      expect(server.codes).toHaveLength(2);
      expect(page.prints).toEqual([]);
      expect([ana, ben].map(server.isPrinted)).toEqual([false, false]);
      expect(kept()).not.toContain(server.codes[0]);

      // Back again, it says so, and the next press prints cards that open.
      server.faults.holdReply = null;
      await page.show();
      expect(page.card(ana)[1]).toBe('Not Printed');
      expect(page.has('Print Again')).toBe(false);
      await pressed('Make and Print 2 Cards');
      expectSheet(ana, ben);
    });

    it('ignores an answer that comes once the teacher is back, and one more press prints', async () => {
      await open([ana, ben]);
      const slow = gate();
      server.faults.holdReply = turn => (turn === 1 ? slow.opened : undefined);
      await pressed('Make and Print 2 Cards');
      await page.close();
      await page.show();
      slow.go();
      await settle();
      expect(page.prints).toEqual([]);
      expect(page.has('Print Again')).toBe(false);
      await pressed('Make and Print 2 Cards');
      expect(page.prints).toHaveLength(1);
      expectSheet(ana, ben);
    });

    it('ends with one working card each when they are made after the teacher is back and has the list', async () => {
      await open([ana, ben]);
      const slow = gate();
      server.faults.holdSend = turn => (turn === 1 ? slow.opened : undefined);
      await pressed('Make and Print 2 Cards');
      await page.close();
      await page.show();
      slow.go();
      await settle();
      // This list still says neither has one, so the server refuses the press and the list is read again.
      await pressed('Make and Print 2 Cards');
      expect(page.prints).toEqual([]);
      await pressed('Make and Print 2 Cards');
      expect(page.prints).toHaveLength(1);
      expectSheet(ana, ben);
    });

    it('sends no second request once the teacher has gone, so those students keep their old card', async () => {
      const crowd = Array.from({ length: 260 }, (_, at) => student(100 + at, 'Sam', `Row${1000 + at}`));
      await open(crowd, crowd);
      const were = crowd.map(server.live);
      const slow = gate();
      server.faults.holdReply = () => slow.opened;
      await pressed('New Codes for This Class');
      await answered('Make 260 New Cards');
      await page.close();
      slow.go();
      await settle();
      expect(server.requests()).toHaveLength(1);
      expect(crowd.slice(250).map(server.live)).toEqual(were.slice(250));
      expect(page.prints).toEqual([]);
    });
  });

  describe('a Yes said too late', () => {
    // Class Settings closing takes its question with it.
    it.each([
      ...LEAVING.slice(1),
      [
        'the tab went and came back',
        async on => {
          await on.show(CLASS, 'students');
          await on.show();
        },
      ],
    ])('makes nothing after %s', async (_, leave) => {
      await open([ana, ben], [ana]);
      const was = server.live(ana);
      await page.replace(ana);
      expect(page.asks()).toContain('Replace Ana’s Card?');
      await leave(page);
      await answered(YES);
      expect(server.requests()).toEqual([]);
      expect(server.live(ana)).toBe(was);
      expect(page.prints).toEqual([]);
    });

    it('takes the question away when Class Settings closes', async () => {
      await open([ana], [ana]);
      await page.replace(ana);
      await page.close();
      expect(page.asks()).toBe(null);
      expect(server.requests()).toEqual([]);
    });
  });

  describe('a read and a press', () => {
    it('drops a list asked for before a card was replaced, though it comes after', async () => {
      await open([ana, ben], [ana, ben]);
      await page.replace(ana);
      const slow = gate();
      server.faults.read = () => slow.opened;
      vi.advanceTimersByTime(60_000); // the list is read again each minute
      await settle();
      await answered(YES);
      expectSheet(ana);
      slow.go();
      await settle();
      expect(page.card(ana)).toEqual([expect.stringContaining('Card 2'), expect.stringContaining('Printed ')]);
      // So the next card made for her names the one she holds.
      server.faults.read = null;
      page.press(YES);
      await settle();
      expect(page.asks()).toContain('Replace Ana’s Card?');
      await answered(YES);
      expectSheet(ana);
      expect(page.card(ana)[0]).toContain('Card 3');
    });

    it('waits, after a press that failed, for the list to say where each card stands', async () => {
      await open([ana, ben], [ana]);
      const slow = gate();
      server.faults.fail = () => true;
      server.faults.read = () => slow.opened;
      await pressed('Make and Print 1 Card');
      expect(page.isOff('Make and Print 1 Card')).toBe(true);
      server.faults.fail = null;
      slow.go();
      await settle();
      await pressed('Make and Print 1 Card');
      expectSheet(ben);
    });
  });

  describe('unlocking', () => {
    async function openLocked() {
      await open([ana, ben], [ana, ben]);
      await page.close();
      server.lock(ana);
      server.lock(ben);
      await page.show();
      expect(page.card(ana)[1]).toBe('Locked: 5 wrong tries');
    }

    it('unlocks one card on the server, and no other', async () => {
      await openLocked();
      await page.unlock(ana);
      expect([ana, ben].map(server.isLocked)).toEqual([false, true]);
      expect(page.card(ana)[1]).toContain('Printed ');
      expect(page.card(ben)[1]).toBe('Locked: 5 wrong tries');
    });

    it('unlocks every card on the server with Unlock All', async () => {
      await openLocked();
      await pressed('Unlock All');
      expect([ana, ben].map(server.isLocked)).toEqual([false, false]);
      expect(page.card(ben)[1]).toContain('Printed ');
    });

    it.each([
      ['one card', on => on.unlock(ana)],
      ['them all', on => on.press('Unlock All')],
    ])('shows Locked again when the server refuses to unlock %s', async (_, unlock) => {
      await openLocked();
      server.faults.unlock = async () => 'refused';
      await unlock(page);
      await settle();
      expect(server.isLocked(ana)).toBe(true);
      expect(page.card(ana)[1]).toBe('Locked: 5 wrong tries');
    });
  });
});
