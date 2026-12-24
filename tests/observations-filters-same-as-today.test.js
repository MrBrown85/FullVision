/**
 * The new Observations page finds the notes today's does.
 *
 * Made-up classes go through today's page (teacher/page-observations.ts, driven by its own search box, Filter panel,
 * chips, Show and class list) and through the new page's rules (features/observations/model), one random choice after
 * another. After each choice the two must show the same notes in the same order under the same days, with the same
 * counts, chips, Open Concerns badge and "Showing the newest N of M".
 *
 * Two things are set so that the pages can be compared at all, and each has its own test below:
 *  - every private note's words are showing in the new page, because today's page hides none of them;
 *  - a note with no date of its own is written while the UTC day is the class's day, because today's page files such a
 *    note under the UTC day;
 *  - Shift is never held on a name while nobody is picked (see `chooseMore`);
 *  - today's page is given a search without the spaces at its ends, which the new page ignores and today's counts;
 *  - a day's count has a capital in the new page (docs/decisions/2026-12-23-finding-observations.md);
 *  - with nothing matching, only that each page says so is compared: the new page's words are its own.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { readClassObservations, readMayHaveOlder, readOlderComing, readToday } from '../data-api/classObservations.ts';
import { onChange } from '../data-api/changes.ts';
import { readClassState, readTerms } from '../data-api/classes.ts';
import { readMap } from '../data-api/observations.ts';
import { readStudents } from '../data-api/students.ts';
import { feedOf, STEP } from '../features/observations/model/feed.ts';
import {
  chips,
  cleared,
  hasFilters,
  NO_FILTERS,
  picked,
  toggled,
  withDate,
  withoutChip,
  withRange,
} from '../features/observations/model/filters.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CID = 'find-same';
/** Wednesday the 18th of November 2026, 10 in the morning where the class is. */
const NOW = new Date(2026, 10, 18, 10, 0, 0);

const STUDENTS = [
  ['ana', 'Ana', 'Ruiz'],
  ['ben', 'Ben', 'Okafor'],
  ['cy', 'Cy', 'Lindqvist'],
  ['dee', 'Dee', 'Marchetti'],
  ['eli', 'Eli', 'Tanaka'],
  ['fay', 'Fay', 'Dubé'],
  ['gus', 'Gus', 'Nakamura'],
].map(([id, firstName, lastName]) => ({ id, firstName, lastName }));
const TAGS = ['engagement', 'curiosity', 'resilience', 'respect', 'cc:COM', 'tag:Lab Safety'];
const TYPES = ['strength', 'growth', 'concern', 'note', null];
const CONTEXTS = ['whole-class', 'small-group', 'independent', 'presentation', 'discussion', null, 'reflection'];
const WORDS = ['Shared a plan', 'Asked about the lab', 'Helped Ana tidy up', 'Kept at it', 'Présenté en français', ''];
const SEARCHES = [
  '',
  'lab',
  'LAB',
  'lab ',
  'ruiz',
  'ana',
  'resil',
  'small group',
  'fran',
  'é',
  'density',
  'n lab',
  'zzz',
];
const DAYS = ['2026-09-08', '2026-10-01', '2026-11-13', '2026-11-16', '2026-11-18', ''];

