// Finding notes on the Observations page. Each test names the lines of observations-bulletins-parity.md (git tag
// before-lean) it
// proves.
import { describe, expect, it } from 'vitest';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import type { Term } from '../../../data-api/classes.ts';
import { toObservationId } from '../../../data-api/ids.ts';
import { feedOf, STEP } from '../model/feed.ts';
import type { NoteFilters } from '../model/filters.ts';
import {
  chips,
  cleared,
  contextTicked,
  dateRange,
  hasFilters,
  NO_FILTERS,
  picked,
  tagTicked,
  titled,
  toggled,
  typeTicked,
  withDate,
  withoutChip,
  withRange,
} from '../model/filters.ts';
import { ana, ben, collaboration, cy, madeNote, resilience, respect } from './made.ts';

const TERMS: readonly Term[] = [
  { number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-11-13' },
  { number: 2, name: 'Term 2', starts: '2026-11-16', ends: '2027-02-26' },
];
const TODAY = '2026-10-16'; // a Friday

const feed = (
  notes: readonly ClassObservation[],
  filters: Partial<NoteFilters>,
  more: { readonly limit?: number; readonly uncovered?: readonly string[]; readonly today?: string } = {},
) =>
  feedOf(
    {
      state: 'here',
      mayHaveOlder: false,
      isOlderComing: false,
      notes,
      students: [ana, ben],
      terms: TERMS,
      map: [],
      today: more.today ?? TODAY,
    },
    {
      limit: more.limit ?? STEP,
      uncovered: more.uncovered ?? [],
      staying: [],
      filters: { ...NO_FILTERS, ...filters },
    },
  );
/** The words of the notes left, in order. A hidden one reads ''. */
const found = (...given: Parameters<typeof feed>) =>
  feed(...given).days.flatMap(day => day.cards.map(({ text }) => text));

describe('search', () => {
  const notes = [
    madeNote({ text: 'Shared a Plan for the lab' }),
    madeNote({ text: 'By name', studentId: ben.id }),
    madeNote({ text: 'By tag', tags: [resilience] }),
    madeNote({ text: 'By context', context: 'small-group' }),
    madeNote({ text: 'By work', work: 'Cell Structure Quiz' }),
  ];

  it.each([
    ['plan FOR', ['Shared a Plan for the lab']],
    ['ben l', ['By name']],
    ['RESIL', ['By tag']],
    ['small group', ['By context']],
    ['structure q', ['By work']],
    ['by ', ['By name', 'By tag', 'By context', 'By work']],
    ['nothing like this', []],
  ])('“%s” looks in the note, the name, the tags, the context and the linked work (D2)', (search, left) => {
    expect(found(notes, { search })).toEqual(left);
  });

  it('never matches across two of them (D2)', () => {
    expect(found([madeNote({ text: 'Ends in an', tags: [resilience] })], { search: 'an ana' })).toEqual([]);
  });

  it('takes no notice of a space at either end, and keeps the ones between words (D2)', () => {
    expect(found(notes, { search: ' lab ' })).toEqual(found(notes, { search: 'lab' }));
    expect(found(notes, { search: '   ' })).toEqual(found(notes, {}));
    expect(found([madeNote({ text: 'In a small group' })], { search: 'small  group' })).toEqual([]);
  });

  it('never finds a private note by its hidden words, and does once they show (D2 F5 F6)', () => {
    const concern = madeNote({ type: 'concern', text: 'Upset about home' });
    const reflection = madeNote({ type: 'strength', isFromReflection: true, text: 'Upset about a mark' });
    const open = madeNote({ type: 'strength', text: 'Upset the beaker' });
    const all = [concern, reflection, open];
    expect(found(all, { search: 'upset' })).toEqual(['Upset the beaker']);
    expect(feed(all, { search: 'upset' }).more).toBe('');
    expect(feed(all, { search: 'upset' }).days[0]?.count).toBe('1 Observation');
    // Still found by what is not hidden: its student, and nothing says which words it holds.
    expect(found(all, { search: 'ana' })).toEqual(['', '', 'Upset the beaker']);
    const shown = [`${concern.studentId}|${concern.id}`];
    expect(found(all, { search: 'upset' }, { uncovered: shown })).toEqual(['Upset about home', 'Upset the beaker']);
  });
});

describe('the filters', () => {
  const notes = [
    madeNote({ text: 'a', type: 'strength', context: 'discussion', tags: [resilience, respect] }),
    madeNote({ text: 'b', type: 'concern', context: 'discussion', tags: [respect], studentId: ben.id }),
    madeNote({ text: 'c', type: 'note', context: 'independent', tags: [collaboration] }),
    madeNote({ text: 'd' }),
  ];
  // Private words would read '': tell them apart by their student and type.
  const left = (filters: Partial<NoteFilters>) =>
    feed(notes, filters, { uncovered: notes.map(({ id, studentId }) => `${studentId}|${id}`) })
      .days.flatMap(day => day.cards.map(({ text }) => text))
      .join('');

  it('lets a note through for any one choice of a kind, and only if it passes every kind (D20)', () => {
    expect(left({ types: ['strength', 'note'] })).toBe('ac');
    expect(left({ tags: [resilience.id, collaboration.id] })).toBe('ac');
    expect(left({ contexts: ['discussion'] })).toBe('ab');
    expect(left({ types: ['strength', 'concern'], contexts: ['discussion'], tags: [respect.id] })).toBe('ab');
    expect(left({ types: ['strength'], contexts: ['independent'] })).toBe('');
    expect(left({})).toBe('abcd');
  });

  it('shows the notes about any of the students picked (B9 B10)', () => {
    expect(left({ students: [ben.id] })).toBe('b');
    expect(left({ students: [ben.id, ana.id] })).toBe('abcd');
    expect(left({ students: [cy.id] })).toBe('');
  });
});

describe('what is left', () => {
  const notes = [madeNote({ type: 'strength' }), madeNote({ type: 'concern', studentId: ben.id })];

  it('picks one student with a click, and adds or takes one off with Shift (B9 B10)', () => {
    expect(picked([ana.id, ben.id], cy.id, false)).toEqual([cy.id]);
    expect(picked([ana.id], ana.id, false)).toEqual([ana.id]);
    expect(picked([ana.id], ben.id, true)).toEqual([ana.id, ben.id]);
    expect(picked([ana.id, ben.id], ana.id, true)).toEqual([ben.id]);
  });

  it('says there are none that match, not none at all (E7)', () => {
    expect(feed(notes, { types: ['growth'] }).empty).toEqual({
      title: 'No Matching Observations',
      hint: 'Try adjusting your search or filters.',
      canTryAgain: false,
    });
    expect(feed([], { types: ['growth'] }).empty?.title).toBe('No Observations Yet');
    expect(feed(notes, {}).empty).toBeNull();
  });

  it('counts a day, and “Showing the newest”, by the notes that pass (E1 E3 E5)', () => {
    const many = Array.from({ length: 60 }, (_, i) => madeNote({ type: i % 2 ? 'strength' : 'growth' }));
    const { days, more } = feed(many, { types: ['growth'] }, { limit: 20 });
    expect(days.map(({ count, cards }) => [count, cards.length])).toEqual([['30 Observations', 20]]);
    expect(more).toBe('Showing the newest 20 of 30.');
    expect(feed(many, {}, { limit: 20 }).more).toBe('Showing the newest 20 of 60.');
  });
});

describe('Open Concerns', () => {
  const both = { id: toObservationId('for-two'), type: 'concern', isOpenConcern: true } as const;
  const notes = [
    madeNote(both),
    madeNote({ ...both, studentId: ben.id }),
    madeNote({ type: 'concern', isOpenConcern: true }),
    madeNote({ type: 'concern' }), // resolved
    madeNote({ type: 'strength' }),
    madeNote({ type: 'concern', isOpenConcern: true, studentId: cy.id }), // withdrawn
  ];

  it('shows only the concerns with no Resolved follow-up (D5 D6)', () => {
    const cards = feed(notes, { openConcerns: true }).days.flatMap(day => day.cards);
    expect(cards.map(({ type }) => type)).toEqual(['concern', 'concern', 'concern']);
    expect(feed(notes, {}).days.flatMap(day => day.cards)).toHaveLength(5);
  });

  it('counts those in the whole class, whatever the filters, one written for two students once (D8)', () => {
    expect(feed(notes, {}).concerns).toBe(2);
    expect(feed(notes, { types: ['strength'], search: 'nobody', students: [ben.id] }).concerns).toBe(2);
    expect(feed(notes.slice(3), {}).concerns).toBe(0);
  });
});

describe('dates', () => {
  const on = (day: string) => madeNote({ day, text: day.slice(5) });
  const notes = ['2026-10-17', '2026-10-16', '2026-10-12', '2026-10-11', '2026-09-08', '2026-09-07'].map(on);

  it('This Week is Monday to today (D17)', () => {
    expect(found(notes, { date: 'week' })).toEqual(['10-16', '10-12']);
    expect(dateRange({ ...NO_FILTERS, date: 'week' }, [], '2026-10-12')).toEqual({
      from: '2026-10-12',
      to: '2026-10-12',
    });
    // A Sunday ends its week, and a week can start in the month, or the year, before.
    expect(dateRange({ ...NO_FILTERS, date: 'week' }, [], '2026-10-18')?.from).toBe('2026-10-12');
    expect(dateRange({ ...NO_FILTERS, date: 'week' }, [], '2027-01-01')?.from).toBe('2026-12-28');
  });

  it('follows today: the same choice a week on lets through that week (D17)', () => {
    expect(found(notes, { date: 'week' }, { today: '2026-10-11' })).toEqual(['10-11']);
  });

  it('This Term is the term today falls in, or the latest one that has started (D18)', () => {
    const term = (today: string, terms = TERMS) => dateRange({ ...NO_FILTERS, date: 'term' }, terms, today);
    expect(found(notes, { date: 'term' })).toEqual(['10-17', '10-16', '10-12', '10-11', '09-08']);
    expect(term('2026-11-16')).toEqual({ from: '2026-11-16', to: '2027-02-26' });
    expect(term('2026-11-14')).toEqual({ from: '2026-09-08', to: '2026-11-13' }); // between two
    expect(term('2027-03-01')).toEqual({ from: '2026-11-16', to: '2027-02-26' }); // after the last
    expect(term('2026-09-10', [{ number: 1, name: '', starts: '2026-09-08', ends: '' }])).toEqual({
      from: '2026-09-08',
      to: '2026-09-10',
    });
    // Before the first has started, every note shows.
    expect(term('2026-09-01')).toBeNull();
    expect(found(notes, { date: 'term' }, { today: '2026-09-01' })).toHaveLength(6);
  });

  it('Custom Dates takes a day on either side, on both, or on neither (D19 D23)', () => {
    const custom = (from: string, to: string) => found(notes, { date: 'custom', from, to });
    expect(custom('2026-10-12', '2026-10-16')).toEqual(['10-16', '10-12']);
    expect(custom('2026-10-16', '')).toEqual(['10-17', '10-16']);
    expect(custom('', '2026-09-08')).toEqual(['09-08', '09-07']);
    expect(custom('', '')).toHaveLength(6);
  });
});

describe('choosing a date', () => {
  it('keeps one choice at a time, lets go of the one chosen again, and clears the range with it (D16 D19)', () => {
    const week = withDate(NO_FILTERS, 'week');
    expect(week.date).toBe('week');
    expect(withDate(week, 'week').date).toBeNull();
    expect(withDate(week, 'custom')).toMatchObject({ date: 'custom', from: '', to: '' });
    const ranged = withRange(withRange(withDate(week, 'custom'), 'from', '2026-11-02'), 'to', '2026-11-09');
    expect(ranged).toMatchObject({ date: 'custom', from: '2026-11-02', to: '2026-11-09' });
    expect(withRange(ranged, 'from', '')).toMatchObject({ date: 'custom', from: '', to: '2026-11-09' });
    expect(withDate(ranged, 'term')).toMatchObject({ date: 'term', from: '', to: '' });
    expect(withDate(ranged, 'custom')).toMatchObject({ date: null, from: '', to: '' });
  });
});

const ALL: NoteFilters = {
  search: 'kit',
  openConcerns: true,
  students: [ben.id],
  tags: [resilience.id],
  types: ['concern'],
  contexts: ['whole-class'],
  date: 'week',
  from: '',
  to: '',
};

describe('the chips', () => {
  const words = (filters: Partial<NoteFilters>) =>
    chips({ ...NO_FILTERS, ...filters }, [ana, ben]).map(({ text }) => text);

  it('has one for each kind that is on: its one choice by name, or how many (D22)', () => {
    expect(chips(ALL, [ana, ben]).map(({ key, text }) => [key, text])).toEqual([
      ['students', 'Ben Lee'],
      ['tags', 'Resilience'],
      ['types', 'Concern'],
      ['contexts', 'Whole Class'],
      ['date', 'This Week'],
    ]);
    expect(
      words({
        students: [ana.id, ben.id, cy.id],
        tags: [resilience.id, respect.id],
        types: ['concern', 'note'],
        contexts: ['discussion', 'independent'],
        date: 'term',
      }),
    ).toEqual(['3 students', '2 tags', '2 types', '2 contexts', 'This Term']);
    expect(words({ students: [cy.id] })).toEqual(['1 student']);
    expect(words({ search: 'kit', openConcerns: true })).toEqual([]);
  });

  it('reads a custom range by the days it has (D23)', () => {
    const range = (from: string, to: string) => words({ date: 'custom', from, to });
    expect(range('2026-11-02', '2026-11-09')).toEqual(['Nov 2 – Nov 9']);
    expect(range('2026-11-02', '')).toEqual(['From Nov 2']);
    expect(range('', '2026-11-09')).toEqual(['Until Nov 9']);
    expect(range('', '')).toEqual(['Custom Dates']);
  });

  it('a chip’s × takes off that kind alone, the range with the date (D24)', () => {
    const ranged: NoteFilters = { ...ALL, date: 'custom', from: '2026-11-02' };
    for (const { key } of chips(ranged, [ana, ben])) {
      const gone = key === 'date' ? { date: null, from: '' } : { [key]: [] };
      expect(withoutChip(ranged, key)).toEqual({ ...ranged, ...gone });
    }
    expect(chips(withoutChip(withoutChip(ranged, 'tags'), 'types'), [ana, ben]).map(({ key }) => key)).toEqual([
      'students',
      'contexts',
      'date',
    ]);
  });
});

describe('the bar', () => {
  it('Clear Filters takes them all off, and keeps the search and Open Concerns (D26)', () => {
    expect(cleared({ ...ALL, from: '2026-11-02' })).toEqual({ ...NO_FILTERS, search: 'kit', openConcerns: true });
  });

  it('Filter is on for a filter or a student, not for a search or Open Concerns (D10)', () => {
    expect(hasFilters({ ...NO_FILTERS, search: 'kit', openConcerns: true })).toBe(false);
    for (const one of [{ students: [ana.id] }, { tags: [respect.id] }, { date: 'custom' }] as const)
      expect(hasFilters({ ...NO_FILTERS, ...one })).toBe(true);
    expect(hasFilters({ ...NO_FILTERS, types: ['note'] })).toBe(true);
    expect(hasFilters({ ...NO_FILTERS, contexts: ['discussion'] })).toBe(true);
  });

  it('writes the panel’s labels with a capital on each word but “and” (D13 D15)', () => {
    expect(['Relational and identity', 'Whole class', 'Custom tags'].map(titled)).toEqual([
      'Relational and Identity',
      'Whole Class',
      'Custom Tags',
    ]);
    expect(toggled(toggled(['a'], 'b'), 'a')).toEqual(['b']);
  });

  it('puts a choice on or takes it off, and leaves the rest as they are (D20 F9 F10)', () => {
    const some = { ...NO_FILTERS, search: 'kit', tags: [respect.id] };
    expect(tagTicked(some, resilience.id)).toEqual({ ...some, tags: [respect.id, resilience.id] });
    expect(tagTicked(some, respect.id)).toEqual({ ...some, tags: [] });
    expect(typeTicked(some, 'concern')).toEqual({ ...some, types: ['concern'] });
    expect(contextTicked(contextTicked(some, 'discussion'), 'discussion')).toEqual(some);
  });
});
