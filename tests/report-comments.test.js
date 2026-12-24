/**
 * What the door says of a class's saved comments (data-api/reportComments.ts) beside the words themselves, which
 * reporting-read-same-as-today.test.js holds to today's page: that one which didn't load is not called unwritten, and
 * which report and which classes the new Write Comments is for.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onChange } from '../data-api/changes.ts';
import { openClassId } from '../data-api/open.ts';
import {
  keepLastStudent,
  readComments,
  readHasCourses,
  readLastStudent,
  readReportShown,
  showReport,
} from '../data-api/reportComments.ts';
import { readClassState, readTermShown } from '../data-api/classes.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { _classUnavailable } from '../shared/class-state.ts';

const cid = 'commented';
const other = 'commented-too';
const before = { _useSupabase, __FV_CLASS_BUNDLE: window.__FV_CLASS_BUNDLE };

const setOnline = online => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  vi.spyOn(v2Queue, 'stats').mockReturnValue({ queued: 0, online });
};

beforeEach(() => {
  setOnline(true);
  vi.useFakeTimers();
  localStorage.clear();
  setActiveCourse(cid);
  for (const id of [cid, other]) {
    COURSES[id] = { id, name: 'Commented', timezone: 'America/Vancouver' };
    saveStudents(id, [
      { id: 'ana', firstName: 'Ana', lastName: 'Ruiz' },
      { id: 'ben', firstName: 'Ben', lastName: 'Singh' },
    ]);
    saveTermRatings(id, { ana: { 'term-1': { narrative: `Ana in ${id}.` } } });
  }
});
afterEach(async () => {
  Object.assign(window, before);
  vi.restoreAllMocks();
  setOnline(true);
  _pageLocks.switching = 0;
  ClassCopies.remove('students', cid);
  showReport(cid, null);
  for (const id of [cid, other]) {
    delete _loadError[id];
    delete _classFresh[id];
    delete _refreshState[id];
    delete _classLoads[id];
    delete _classUnavailable[id];
    delete COURSES[id];
  }
  await vi.runOnlyPendingTimersAsync();
  vi.useRealTimers();
});

const textsIn = (classId, report) => readComments(classId, report).map(({ text }) => text);

const NOT_KNOWN = { isWritten: null, text: null, isApproved: null, approvedOn: '', earlier: null };
const NONE = { isWritten: false, text: '', isApproved: false, approvedOn: '', earlier: [] };
/** Ana's in report 1 is on this device. Nothing else is, and `rest` is what may be said of that. */
function expectRest(rest) {
  expect(readComments(cid, 1)[0]).toMatchObject({ isWritten: true, text: `Ana in ${cid}.`, isApproved: false });
  expect(readComments(cid, 1)[1]).toMatchObject(rest);
  expect(readComments(cid, 2)[1]).toMatchObject(rest);
}

/** The server holds this class, and has not yet said whether this device's copy of it is current. */
function unanswered() {
  window._useSupabase = true;
  window.__FV_CLASS_BUNDLE = true;
  _classLoads[cid] = true;
  _classFresh[cid] = false;
}

/** Each of the class's states (data-api/classes.ts), and what may be said of a comment that isn't on this device. */
const STATES = {
  here: [() => {}, NONE],
  offline: [
    () => {
      unanswered();
      ClassCopies.set('students', cid, '[]');
      setOnline(false);
    },
    NONE,
  ],
  coming: [() => setPageLock('switching', true), NOT_KNOWN],
  unchecked: [
    () => {
      unanswered();
      _refreshState[cid] = { running: new Promise(() => {}) };
    },
    NOT_KNOWN,
  ],
  failed: [() => (_loadError[cid] = { at: 0, message: 'no answer' }), NOT_KNOWN],
};
it.each(Object.keys(STATES))('in a class that is %s, says there is no comment only when that is known', state => {
  const [become, rest] = STATES[state];
  expectRest(NONE);
  become();
  expect(readClassState(cid)).toBe(state);
  expectRest(rest);
});

it('keeps each class’s comments and each report’s apart', () => {
  expect(textsIn(other, 1)[0]).toBe(`Ana in ${other}.`);
  expect(textsIn(cid, 1)[0]).toBe(`Ana in ${cid}.`);
  expect(textsIn(cid, 2)[0]).toBe('');
  expect(readComments(cid, 2)[0].earlier).toEqual([{ report: 1, text: `Ana in ${cid}.`, isApproved: false }]);
});

