// The Observations page's rules. Each test names the lines of observations-bulletins-parity.md (git tag before-lean)
// it proves.
import { describe, expect, it } from 'vitest';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { toObservationId, toRowId } from '../../../data-api/ids.ts';
import type { Noticed } from '../model/feed.ts';
import { NO_FILTERS } from '../model/filters.ts';
import { dayName, feedOf, openFeed, othersWords, quotedWords, showMore, STEP } from '../model/feed.ts';
import { TYPES } from '../model/kinds.ts';
import { ana, ben, cy, madeNote, resilience } from './made.ts';

const SECRET = 'Upset about home';
const note = madeNote;
const noticed = (notes: readonly ClassObservation[], more: Partial<Noticed> = {}): Noticed => ({
  state: 'here',
  mayHaveOlder: false,
  isOlderComing: false,
  notes,
  students: [ana, ben],
  terms: [],
  map: [],
  today: '2026-10-16',
  ...more,
});
const asked = (limit = STEP, uncovered: readonly string[] = []) => ({
  staying: [],
  limit,
  uncovered,
  filters: NO_FILTERS,
});
const feed = (notes: readonly ClassObservation[], limit = STEP, uncovered: readonly string[] = []) =>
  feedOf(noticed(notes), asked(limit, uncovered));
const cards = (...given: Parameters<typeof feed>) => feed(...given).days.flatMap(day => day.cards);

describe('private words (F5 F6)', () => {
  const PRIVATE = 'Private';
  const REFLECTION = 'From a reflection. Not used in reports.';
  it.each([
    ['strength', false, ''],
    ['growth', false, ''],
    ['concern', false, PRIVATE],
    ['note', false, PRIVATE],
    [null, false, ''],
    ['strength', true, REFLECTION],
    ['growth', true, REFLECTION],
    ['concern', true, REFLECTION],
    ['note', true, REFLECTION],
    [null, true, REFLECTION],
  ] as const)('type %s, from a reflection %s: "%s"', (type, isFromReflection, privacy) => {
    const secret = note({ type, isFromReflection, text: SECRET });
    const [card] = cards([secret]);
    const isCovered = privacy !== '';
    expect(card).toMatchObject({ privacy, isCovered, text: isCovered ? '' : SECRET });
    // Nothing a screen is given has the words in it.
    expect(JSON.stringify(feed([secret])).includes(SECRET)).toBe(!isCovered);
  });

  it('is asked of every type there is', () => expect(TYPES).toHaveLength(4));

  it('shows on the one card asked for, and no other, even of one note for two students', () => {
    const both = { id: toObservationId('shared'), type: 'concern', text: SECRET } as const;
    const notes = [note(both), note({ ...both, studentId: ben.id })];
    const [first] = cards(notes);
    expect(cards(notes, STEP, [first?.key ?? '']).map(({ text }) => text)).toEqual([SECRET, '']);
  });
});

describe('the days (E1 E4 E5 E9)', () => {
  it('has the newest first, and counts all of a day, shown or not', () => {
    const notes = [note({ day: '2026-10-16' }), note({ day: '2026-10-15' }), note({ day: '2026-10-15' })];
    const { days, more } = feed(notes, 2);
    expect(days.map(({ name, count, cards: some }) => [name, count, some.length])).toEqual([
      ['Today', '1 Observation', 1],
      ['Yesterday', '2 Observations', 1],
    ]);
    expect(more).toBe('Showing the newest 2 of 3.');
    expect(feed(notes).more).toBe('');
  });

  it('opens on the newest 50 with no filter on, and Show More adds 50 and keeps the rest', () => {
    expect(openFeed()).toEqual({ limit: 50, uncovered: [], filters: NO_FILTERS, staying: [] });
    const wanted = { limit: 50, uncovered: ['a|b'], filters: { ...NO_FILTERS, search: 'lab' }, staying: [] };
    expect(showMore(wanted)).toEqual({ ...wanted, limit: 100 });
  });

  it('claims no total once there may be older ones it was not given', () => {
    const of = (mayHaveOlder: boolean) => feedOf(noticed([note(), note()], { mayHaveOlder }), asked(1)).more;
    expect(of(false)).toBe('Showing the newest 1 of 2.');
    expect(of(true)).toBe('Showing the newest 1 of at least 2.');
  });

  it('names a day, over the end of a month and of a year', () => {
    expect(dayName('2026-10-16', '2026-10-20')).toBe('Friday, Oct 16');
    expect(dayName('2026-12-31', '2027-01-01')).toBe('Yesterday');
  });

  it('leaves out a student who has withdrawn, and does not count them', () => {
    const { days } = feed([note(), note({ studentId: cy.id })]);
    expect(days.map(({ count, cards: some }) => [count, some.length])).toEqual([['1 Observation', 1]]);
  });
});