/** The same numbers every run. */
function dice(seed) {
  let a = seed;
  return function (n) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

const two = n => String(n).padStart(2, '0');
const localDay = at => at.getFullYear() + '-' + two(at.getMonth() + 1) + '-' + two(at.getDate());

/** 260 notes from the 8th of September to this morning, a minute or more apart, no two alike in what they are. */
function madeNotes(roll) {
  const byStudent = {};
  const put = (sid, note) => (byStudent[sid] = byStudent[sid] || []).push(note);
  for (let i = 0; i < 260; i++) {
    // The last forty are this week's, so This Week, Today and Yesterday all have notes.
    const daysBack = i < 40 ? roll(3) : 3 + roll(69);
    const isUndated = roll(8) === 0;
    // An undated note before 3 pm: the UTC day is still the class's. A dated one may be as late as 10 at night.
    const hour = daysBack === 0 ? roll(10) : isUndated ? 8 + roll(7) : 8 + roll(15);
    const at = new Date(2026, 10, 18 - daysBack, hour, roll(60), i % 60, i);
    const type = TYPES[roll(TYPES.length)];
    const note = {
      id: 'n' + i,
      text: WORDS[roll(WORDS.length)] + (roll(5) ? '' : ' in titration'),
      dims: TAGS.filter(() => roll(4) === 0),
      sentiment: type,
      context: CONTEXTS[roll(CONTEXTS.length)],
      created: at.toISOString(),
    };
    // One dated note in eight was written up later: it is about a day up to twenty days before.
    const observed = roll(8) ? at : new Date(2026, 10, 18 - daysBack - 1 - roll(20), 12);
    if (!isUndated) note.date = localDay(observed);
    if (type === 'concern' && roll(2)) note.followUps = [{ id: 'fu', date: localDay(at), kind: 'resolved', text: '' }];
    if (type === 'concern' && roll(3) === 0)
      note.followUps = [{ id: 'fu', date: localDay(at), kind: 'called_home', text: '' }];
    if (roll(6) === 0) note.assignmentContext = roll(2) ? { assessmentTitle: 'Titration Lab' } : { assessmentId: 'a1' };
    // One note in ten is for two or three students: one id, one time, a copy each.
    const first = roll(STUDENTS.length);
    const many = roll(10) ? 1 : 2 + roll(2);
    for (let k = 0; k < many; k++) put(STUDENTS[(first + k) % STUDENTS.length].id, { ...note });
  }
  return byStudent;
}

const TERMS = {
  'a term that holds today': [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-11-13' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-16', ends_on: '2027-01-29' },
  ],
  'every term over': [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-08', ends_on: '2026-10-09' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-10-13', ends_on: '2026-11-06' },
  ],
  'no term started yet': [{ ordinal: 1, label: 'Term 1', starts_on: '2026-12-01', ends_on: '2027-01-29' }],
  'no terms': [],
};

let doc, saved;

function openTodaysPage(terms, notes) {
  localStorage.clear();
  saved = {
    document: globalThis.document,
    getComputedStyle: globalThis.getComputedStyle,
    CustomEvent: globalThis.CustomEvent,
    PageObservations: globalThis.PageObservations,
  };
  doc = parseHTML(
    '<!DOCTYPE html><html><body><div id="page-layout"><div id="page-toolbar-mount"></div><div id="sidebar-mount"></div><main id="main"></main></div></body></html>',
  ).document;
  globalThis.document = doc;
  globalThis.CustomEvent = doc.defaultView.CustomEvent;
  globalThis.getComputedStyle = () => ({ paddingLeft: '0', paddingRight: '0' });
  COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency', timezone: 'America/Vancouver' };
  _cache.courseConfigs[CID] = { reportingTerms: terms };
  _cache.customTags[CID] = ['Lab Safety'];
  saveStudents(CID, STUDENTS);
  saveAssessments(CID, [{ id: 'a1', title: 'Density Lab', date: '2026-10-01', type: 'summative', tagIds: [] }]);
  saveQuickObs(CID, notes);
  setActiveCourse(CID);
  runInThisContext('{' + appSource(resolve(root, 'teacher/page-observations.ts')) + '\n}', {
    filename: 'teacher/page-observations.ts',
  });
  PageObservations.init({ course: CID });
}

function closeTodaysPage() {
  PageObservations.destroy();
  Object.assign(globalThis, saved);
  delete COURSES[CID];
  delete _cache.courseConfigs[CID];
  delete _cache.observations[CID];
  delete _cache.customTags[CID];
}

/* ── Today's page, by its own controls ─────────────────────────────────────── */
const all = selector => [...doc.querySelectorAll(selector)];
const words = selector => all(selector).map(el => el.textContent);
function press(el, more) {
  const event = new doc.defaultView.Event('click', { bubbles: true, cancelable: true });
  Object.assign(event, more);
  el.dispatchEvent(event);
}
/** A row of the Filter panel, which is opened first if it is shut. */
function row(group, value) {
  if (!doc.querySelector('.obp-panel')) press(doc.querySelector('.obs-toolbar .atb-filter-btn'));
  const found = all('.obp-panel [data-action="obsRow"]').find(
    el => el.dataset.grp === group && el.dataset.value === value,
  );
  expect(found, 'the panel has a row for ' + group + ' ' + value).toBeTruthy();
  return found;
}
const todays = {
  search(text) {
    const box = doc.getElementById('obs-search-input');
    box.value = text.trim();
    box.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
    vi.advanceTimersByTime(200);
  },
  concerns: isOn =>
    press(doc.querySelector('[data-action="obsShow"][data-show="' + (isOn ? 'concerns' : 'all') + '"]')),
  tag: id => press(row('t', id)),
  type: id => press(row('y', id)),
  context: id => press(row('c', id)),
  date: id => press(row('d', id)),
  range(side, day) {
    row('d', 'custom'); // opens the panel
    const box = doc.getElementById('filter-date-' + side);
    box.value = day;
    box.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
  },
  student: (id, isAdding) =>
    press(
      all('#gb-roster-list .student-row').find(el => el.outerHTML.includes('"' + id + '"')),
      { shiftKey: isAdding },
    ),
  chipOff: kind => press(doc.querySelector('[data-action="obsChipOff"][data-kind="' + kind + '"]')),
  clear() {
    row('d', 'week');
    press(doc.querySelector('.obp-panel [data-action="obsClear"]'));
  },
  showMore: () => press(doc.querySelector('#obs-feed [data-action="obsShowMore"]')),
};

