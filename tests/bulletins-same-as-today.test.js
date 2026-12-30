/**
 * The rebuilt Bulletins page says what today's page says: made-up classes are drawn by today's page
 * (teacher/page-bulletins.ts) and read through the door (data-api/bulletins.ts) and the page's rules
 * (features/bulletins/model/feed.ts), and every bulletin, its place, its words and its counts must be the same. Then what
 * the door alone answers for: whose bulletins they are, and what it says when they did not come.
 * Lines: docs/plans/observations-bulletins-parity.md.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, clearClass, seedClass, serverSaysStudentPageOn, settle, signIn } from './helpers/pin-save-paths.js';

// A page of its own, before the door is loaded: the door listens to it.
const page = parseHTML('<!DOCTYPE html><html><body><div id="main"></div></body></html>');
globalThis.document = page.document;
globalThis.CustomEvent = page.CustomEvent;
globalThis.reportError = error => {
  throw error;
};
globalThis.PreviewStudent ??= {}; // today's View as Student is offered only when its preview has loaded
const { followBulletins, leaveBulletins, readBulletins, readBulletinsState, readReaders, refreshBulletins } =
  await import('../data-api/bulletins.ts');
const { onChange } = await import('../data-api/changes.ts');
const { readBulletinsPage, readersWords } = await import('../features/bulletins/model/feed.ts');

const NOW = new Date(2026, 10, 17, 12); // a Tuesday
const ago = (days, minutes = 0) => new Date(NOW.getTime() - days * 86_400_000 - minutes * 60_000).toISOString();
const STUDENTS = ['Ana', 'Ben', 'Cy'].map((firstName, i) => ({ id: U(i + 1), firstName, lastName: 'Test' }));
const [LAB, DRAFT, GONE] = [U(51), U(52), U(53)];

let classes = 500;
let cid;
let server;
let ticket;
const reset = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  localStorage.clear();
  server = signIn();
  cid = newClass();
});
afterEach(() => {
  leaveBulletins(ticket);
  for (const undo of reset.splice(0)) undo();
  server.signOut();
  vi.useRealTimers();
});

function newClass(id = U((classes += 1))) {
  const assessments = [
    { id: LAB, title: 'Light Lab', tagIds: [] },
    { id: DRAFT, title: '', isDraft: true, tagIds: [] },
  ];
  seedClass(id, {
    students: STUDENTS,
    assessments,
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  serverSaysStudentPageOn(id);
  reset.push(() => {
    serverSaysStudentPageOn(id, false);
    clearClass(id);
  });
  return id;
}

let made = 1000;
const row = (posted, more = {}) => ({
  id: U((made += 1)),
  kind: 'announcement',
  body: `Words ${made}`,
  pinned: false,
  visible: true,
  posted_at: posted,
  created_at: posted,
  files: [],
  seen: 0,
  can_see: 3,
  ...more,
});
const answer = (bulletins, more = {}) => ({
  data: { bulletins, more: false, can_see: 3, no_card: 0, paused: 0, page_on: true, ...more },
  error: null,
});
const serverHas = (bulletins, more) => server.fake.on('list_bulletins', () => answer(bulletins, more));

describe('the door', () => {
  const wordsOf = id => readBulletins(id).map(({ words }) => words);

  it('keeps an answer for the class it was asked for, whichever is open when it comes', async () => {
    const other = newClass();
    const waiting = {};
    server.fake.on('list_bulletins', ({ p_course_id: id }) => new Promise(resolve => (waiting[id] = resolve)));
    ticket = followBulletins(cid);
    await settle();
    ticket = followBulletins(other);
    await settle();
    waiting[cid](answer([row(ago(0), { body: 'For the first class' })]));
    await settle();
    expect(readBulletinsState(other)).toBe('coming');
    expect(wordsOf(other)).toEqual([]);
    waiting[other](answer([row(ago(0), { body: 'For the other' })], { no_card: 2 }));
    await settle();
    expect([wordsOf(cid), wordsOf(other)]).toEqual([['For the first class'], ['For the other']]);
    expect([readReaders(cid).withoutCard, readReaders(other).withoutCard]).toEqual([0, 2]);
  });

  it('says they could not be read, whichever way the call broke, and then has them (M9 M10)', async () => {
    const says = async (id, reply) => {
      server.fake.on('list_bulletins', reply);
      refreshBulletins(id);
      await settle();
      return readBulletinsState(id);
    };
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = () => Promise.reject(new Error('Failed to fetch'));
    const refused = () => ({ data: null, error: { message: 'simulated offline', code: '504' } });
    expect(readBulletinsState(cid)).toBe('coming');
    expect(await says(cid, broken)).toBe('failed');
    expect(await says(cid, () => answer([]))).toBe('here');
    expect(await says(cid, refused)).toBe('here'); // what was read still stands
    const [second, third] = [newClass(), newClass()];
    expect(await says(second, refused)).toBe('failed');
    expect(readBulletinsPage(second).state).toBe('failed');
    const none = { message: 'Could not find the function', code: 'PGRST202' };
    expect(await says(third, () => ({ data: null, error: none }))).toBe('missing');
  });

  it('asks at once, every 15 seconds while the page is in view, and on coming back to it', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW });
    let asked = 0;
    server.fake.on('list_bulletins', () => answer([], { no_card: (asked += 1) }));
    const show = async state => {
      document.visibilityState = state;
      document.dispatchEvent(new CustomEvent('visibilitychange'));
      await settle();
    };
    const wait = async seconds => {
      vi.advanceTimersByTime(seconds * 1000);
      await settle();
    };
    ticket = followBulletins(newClass()); // another class takes its place
    await settle();
    asked = 0;
    ticket = followBulletins(cid);
    const counts = [];
    for (const step of [
      () => wait(0),
      () => wait(15),
      () => wait(15),
      () => show('hidden'),
      () => wait(60),
      () => show('visible'),
    ]) {
      await step();
      counts.push(asked);
    }
    leaveBulletins(ticket);
    await wait(60);
    await show('visible');
    expect([...counts, asked]).toEqual([1, 2, 3, 3, 3, 4, 4]);
  });

  it.each([
    ['another class', () => newClass()],
    ['the same class', id => id],
  ])('is left by whoever follows now, not by a page that has gone, when %s was opened after it', async (_, nextOf) => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW });
    const asked = [];
    server.fake.on('list_bulletins', ({ p_course_id: id }) => (asked.push(id), answer([])));
    const next = nextOf(cid);
    const wait = async () => {
      asked.length = 0;
      vi.advanceTimersByTime(15_000);
      await settle();
      return asked.slice();
    };
    const first = followBulletins(cid);
    ticket = followBulletins(next);
    await settle();
    leaveBulletins(first);
    expect(await wait()).toEqual([next]);
    leaveBulletins(ticket);
    expect(await wait()).toEqual([]);
  });

  it('says something changed only when it did: the state, a bulletin, a count, the day or who is paused', async () => {
    let changes = 0;
    reset.push(onChange(({ data }) => (changes += Number(data))));
    const changesAfter = async ready => {
      ready();
      changes = 0;
      refreshBulletins(cid);
      await settle();
      return changes;
    };
    const one = row(ago(0));
    const counts = [];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const ready of [
      () => server.fake.on('list_bulletins', () => ({ data: null, error: { message: 'offline', code: '504' } })),
      () => serverHas([], { can_see: 0 }),
      () => serverHas([one]),
      () => {},
      () => serverHas([{ ...one, seen: 1 }]),
      () => serverHas([{ ...one, seen: 1 }], { no_card: 1 }),
      () => vi.setSystemTime(ago(-1)),
      () => {},
    ])
      counts.push(await changesAfter(ready));
    expect(counts).toEqual([1, 1, 1, 0, 1, 1, 1, 0]);

    // Who is paused comes after the bulletins that count them.
    let paused;
    serverHas([one], { paused: 1 });
    server.fake.on('list_student_page_options', () => new Promise(resolve => (paused = resolve)));
    ticket = followBulletins(cid);
    await settle();
    expect(readersWords(readReaders(cid)).paused).toBe('1 Not Counted (Page Paused)');
    changes = 0;
    const options = [{ enrollment_id: U(1), paused_at: ago(1), show_overall_grade: 'class' }];
    paused({ data: { options }, error: null });
    await settle();
    expect(changes).toBe(1);
    expect(readersWords(readReaders(cid)).paused).toBe('Ana Test Not Counted (Page Paused)');
  });

  it('takes View as Student away as soon as Student Page is turned off here, before the server says so', async () => {
    serverHas([]);
    refreshBulletins(cid);
    await settle();
    expect(readBulletinsPage(cid)).toMatchObject({ isPageOn: true, mayViewAsStudent: true });
    let changes = 0;
    reset.push(onChange(({ data }) => (changes += Number(data))));
    saveReturnSettings(cid, { student_page_enabled: false });
    expect(readBulletinsPage(cid)).toMatchObject({ isPageOn: true, mayViewAsStudent: false });
    await settle();
    expect(changes).toBeGreaterThan(0);
  });

  it('never says a class the server doesn’t have yet could not be read: it was not asked', async () => {
    const made = newClass('cmade1');
    refreshBulletins(made);
    await settle();
    expect(readBulletinsState(made)).toBe('coming');
    expect(server.sent()).toEqual([]);
  });

  it('gives the same list back when an answer says the same thing, so nothing is drawn again (M8)', async () => {
    const same = [row(ago(0))];
    serverHas(same);
    refreshBulletins(cid);
    await settle();
    const before = readBulletins(cid);
    expect(before).toHaveLength(1);
    refreshBulletins(cid);
    await settle();
    expect(readBulletins(cid)).toBe(before);
  });
});
