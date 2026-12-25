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
await import('../teacher/bulletin-edit-files.ts');
const { PageBulletins } = await import('../teacher/page-bulletins.ts');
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
const file = (kind, title, page_count) => ({ id: U((made += 1)), kind, title, page_count, status: 'ready', paths: [] });
const answer = (bulletins, more = {}) => ({
  data: { bulletins, more: false, can_see: 3, no_card: 0, paused: 0, page_on: true, ...more },
  error: null,
});
const serverHas = (bulletins, more) => server.fake.on('list_bulletins', () => answer(bulletins, more));

const plain = text => text.replaceAll('’', "'").replace(/\s+/g, ' ').trim();
const all = (from, selector) => [...from.querySelectorAll(selector)];

/** What today's page shows of the class, read off the page. */
async function today() {
  PageBulletins.init({ course: cid });
  await settle();
  const sections = [];
  for (const each of document.getElementById('bulletin-feed').children) {
    if (each.matches('.bulletin-day')) sections.push({ name: each.textContent, cards: [] });
    else if (each.matches('article')) sections.at(-1).cards.push(cardToday(each));
  }
  const head = plain(document.querySelector('.bulletin-sub')?.textContent ?? '');
  const viewAsStudent = !!document.querySelector('.bulletin-view-as');
  PageBulletins.destroy();
  refreshBulletins(cid);
  await settle();
  return { head, viewAsStudent, sections };
}

function cardToday(card) {
  const said = selector => plain(card.querySelector(selector)?.textContent ?? '');
  const link = card.querySelector('.bulletin-linkcard');
  const seen = card.querySelector('.bulletin-seen-btn');
  return {
    id: card.getAttribute('data-bulletin-id'),
    label: said('.bulletin-kind-label'),
    time: said('.bulletin-time'),
    words: said('.bulletin-body'),
    link: link && [link.getAttribute('href'), ...all(link, '.bulletin-linkcard-text > span').map(s => s.textContent)],
    files: all(card, '.bulletin-file-name').map(name => plain(name.textContent)),
    bar: seen && /--seen:(\d+)%/.exec(seen.getAttribute('style'))[1],
    foot: all(card, '.bulletin-foot > :not(.bulletin-more)').map(each => plain(each.textContent)),
  };
}

/** The same, from the door and the page's rules. */
function rebuilt() {
  const { state, isPageOn, mayViewAsStudent, readers, feed } = readBulletinsPage(cid);
  const off = 'Students cannot see Bulletins until the Student Page is turned on. Class Settings →';
  const notes = isPageOn ? [readers.withoutCard, readers.paused].filter(Boolean).join(' · ') : off;
  return {
    head: state === 'here' ? notes : '',
    viewAsStudent: mayViewAsStudent,
    sections: feed.sections.map(({ name, cards }) => ({ name, cards: cards.map(cardRebuilt) })),
  };
}

function cardRebuilt({ bulletin, label, time, files, problem }) {
  const { id, words, link, seen, reactions, work } = bulletin;
  const linked = work ? `Linked to ${work.title}` : '';
  const seenWords = seen && [seen.words, seen.notSeen].filter(Boolean).join(' · ');
  return {
    ...{ id, label, time, words },
    link: link && [link.href, link.name, link.site, 'Students are asked before it opens'],
    files: files.map(({ name, pages }) => name + pages.replace(' P', ' p')), // "2 Pages": the owner's change
    bar: seen && String(seen.percent),
    foot: [problem, seenWords, reactions, linked].filter(Boolean).map(plain),
  };
}