/** What today's page shows. */
function todaysShows() {
  return {
    days: all('#obs-feed .obs-feed-date-group').map(group => ({
      name: group.querySelector('.obs-feed-date-label span').textContent,
      count: group.querySelector('.obs-feed-date-count').textContent.replace('observation', 'Observation'),
      notes: [...group.querySelectorAll('.obs-card')].map(card => card.dataset.sid + '|' + card.dataset.obid),
    })),
    more: words('.obs-feed-more span')[0] ?? '',
    isEmpty: !!doc.querySelector('.obs-empty-title'),
    chips: words('#obs-chips .atb-chip-label'),
    concerns: Number(doc.querySelector('[data-show="concerns"] [data-n]').textContent),
    isFilterBlue: doc.querySelector('.atb-filter-btn').classList.contains('has-filters'),
  };
}

/* ── The new page's rules ──────────────────────────────────────────────────── */
function noticed(classId = CID) {
  return {
    state: readClassState(classId),
    mayHaveOlder: readMayHaveOlder(classId),
    isOlderComing: readOlderComing(classId),
    notes: readClassObservations(classId),
    students: readStudents(classId, 'lastName'),
    terms: readTerms(classId),
    map: readMap(classId),
    today: readToday(classId),
  };
}
/** Every private note with Show pressed, as today's page has them. */
const everyKey = () => readClassObservations(CID).map(note => note.studentId + '|' + note.id);

/** What the new page shows. */
function newShows(filters, limit, uncovered = everyKey()) {
  const class_ = noticed();
  const feed = feedOf(class_, { limit, uncovered, filters });
  return {
    days: feed.days.map(day => ({ name: day.name, count: day.count, notes: day.cards.map(card => card.key) })),
    more: feed.more,
    isEmpty: !!feed.empty,
    chips: chips(filters, class_.students).map(chip => chip.text),
    concerns: feed.concerns,
    isFilterBlue: hasFilters(filters),
  };
}

/** One random choice, made on both pages. Gives the new page's filters and how many it shows. */
function choose(roll, { filters, limit }) {
  const from = items => items[roll(items.length)];
  const next = to => ({ filters: to, limit: STEP });
  const kind = roll(13);
  if (kind === 0 && doc.querySelector('[data-action="obsShowMore"]')) {
    todays.showMore();
    return { filters, limit: limit + STEP };
  }
  if (kind <= 2) {
    const search = from(SEARCHES);
    todays.search(search);
    return next({ ...filters, search });
  }
  if (kind === 3) {
    todays.concerns(!filters.openConcerns);
    return next({ ...filters, openConcerns: !filters.openConcerns });
  }
  if (kind === 4 || kind === 5) {
    const tag = from(TAGS);
    todays.tag(tag);
    return next({ ...filters, tags: toggled(filters.tags, tag) });
  }
  if (kind === 6) {
    const type = from(TYPES.slice(0, 4));
    todays.type(type);
    return next({ ...filters, types: toggled(filters.types, type) });
  }
  if (kind === 7) {
    const context = from(CONTEXTS.slice(0, 5));
    todays.context(context);
    return next({ ...filters, contexts: toggled(filters.contexts, context) });
  }
  return chooseMore(roll, kind, filters, next);
}

function chooseMore(roll, kind, filters, next) {
  const from = items => items[roll(items.length)];
  if (kind === 8) {
    // This Term is in the panel only where the class has terms.
    const date = from(readTerms(CID).length ? ['week', 'term', 'custom'] : ['week', 'custom']);
    todays.date(date);
    return next(withDate(filters, date));
  }
  if (kind === 9 && filters.date === 'custom') {
    const [side, day] = [from(['from', 'to']), from(DAYS)];
    todays.range(side, day);
    return next(withRange(filters, side, day));
  }
  if (kind === 10) {
    // Never Shift with nobody picked. Today's page then brings back the students its student chip's × or Clear Filters
    // took off, because the note box still holds them (teacher/page-observations.ts, dropFilter): a fault, not copied.
    const [student, isAdding] = [from(STUDENTS).id, roll(2) === 0 && filters.students.length > 0];
    todays.student(student, isAdding);
    return next({ ...filters, students: picked(filters.students, student, isAdding) });
  }
  const shown = chips(filters, readStudents(CID, 'lastName'));
  if (kind === 11 && shown.length) {
    const chip = from(shown);
    todays.chipOff(chip.key);
    return next(withoutChip(filters, chip.key));
  }
  if (kind === 12 && roll(3) === 0) {
    todays.clear();
    return next(cleared(filters));
  }
  return next(filters);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  closeTodaysPage();
  vi.useRealTimers();
});

