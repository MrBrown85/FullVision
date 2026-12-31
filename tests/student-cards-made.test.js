/**
 * Making students' sign-in cards in a signed-in class, on Class Settings' own screen: every card printed opens that
 * student's page, and a card that stopped, or didn't, is never a surprise to the teacher.
 *
 * Holds, for a save: a reply lost on the way, a refusal, no internet, a class over 250, a run that part fails, another
 * tab, and a card the server was never told was printed. It takes the place of tests/student-cards.test.js, which held
 * these on the old computer app (deleted Dec 29, 2026). The rules are docs/DECISIONS.md, ruling 63.
 *
 * Each runs twice: through data-api/cards.ts, and through data-api/cards.ts, which the live site puts in its place. The server
 * is a stand-in over the real teacher-cards handler, since the point is what the app does with each answer; what the
 * database does is database/tests/people.test.mjs.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closePage, kept, openPage, useDoor } from './helpers/student-cards-page.js';
import { cardServer, gate, settle, student } from './helpers/student-cards-server.js';

vi.mock('../data-api/cards.ts', async real => (await import('./helpers/student-cards-page.js')).switched(await real()));

const [ana, ben, cy] = [student(11, 'Ana', 'Abel'), student(12, 'Ben', 'Byrne'), student(13, 'Cy', 'Cole')];
const COULD_NOT = 'Could not make the card';

describe.each(['data-api/cards.ts', 'data-api/cards.ts'])('cards made through %s', door => {
  let server, page;

  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(async () => {
    await page.close();
    expect(page.errors).toEqual([]);
    // Whatever happened, no code is left on this device.
    for (const code of server.codes) expect(kept()).not.toContain(code);
    closePage();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** The page open on a class where these have a card already. */
  async function open(students, { printed = [], unprinted = [] } = {}) {
    server = await cardServer(students);
    if (printed.length) await server.give(printed);
    if (unprinted.length) await server.give(unprinted, false);
    page = await openPage({ server, students });
    await useDoor(door);
    await page.show();
  }
  /** Presses, and waits for all it starts. */
  async function pressed(words) {
    page.press(words);
    await settle();
  }
  async function replaced(each) {
    await page.replace(each);
    page.yes('Replace and Print');
    await settle();
  }
  /** Each card on the last sheet opens the page of the student it names, and the server knows it was printed. */
  function expectSheet(...students) {
    const sheet = page.prints.at(-1) ?? [];
    expect(sheet.map(({ name }) => name)).toEqual(students.map(each => `${each.firstName} ${each.lastName}`));
    expect(sheet.map(({ code }) => server.opens(code))).toEqual(students.map(({ id }) => id));
    expect(students.filter(each => !server.isPrinted(each))).toEqual([]);
  }

  it('makes one for each student with none in hand, in place of the card the list shows, and prints what opens', async () => {
    await open([ana, ben, cy], { printed: [ana], unprinted: [ben] });
    const [anas, bens] = [server.live(ana), server.live(ben)];
    await pressed('Make and Print 2 Cards');
    expect(server.requests().map(({ items }) => items)).toEqual([
      [
        { enrollment_id: ben.id, replaces: bens },
        { enrollment_id: cy.id, replaces: null },
      ],
    ]);
    expectSheet(ben, cy);
    expect(server.live(ana)).toBe(anas);
    expect(page.prints).toHaveLength(1);
  });

  it('prints working cards when the reply is lost, makes each once, and says nothing of it', async () => {
    await open([ana, ben]);
    server.faults.lose = turn => turn === 1;
    await pressed('Make and Print 2 Cards');
    expectSheet(ana, ben);
    // Asked again under the same id, so nothing was made twice; then once more for the codes that went with the reply.
    const [first, again, codes] = server.requests();
    expect(again.request_id).toBe(first.request_id);
    expect(codes.items.map(({ enrollment_id }) => enrollment_id)).toEqual([ana.id, ben.id]);
    expect(server.requests()).toHaveLength(3);
    expect(page.says()).not.toContain(COULD_NOT);
    expect(page.says()).toContain('2 cards went to the printer.');
  });

  it('says whose card stopped when the new one’s code is lost for good, and the next press prints one', async () => {
    await open([ana, ben], { printed: [ana, ben] });
    const was = server.live(ana);
    server.faults.lose = turn => turn === 1;
    server.faults.fail = turn => turn > 2;
    await replaced(ana);
    expect(server.live(ana)).not.toBe(was);
    expect(page.prints).toEqual([]);
    expect(page.says()).toContain('1 student’s old card has stopped and the new one didn’t print: Ana Abel.');
    expect(page.card(ana)[1]).toBe('Not Printed');

    server.faults.fail = null;
    await pressed('Make and Print 1 Card');
    expect(page.asks()).toBe(null);
    expectSheet(ana);
    expect(page.says()).not.toContain('Ana Abel');
  });

  it.each([
    ['the server refuses', { answer: async () => ({ status: 500, json: { error: 'server' } }) }],
    ['there is no internet', { fail: () => true, read: async () => 'refused', printed: async () => 'refused' }],
  ])('prints nothing when %s, says who still has their old card, and works the next time', async (_, faults) => {
    await open([ana, ben], { printed: [ana] });
    const was = server.live(ana);
    Object.assign(server.faults, faults);
    await replaced(ana);
    expect(page.prints).toEqual([]);
    expect(page.has('Print Again')).toBe(false);
    expect(page.says()).toContain(COULD_NOT);
    expect(page.says()).toContain('1 student still has their old card: Ana Abel.');
    expect(server.live(ana)).toBe(was);
    expect(server.isPrinted(ana)).toBe(true);

    for (const name of Object.keys(faults)) server.faults[name] = null;
    if (page.has('Try Again')) await pressed('Try Again');
    page.press('Replace and Print');
    await settle();
    page.yes('Replace and Print');
    await settle();
    expectSheet(ana);
    expect(server.live(ana)).not.toBe(was);
  });

  const crowd = Array.from({ length: 260 }, (_, at) => student(100 + at, 'Sam', `Row${String(at).padStart(3, '0')}`));

  it('makes new codes for a class of 260 in two requests, and prints all 260', async () => {
    await open(crowd, { printed: crowd });
    const were = new Set(crowd.map(server.live));
    await pressed('New Codes for This Class');
    expect(page.asks()).toContain('260 cards stop working now.');
    page.yes('Make 260 New Cards');
    await settle();
    // The function takes 250 students at once.
    expect(server.requests().map(({ items }) => items.length)).toEqual([250, 10]);
    expectSheet(...crowd);
    expect(crowd.filter(each => were.has(server.live(each)))).toEqual([]);
  });

  it('prints the 250 that were made when the second request is refused, and names the 10 whose old card still works', async () => {
    await open(crowd, { printed: crowd });
    const were = crowd.map(server.live);
    server.faults.answer = (_, turn) => (turn === 2 ? { status: 500, json: { error: 'server' } } : undefined);
    await pressed('New Codes for This Class');
    page.yes('Make 260 New Cards');
    await settle();
    expectSheet(...crowd.slice(0, 250));
    expect(crowd.slice(250).map(server.live)).toEqual(were.slice(250));
    const names = crowd.slice(250).map(({ lastName }) => `Sam ${lastName}`);
    expect(page.says()).toContain(`10 students still have their old card: ${names.join(', ')}.`);
  });

  it('tells apart one printed, one stopped with none printed, and one still working', async () => {
    await open([ana, ben, cy], { printed: [ana, ben, cy] });
    const [bens, cys] = [server.live(ben), server.live(cy)];
    // Cy's couldn't be made; Ben's was, and its code never came.
    server.faults.answer = async (post, turn) => {
      if (turn > 1) return { status: 500, json: { error: 'server' } };
      const asked = JSON.parse(post.body);
      const items = asked.items.filter(({ enrollment_id }) => enrollment_id !== cy.id);
      const { status, json } = await server.fn.respond({ ...post, body: JSON.stringify({ ...asked, items }) });
      const results = json.results.map(each => (each.enrollment_id === ben.id ? { ...each, code: undefined } : each));
      return { status, json: { ...json, results: [...results, { enrollment_id: cy.id, result: 'failed' }] } };
    };
    await pressed('New Codes for This Class');
    page.yes('Make 3 New Cards');
    await settle();
    expectSheet(ana);
    expect(server.live(ben)).not.toBe(bens);
    expect(server.live(cy)).toBe(cys);
    expect(page.says()).toContain('1 student still has their old card: Cy Cole.');
    expect(page.says()).toContain('1 student’s old card has stopped and the new one didn’t print: Ben Byrne.');
    expect(page.says()).toContain('Press Make and Print 1 Card to print it.');
  });

  it('leaves a card another tab made first, says nothing of the old one, and the next press replaces it', async () => {
    await open([ana, ben], { printed: [ana, ben] });
    await server.give([ana]);
    const theirs = server.live(ana);
    await replaced(ana);
    expect(server.live(ana)).toBe(theirs);
    expect(page.prints).toEqual([]);
    expect(page.says()).not.toContain('old card');
    expect(page.card(ana)[0]).toContain('Card 2');

    page.press('Replace and Print');
    await settle();
    page.yes('Replace and Print');
    await settle();
    expectSheet(ana);
    expect(page.card(ana)[0]).toContain('Card 3');
  });

  /** The minute after which the list is read again. */
  async function aMinuteLater() {
    vi.advanceTimersByTime(60_000);
    await settle();
  }

  it('shows cards printed while the server has not heard so, and never makes them again unasked', async () => {
    await open([ana, ben]);
    const slow = gate();
    server.faults.printed = () => slow.opened;
    await pressed('Make and Print 2 Cards');
    await aMinuteLater();
    expect(server.isPrinted(ana)).toBe(false);
    expect([ana, ben].map(each => page.card(each)[1])).toEqual([
      expect.stringContaining('Printed '),
      expect.stringContaining('Printed '),
    ]);
    expect(page.has('Make and Print')).toBe(false);
    slow.go();
    await settle();
    expectSheet(ana, ben);
  });

  it('keeps a card printed through a reload when the server refused to hear it, asks before replacing it, and tells it again', async () => {
    await open([ana, ben]);
    server.faults.printed = async () => 'refused';
    await pressed('Make and Print 2 Cards');
    await page.close();
    _reloadCardsPrintedHere();
    await page.show();
    expect(server.isPrinted(ana)).toBe(false);
    expect(page.card(ana)[1]).toContain('Printed ');
    expect(page.has('Make and Print')).toBe(false);
    await page.replace(ana);
    expect(page.asks()).toContain('Replace Ana’s Card?');
    page.yes('Cancel');

    server.faults.printed = null;
    await page.close();
    _reloadCardsPrintedHere();
    await page.show();
    expect([ana, ben].map(server.isPrinted)).toEqual([true, true]);
  });
});