it('stays on the report picked in that class alone, tells every screen, and leaves the grades’ term as it is (B5)', async () => {
  const terms = [
    { ordinal: 1, label: 'Fall', starts_on: '2020-09-08', ends_on: '2020-11-27' },
    { ordinal: 2, label: 'Winter', starts_on: '2020-11-28', ends_on: '2021-02-26' },
    { ordinal: 3, label: 'Spring', starts_on: '2099-03-01', ends_on: '2099-06-24' },
  ];
  for (const id of [cid, other]) _cache.courseConfigs[id] = { reportingTerms: terms };
  // Between two terms, the last to have started.
  expect(readReportShown(cid)).toBe(2);
  let told = 0;
  const stop = onChange(() => told++);
  showReport(cid, 1);
  await Promise.resolve();
  stop();
  expect(told).toBe(1);
  expect([readReportShown(cid), readReportShown(other)]).toEqual([1, 2]);
  expect(readTermShown(cid)).toBe(readTermShown(other));

  saveCourseConfig(cid, { reportingTerms: terms.slice(1) }); // report 1 is taken out of the class
  expect(readReportShown(cid)).toBe(2);
  showReport(cid, 3);
  expect(readReportShown(cid)).toBe(3);
  showReport(cid, null);
  expect(readReportShown(cid)).toBe(2);
});

it('says which classes are two or more courses', () => {
  const taught = count => {
    saveLearningMap(cid, {
      subjects: Array.from({ length: count }, (_, i) => ({ id: `c${i}`, name: `Course ${i}` })),
      sections: [],
    });
    return readHasCourses(cid);
  };
  expect([0, 1, 2, 3].map(taught)).toEqual([false, false, true, true]);
});

it('opens on now’s report again once another class has been opened', async () => {
  const three = [1, 2, 3].map(ordinal => ({ ordinal, label: '', starts_on: '2099-01-01', ends_on: '2099-02-01' }));
  saveCourseConfig(cid, { reportingTerms: three });
  showReport(cid, 3);
  await Promise.resolve();
  expect(readReportShown(cid)).toBe(3);
  setActiveCourse(other);
  expect(openClassId()).toBe(other);
  await Promise.resolve();
  setActiveCourse(cid);
  await Promise.resolve();
  expect(readReportShown(cid)).toBe(1);
});

it('counts a term’s first day and its last, by the class’s clock', () => {
  const term = (ordinal, starts_on, ends_on) => ({ ordinal, label: '', starts_on, ends_on });
  // Overlapping, so that only the term that holds today can be the answer.
  saveCourseConfig(cid, {
    reportingTerms: [
      term(1, '2026-09-08', '2026-11-27'),
      term(2, '2026-11-28', '2027-02-26'),
      term(3, '2026-11-20', '2026-11-21'),
    ],
  });
  const on = moment => {
    vi.setSystemTime(new Date(moment));
    return readReportShown(cid);
  };
  expect(on('2026-11-27T20:00:00Z')).toBe(1);
  expect(on('2026-11-28T05:00:00Z')).toBe(1); // the evening of the 27th in BC
  expect(on('2026-11-28T20:00:00Z')).toBe(2);
  expect(on('2027-02-26T20:00:00Z')).toBe(2);
});

it('dates an approval by the day here, not in UTC', () => {
  const approvedAt = '2026-12-10T04:00:00.000Z'; // the evening of the 9th in BC
  saveTermRatings(cid, { ana: { 'term-1': { narrative: 'Done.', approvedAt } } });
  expect(readComments(cid, 1)[0]).toMatchObject({ isApproved: true, approvedOn: 'Dec 9' });
});

it('gives students by last name', () => {
  saveStudents(cid, [
    { id: 'zoe', firstName: 'Zoe', lastName: 'Adams' },
    { id: 'ana', firstName: 'Ana', lastName: 'Ruiz' },
  ]);
  expect(readComments(cid, 1).map(({ studentId }) => studentId)).toEqual(['zoe', 'ana']);
});

it('says a comment is written though today’s page leaves all of it out', () => {
  saveTermRatings(cid, { ana: { 'term-1': { narrative: 'The IE stands until [date].' } } });
  expect(readComments(cid, 1)[0]).toMatchObject({ isWritten: true, text: '' });
});