describe.each(Object.keys(TERMS))('a class with %s', termsName => {
  it.each([7, 23, 37])(
    'shows the notes today’s page shows, in its order, under its days, after 120 random choices from seed %i ' +
      '(B9 B10 D2 D5 D6 D8 D10 D16 D17 D18 D19 D20 D22 D23 D24 D26 E3 E5 E7)',
    seed => {
      const roll = dice(seed);
      openTodaysPage(TERMS[termsName], madeNotes(roll));
      let mine = { filters: NO_FILTERS, limit: STEP };
      expect(newShows(mine.filters, mine.limit)).toEqual(todaysShows());
      const seen = { empty: 0, more: 0, some: 0 };
      for (let step = 0; step < 120; step++) {
        mine = choose(roll, mine);
        const shows = newShows(mine.filters, mine.limit);
        expect(shows, 'after choice ' + step + ': ' + JSON.stringify(mine.filters)).toEqual(todaysShows());
        seen.empty += shows.isEmpty ? 1 : 0;
        seen.more += shows.more ? 1 : 0;
        seen.some += shows.days.length && hasFilters(mine.filters) ? 1 : 0;
      }
      // The made-up class did meet each case: nothing matching, more than a page, and some under a filter.
      expect(seen.empty).toBeGreaterThan(3);
      expect(seen.more).toBeGreaterThan(3);
      expect(seen.some).toBeGreaterThan(20);
    },
  );
});

/* ── Where the two differ, each on purpose ─────────────────────────────────── */
const note = (id, more) => ({
  id,
  text: 'Shared a plan',
  dims: [],
  sentiment: 'strength',
  context: null,
  created: new Date(2026, 10, 17, 9, 0, 0).toISOString(),
  date: '2026-11-17',
  ...more,
});
const NOBODY_SHOWN = [];
const keysOf = shows => shows.days.flatMap(day => day.notes);

describe('unlike today’s page', () => {
  it('finds a private note by its words only once Show has revealed them, and says no more than for a word nobody wrote (D2 F5 F6)', () => {
    openTodaysPage([], {
      ana: [note('private', { sentiment: 'note', text: 'Home visit planned', dims: ['respect'] })],
      ben: [note('open', { text: 'Shared a plan' })],
    });
    // Today's page hides no words, so it finds them.
    todays.search('home visit');
    expect(keysOf(todaysShows())).toEqual(['ana|private']);

    const search = { ...NO_FILTERS, search: 'home visit' };
    const hidden = newShows(search, STEP, NOBODY_SHOWN);
    expect(hidden).toEqual(newShows({ ...NO_FILTERS, search: 'zzz' }, STEP, NOBODY_SHOWN));
    expect(hidden.isEmpty).toBe(true);
    expect(keysOf(newShows(search, STEP, ['ana|private']))).toEqual(['ana|private']);
    // What the covered card itself shows can be searched: the name and the tag.
    for (const shown of ['ruiz', 'respect'])
      expect(keysOf(newShows({ ...NO_FILTERS, search: shown }, STEP, NOBODY_SHOWN))).toEqual(['ana|private']);
  });

  it('takes no notice of a space at either end of a search, and has its own words for nothing matching (D2 E7)', () => {
    openTodaysPage([], { ana: [note('lab', { text: 'Tidied the lab' })] });
    doc.getElementById('obs-search-input').value = 'lab ';
    doc.getElementById('obs-search-input').dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
    vi.advanceTimersByTime(200);
    expect(keysOf(todaysShows())).toEqual([]); // today's counts the space
    expect(words('.obs-empty-title, .obs-empty-sub')).toEqual([
      'No matching observations',
      'Try adjusting your filters',
    ]);
    expect(keysOf(newShows({ ...NO_FILTERS, search: 'lab ' }, STEP))).toEqual(['ana|lab']);
    const none = feedOf(noticed(), { limit: STEP, uncovered: NOBODY_SHOWN, filters: { ...NO_FILTERS, search: 'zzz' } });
    expect(none.empty).toMatchObject({
      title: 'No Matching Observations',
      hint: 'Try adjusting your search or filters.',
    });
  });

  it('files a note with no date of its own under the class’s day, and filters it by that day; today’s uses the UTC day (D17 D19 E4)', () => {
    // 9 at night on Tuesday the 17th where the class is; already the 18th by UTC.
    const lateTuesday = note('late', { created: new Date(2026, 10, 17, 21, 0, 0).toISOString(), date: undefined });
    openTodaysPage([], { ana: [lateTuesday] });
    expect(todaysShows().days.map(day => day.name)).toEqual(['Today']); // the fault
    expect(newShows(NO_FILTERS, STEP).days.map(day => day.name)).toEqual(['Yesterday']);

    const tuesdayOnly = { ...NO_FILTERS, date: 'custom', from: '2026-11-17', to: '2026-11-17' };
    expect(keysOf(newShows(tuesdayOnly, STEP))).toEqual(['ana|late']);
    expect(keysOf(newShows({ ...tuesdayOnly, from: '2026-11-18', to: '2026-11-18' }, STEP))).toEqual([]);
    todays.date('custom');
    todays.range('from', '2026-11-17');
    todays.range('to', '2026-11-17');
    expect(keysOf(todaysShows())).toEqual([]); // the same fault
  });
});