describe('with nothing to show (E6)', () => {
  const empty = (state: Noticed['state']) => feedOf(noticed([], { state }), asked()).empty;

  it('says there are none only once they have loaded', () => {
    expect(empty('here')).toMatchObject({ title: 'No Observations Yet', canTryAgain: false });
    expect(empty('failed')).toMatchObject({ title: 'Observations Didn’t Load', canTryAgain: true });
    expect(empty('coming')).toBeNull();
    expect(empty('unchecked')).toMatchObject({ title: 'Checking for updates…', canTryAgain: false });
    expect(empty('offline')).toEqual(empty('here')); // as today; the offline bar says the rest
  });

  it('says none match only where it may say there are none (E6)', () => {
    const wanting = { ...asked(), filters: { ...NO_FILTERS, search: 'nothing like this' } };
    const title = (more: Partial<Noticed>) => feedOf(noticed([note()], more), wanting).empty?.title;
    expect(title({ state: 'here' })).toBe('No Matching Observations');
    expect(title({ state: 'offline', mayHaveOlder: true })).toBe('No Matching Observations');
    expect(title({ state: 'failed' })).toBe('Observations Didn’t Load');
    expect(title({ state: 'unchecked' })).toBe('Checking for updates…');
    expect(title({ state: 'coming' })).toBeUndefined();
  });

  it('says neither while older ones are on their way, nor when they never came (E6)', () => {
    const wanting = { ...asked(), filters: { ...NO_FILTERS, search: 'nothing like this' } };
    const coming = { mayHaveOlder: true, isOlderComing: true };
    const failed = { title: 'Observations Didn’t Load', canTryAgain: true };
    expect(feedOf(noticed([note()], coming), wanting).empty?.title).toBe('Checking for updates…');
    expect(feedOf(noticed([], coming), asked()).empty?.title).toBe('Checking for updates…');
    expect(feedOf(noticed([note()], { mayHaveOlder: true }), wanting).empty).toMatchObject(failed);
    // Some that match are shown all the same.
    expect(feedOf(noticed([note()], coming), asked()).empty).toBeNull();
  });

  it('shows the copy on this device when newer ones did not load', () => {
    const { empty: none, days } = feedOf(noticed([note()], { state: 'failed' }), asked(1));
    expect(none).toBeNull();
    expect(days).toHaveLength(1);
  });
});

describe('a card', () => {
  it('names the others a note was written for: the same words in the same minute (F3 F4)', () => {
    const [text, written] = ['Helped tidy', '2026-10-16T19:00:20.000Z'];
    const together = [note({ text }), note({ text, written, studentId: ben.id })];
    expect(cards(together).map(({ others }) => others)).toEqual(['with Ben Lee', 'with Ana Ruiz']);
    const apart = [note({ text }), note({ text, written: '2026-10-16T19:01:00.000Z', studentId: ben.id })];
    expect(cards(apart).map(({ others }) => others)).toEqual(['', '']);
    expect(cards([note({ text }), note({ text, studentId: cy.id })])[0]?.others).toBe('');
  });

  it('names them in the class’s order, whichever copy was stamped first', () => {
    const three = [cy, ben, ana].map((who, at) =>
      note({ text: 'Shared', written: `2026-10-16T18:01:00.00${at}Z`, studentId: who.id }),
    );
    const said = (notes: typeof three) =>
      feedOf(noticed(notes, { students: [ana, ben, cy] }), asked())
        .days.flatMap(({ cards: some }) => some)
        .find(({ studentId }) => studentId === ana.id)?.others;
    expect(said(three)).toBe('with Ben Lee and ' + cy.name);
    expect(said([...three].reverse())).toBe(said(three));
  });

  it('lists up to three of them, then counts (F3)', () => {
    expect(othersWords(['A', 'B'])).toBe('with A and B');
    expect(othersWords(['A', 'B', 'C'])).toBe('with A, B and C');
    expect(othersWords(['A', 'B', 'C', 'D'])).toBe('with A, B and 2 others');
  });

  it('says what goes with the note (F2 F7)', () => {
    const map = [{ name: 'Science', lines: [{ id: toRowId('ask'), name: 'Questioning' }] }];
    const about = note({ context: 'discussion', work: 'Lab 1', mapLineId: toRowId('ask'), tags: [resilience] });
    const { days } = feedOf(noticed([about], { map }), asked());
    expect(days[0]?.cards[0]).toMatchObject({
      name: 'Ana Ruiz',
      time: '12:00 p.m.',
      context: 'Discussion',
      work: 'Lab 1',
      competency: 'Questioning',
      tags: [resilience],
    });
  });

  it('says which reports quote it (F8)', () => {
    expect(quotedWords(null, true)).toBe('');
    expect(quotedWords([1], true)).toBe('Quoted in Report 1');
    expect(quotedWords([1, 2], true)).toBe('Quoted in Reports 1 and 2');
    expect(quotedWords([1], false)).toBe('Quoted');
  });
});