it('leaves an earlier comment as it was saved, and says whether it was approved', () => {
  const narrative = 'The IE stands until [date].';
  saveTermRatings(cid, {
    ana: { 'term-1': { narrative }, 'term-2': { narrative: 'B.', approvedAt: '2026-12-01T20:00:00Z' } },
  });
  expect(readComments(cid, 3)[0].earlier).toEqual([
    { report: 2, text: 'B.', isApproved: true },
    { report: 1, text: narrative, isApproved: false },
  ]);
});

it('says nothing of a class this device has no copy of to open', () => {
  _classUnavailable[cid] = 'offline';
  expectRest(NOT_KNOWN);
});

it('gives what is on this device when a load fails, and no day for an approval it can’t be sure of', () => {
  saveTermRatings(cid, {
    ana: { 'term-1': { narrative: 'Kept.' }, 'term-2': { narrative: '', approvedAt: '2026-12-01T20:00:00Z' } },
  });
  _loadError[cid] = { at: 0, message: 'offline' };
  const earlier = [{ report: 1, text: 'Kept.', isApproved: false }];
  expect(readComments(cid, 2)[0]).toMatchObject({ ...NOT_KNOWN, earlier });
});

it('leaves out a deadline that passes at midnight, with nothing saved', () => {
  vi.setSystemTime(new Date('2026-12-24T05:30:00Z')); // the evening of the 23rd in BC
  saveTermRatings(cid, { ana: { 'term-1': { narrative: 'By [date].', ieDeadline: '2026-12-23' } } });
  expect(textsIn(cid, 1)[0]).toBe('By December 23.');
  vi.setSystemTime(new Date('2026-12-24T09:30:00Z'));
  expect(textsIn(cid, 1)[0]).toBe('');
});

const set = (subj, obj, poss, refl) => ({ subj, obj, poss, refl, verb: 's', capSubj: subj });
const [he, xe] = [set('he', 'him', 'his', 'himself'), set('xe', 'xem', 'xyr', 'xemself')];
const isMarked = (narrative, pronouns, approvedAt = null) => {
  saveStudents(cid, [{ id: 'ana', firstName: 'Ana', lastName: 'Ruiz', pronouns: 'he/him' }]);
  saveTermRatings(cid, { ana: { 'term-1': { narrative, approvedAt, draftMeta: pronouns && { pronouns } } } });
  return readComments(cid, 1)[0].mayHaveOldPronouns;
};
it('marks a draft with old pronouns, by the ones kept with it too, and never an approved comment', () => {
  expect(isMarked('Ethan’s work is strong. He tries.', he)).toBe(false);
  expect(isMarked("Ethan's work is strong. He tries.", he)).toBe(false);
  expect(isMarked('He helps his group finish their lab.', he)).toBe(false);
  expect(isMarked('They tried.', null)).toBe(true);
  expect(isMarked('Xe tries.', xe)).toBe(true);
  expect(isMarked('Xe tries.', null)).toBe(false); // today's page looks for he, she, they and the ones kept
  expect(isMarked('She tries.', null)).toBe(true);
  expect(isMarked('She tries.', null, '2026-12-01T20:00:00Z')).toBe(false);
});

it('looks for old pronouns in each sentence by itself', () => {
  expect(isMarked('He tried. They finished.', he)).toBe(true);
});

it('knows the student’s own word at the start of a sentence, after a blank line, a second space or a quote', () => {
  const said = ['Good work.\n\nHe helped', 'Good work.  He helped', 'Good work. “He helped'];
  const marked = said.map(start => isMarked(`${start} classmates with their lab.`, he));
  expect(marked).toEqual([false, false, false]);
});

it('keeps the last student of each class apart', () => {
  keepLastStudent(cid, 'ana');
  keepLastStudent(other, 'ben');
  expect([readLastStudent(cid), readLastStudent(other)]).toEqual(['ana', 'ben']);
});

// As today's page leaves a comment changed after its approval: when that was stays with the draft's notes.
const CHANGED = { narrative: 'Changed since.', approvedAt: null, draftMeta: { approved_at: '2026-12-01T20:00:00Z' } };
it('calls a comment a draft though it was approved once, before it was changed', () => {
  saveTermRatings(cid, { ana: { 'term-1': CHANGED } });
  expect(readComments(cid, 1)[0]).toMatchObject({ isApproved: false, approvedOn: '' });
});
it('calls an earlier comment a draft though it was approved once, before it was changed', () => {
  saveTermRatings(cid, { ana: { 'term-1': CHANGED } });
  expect(readComments(cid, 2)[0].earlier).toMatchObject([{ report: 1, isApproved: false }]);
});