describe('the same bulletins, in the same places, with the same words and counts', () => {
  it('pinned first, then by day, the newest first (S1 S2 T1 T2 T7 T8 T9 T10)', async () => {
    const tie = ago(3);
    const linked = { assessment_id: LAB, reactions_on: true, reactions: { heart: 1 } };
    serverHas([
      row(ago(400), { body: 'Last year' }),
      row(ago(9), { body: 'Pinned, older', pinned: true, seen: 3 }),
      row(ago(0, 5), { body: 'Just now', seen: 1, reactions_on: true, reactions: { heart: 1, got_it: 2, done: 1 } }),
      row(tie, { body: 'One of two at once', can_see: 0 }),
      row(tie, { body: 'The other', seen: 2, reactions: { heart: 2 } }),
      row(ago(1), { body: 'Posted long after it was made', created_at: ago(5), idempotency_key: 'late' }),
      row(ago(1, 1), { body: 'Changed since', edited_at: ago(0, 1), assessment_id: LAB }),
      row(ago(7), { body: 'A week ago', assessment_id: DRAFT, reactions_on: true }),
      row(ago(6), { body: 'Its work is deleted', assessment_id: GONE }),
      row(ago(2), { kind: 'reminder', body: 'Forms', pinned: true, pinned_until: '2026-11-19', seen: 1 }),
      row(ago(2), { kind: 'reminder', body: 'No last day' }),
      row(null, { ...linked, body: 'Stalled', created_at: ago(0, 50), visible: false, files: [file('photo', '', 1)] }),
    ]);
    const sending = { key: 'sending', at: ago(0, 1), bulletin: { ...linked, body: 'Still sending' }, files: [] };
    localStorage.setItem(`gb-bulletins-pending-${cid}`, JSON.stringify([sending]));
    const shown = await today();
    // The class holds what it claims to.
    expect(shown.sections.map(({ name, cards }) => [name, cards.length])).toEqual([
      ['Pinned', 2],
      ['Today', 3],
      ['Yesterday', 2],
      ['Sunday', 1],
      ['Saturday', 2],
      ['Wednesday', 1],
      ['Tue, Nov 10', 1],
      [expect.stringMatching(/, 2025$/), 1],
    ]);
    const cards = shown.sections.flatMap(section => section.cards);
    expect(cards[0]).toMatchObject({ label: 'Reminder · Until Thu, Nov 19', bar: '33' });
    expect(cards.flatMap(({ foot }) => foot)).toEqual(
      expect.arrayContaining([
        'Seen by All 3',
        'Seen by 1 of 3 · 2 Not Seen',
        'Not Seen Yet',
        '❤️ 1 · 👍 3',
        'Linked to Light Lab',
        'Linked to Untitled',
        "Its file didn't finish uploading. Delete it and post again.",
      ]),
    );
    const footOf = words => cards.find(card => card.words === words).foot;
    expect(footOf('Still sending')).toEqual(['Not Sent Yet']); // nothing of its work or reactions, stalled or sending
    expect(footOf('Stalled')).toHaveLength(1);
    expect(rebuilt()).toEqual(shown);
    // Students see "Edited" on a changed one. Today's page does not say so, and nor does this one (T13).
    expect(JSON.stringify([shown, rebuilt()])).not.toContain('Edited');
  });

  it('links and files (T1 T3 T4)', async () => {
    serverHas([
      row(ago(0, 1), { link_url: 'https://www.bank.ca@evil.example/pay', link_title: 'The Bank' }),
      row(ago(0, 2), { body: '', link_url: 'https://www.example.com/a?b=1' }),
      row(ago(0, 3), { link_url: 'javascript:alert(1)' }),
      row(ago(0, 4), { body: '', files: [file('photo', '', 1)] }),
      row(ago(0, 5), { files: [file('photo', 'Board', 1)], link_url: 'https://example.com' }),
      row(ago(0, 7), { body: '', files: [file('photo', 'Board', 1), file('photo', 'Desk', 1)] }),
      row(ago(0, 6), { files: [file('pdf', 'Reading', 12), file('pdf', '', 1)] }),
    ]);
    const shown = await today();
    const cards = shown.sections.flatMap(section => section.cards);
    expect(cards.map(({ label }) => label)).toEqual(['Announcement', 'Announcement', 'Announcement', 'Photo', 'Announcement', 'Announcement', 'Announcement']); // prettier-ignore
    expect(cards[0].link.slice(0, 3)).toEqual(['https://evil.example/pay', 'The Bank', 'evil.example']);
    expect(cards[2].link).toBeNull();
    expect(cards[5].files).toEqual(['PDF · Reading12 pages', 'PDF · PDF1 page']);
    expect(rebuilt()).toEqual(shown);
  });

  it('who can read them (N1 N2 N3)', async () => {
    const paused = ids => ids.map(enrollment_id => ({ enrollment_id, paused_at: ago(1), show_overall_grade: 'class' }));
    const heads = [];
    for (const [more, options] of [
      [{ page_on: false, no_card: 2 }, []],
      [{ no_card: 4, paused: 2 }, [...paused([U(1), U(2)]), { enrollment_id: U(3), show_overall_grade: 'hide' }]],
      [{ paused: 3 }, paused([U(1), U(2), U(3)])],
      [{}, []],
    ]) {
      cid = newClass();
      serverHas([], more);
      server.fake.on('list_student_page_options', () => ({ data: { options }, error: null }));
      const shown = await today();
      expect(rebuilt()).toEqual(shown);
      heads.push(shown.head);
    }
    expect(heads).toEqual([
      expect.stringMatching(/^Students cannot see Bulletins until/),
      '4 Have No Card Yet · Ana Test and Ben Test Not Counted (Page Paused)',
      '3 Not Counted (Page Paused)',
      '',
    ]);
  });

  it('View as Student by the class’s own setting, beside the notice and before the list is in', async () => {
    const NONE = { message: 'Could not find the function', code: 'PGRST202' };
    const refused = error => () => ({ data: null, error });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const seen = [];
    for (const [isSettingOn, reply] of [
      [true, () => answer([])],
      [true, () => answer([], { page_on: false })], // turned off on another device: today's page shows both
      [false, () => answer([])], // turned off here, and the save has not gone
      [false, () => answer([], { page_on: false })],
      [true, () => new Promise(() => {})],
      [true, refused({ message: 'offline', code: '504' })],
      [true, refused(NONE)],
    ]) {
      cid = newClass();
      if (!isSettingOn) serverSaysStudentPageOn(cid, false);
      server.fake.on('list_bulletins', reply);
      const shown = await today();
      expect(rebuilt()).toEqual(shown);
      seen.push([readBulletinsPage(cid).state, shown.head.slice(0, 15), shown.viewAsStudent]);
    }
    expect(seen).toEqual([
      ['here', '', true],
      ['here', 'Students cannot', true],
      ['here', '', false],
      ['here', 'Students cannot', false],
      ['coming', '', true],
      ['failed', '', true],
      ['missing', '', true],
    ]);
    cid = newClass();
    saveStudents(cid, []);
    expect((await today()).viewAsStudent).toBe(false);
    expect(rebuilt().viewAsStudent).toBe(false);
  });

  it('in Demo Mode, where the counts are made on the device and a paused or cardless student is in none of them (T8 X8)', async () => {
    const { isDemoMode } = window;
    window.isDemoMode = () => true;
    server.signOut();
    reset.push(() => (window.isDemoMode = isDemoMode));
    const [one, two] = [
      row(ago(0, 9), { reactions_on: true }),
      row(ago(4), { pinned: true, pinned_until: '2026-11-16' }),
    ];
    const [ana, ben, cy] = STUDENTS.map(({ id }) => id);
    const dee = { id: U(4), firstName: 'Dee', lastName: 'Test' };
    saveStudents(cid, [...STUDENTS, dee]);
    localStorage.setItem(`gb-student-page-options-${cid}`, JSON.stringify({ [cy]: { paused_at: ago(1) } }));
    localStorage.setItem(
      `gb-student-cards-${cid}`,
      JSON.stringify([ana, ben, cy].map(enrollment_id => ({ enrollment_id }))),
    );
    localStorage.setItem(
      `gb-bulletins-${cid}`,
      JSON.stringify({
        bulletins: [two, one],
        seen: { [one.id]: [ana, cy, dee.id, 'someone who left'] },
        reactions: { [one.id]: { heart: [ana, cy, dee.id] } },
      }),
    );
    const shown = await today();
    expect(shown.sections.map(({ name }) => name)).toEqual(['Today', 'Friday']); // its last day as pinned has gone by
    expect(shown.sections[0].cards[0].foot).toEqual(['Seen by 1 of 2 · 1 Not Seen', '❤️ 1']);
    expect(shown.head).toBe('1 Have No Card Yet · Cy Test Not Counted (Page Paused)');
    expect(rebuilt()).toEqual(shown);
  });
});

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