/* ── Notes still on their way ──────────────────────────────────────────────── */
/** The server's older notes for a class, held back until `send` is called. */
function olderOnTheirWay(classId, rows) {
  let send;
  const kept = window.v2.getObservations;
  window.v2.getObservations = () =>
    new Promise(done => {
      send = () => done({ data: { observations: rows, has_more: false }, error: null });
    });
  _loadOlderObservations(classId, 500);
  const landed = _olderObservationsLoading[classId];
  return async () => {
    send();
    await landed;
    window.v2.getObservations = kept;
  };
}
const serverRow = (id, studentId, body) => ({
  id,
  body,
  sentiment: 'strength',
  created_at: '2026-09-10T17:00:00Z',
  enrollment_ids: [studentId],
});

describe('with older notes still on their way', () => {
  it('says "of at least" until they are in, then draws again with them, under a filter too (A10)', async () => {
    const newest = {};
    for (let i = 0; i < 60; i++) (newest[i % 2 ? 'ana' : 'ben'] ??= []).push(note('new' + i));
    openTodaysPage([], newest);
    const land = olderOnTheirWay(CID, [serverRow('old1', 'ana', 'Shared an older plan')]);
    const onlyAna = { ...NO_FILTERS, students: ['ana'], search: 'plan' };
    expect(newShows(NO_FILTERS, STEP).more).toBe('Showing the newest 50 of at least 60.');
    expect(newShows(onlyAna, 10).more).toBe('Showing the newest 10 of at least 30.');

    let draws = 0;
    const stop = onChange(() => draws++);
    await land();
    stop();
    expect(draws).toBeGreaterThan(0);
    expect(newShows(NO_FILTERS, STEP).more).toBe('Showing the newest 50 of 61.');
    expect(newShows(onlyAna, 10).more).toBe('Showing the newest 10 of 31.');
    expect(keysOf(newShows(onlyAna, 100)).at(-1)).toBe('ana|old1');
  });

  it('never shows one class’s notes in another, when the class changes while the first one’s older notes are in flight (A9)', async () => {
    const OTHER = 'find-other';
    openTodaysPage([], { ana: [note('a1'), note('a2')] });
    COURSES[OTHER] = { id: OTHER, name: 'Math 8', gradingSystem: 'proficiency', timezone: 'America/Vancouver' };
    // The same student ids in both classes, the hardest case to keep apart.
    saveStudents(OTHER, STUDENTS);
    saveQuickObs(OTHER, { ana: [note('b1', { text: 'Explained her proof' })] });
    const land = olderOnTheirWay(CID, [serverRow('a-old', 'ana', 'An older note of the first class')]);

    setActiveCourse(OTHER);
    const others = () => feedOf(noticed(OTHER), { limit: STEP, uncovered: NOBODY_SHOWN, filters: NO_FILTERS });
    const keys = feed => feed.days.flatMap(day => day.cards.map(card => card.key));
    expect(keys(others())).toEqual(['ana|b1']);
    expect(readMayHaveOlder(OTHER)).toBe(false);
    await land();
    expect(keys(others())).toEqual(['ana|b1']);
    expect(others().concerns).toBe(0);
    // And the first class has its own, older one included.
    expect(readClassObservations(CID).map(({ id }) => id)).toEqual(['a1', 'a2', 'a-old']);
    setActiveCourse(CID);
    delete COURSES[OTHER];
    delete _cache.observations[OTHER];
  });
});
