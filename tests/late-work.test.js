/**
 * shared/late-work.js: Late Work's choices, the words for one piece's setting,
 * whether students can send to a piece today, and setting it with Undo
 * (docs/plans/assignments-calendar-plan.md, slice A1). Demo Mode keeps the
 * settings with its sample work, as saveAssessmentStudentWork does.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = U(1);
const A = U(31);
const B = U(32);
let wasDemo;
let today;

const day = n => {
  const d = new Date(today + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const piece = id => getAssessments(CID).find(a => a.id === id);
const work = (id, patch) =>
  saveAssessmentStudentWork(CID, id, Object.assign({}, getAssessmentStudentWork(CID, id), patch));
function due(id, value) {
  const list = getAssessments(CID);
  list.find(a => a.id === id).dueDate = value;
  saveAssessments(CID, list);
}

beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
  seedClass(CID, {
    assessments: [
      { id: A, title: 'Cell Lab', date: '2026-09-10', display_order: 1 },
      { id: B, title: 'Cell Quiz', date: '2026-09-10', display_order: 2 },
    ],
  });
  today = courseToday(CID);
  saveDemoStudentWork(CID, { course: { send_work: true }, assessments: [], submissions: [] });
  due(A, day(-10));
  due(B, day(5));
  work(A, { students_send: 'photos' });
  work(B, { students_send: 'photos' });
});
afterEach(() => {
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
});

describe('the choices', () => {
  it('are named once, in order, each with a line icon', () => {
    expect(LateWork.CHOICES.map(c => [c.value, c.label])).toEqual([
      ['keep', 'Yes, Marked Late'],
      ['term', 'Until End of Term'],
      ['until', 'Until a Day…'],
      ['stop', 'No'],
    ]);
    LateWork.CHOICES.forEach(c => expect(LateWork.icon(c)).toMatch(/^<svg aria-hidden="true"[^>]*>.+<\/svg>$/));
    // A clock, a calendar and a lock; the calendar and Reopen's open lock join LINE_ICONS.
    expect(LateWork.icon(LateWork.CHOICES[0])).toBe(LINE_ICONS.late);
    expect(LateWork.icon(LateWork.CHOICES[1])).toBe(LINE_ICONS.termEnd);
    expect(LateWork.icon(LateWork.CHOICES[2])).toBe(LINE_ICONS.calendar);
    expect(LateWork.icon(LateWork.CHOICES[3])).toBe(LINE_ICONS.lock);
    expect(LateWork.icon('unlock')).toBe(LINE_ICONS.unlock);
  });
});

describe('words', () => {
  it('say the setting: Yes, Marked Late, Until a day, or No', () => {
    expect(LateWork.words(CID, B)).toBe('Yes, Marked Late');
    work(B, { after_due: 'stop', accept_until: null });
    expect(LateWork.words(CID, B)).toBe('No');
    work(B, { after_due: 'until', accept_until: day(9) });
    expect(LateWork.words(CID, B)).toBe('Until ' + formatShortDate(day(9), today));
  });

  it('read an Until day before the due date as Yes, Marked Late (shared/data-work-until.js)', () => {
    work(B, { after_due: 'until', accept_until: day(9) });
    due(B, day(20));
    expect(LateWork.setting(CID, B)).toEqual({ after_due: 'keep', accept_until: null });
    expect(LateWork.words(CID, B)).toBe('Yes, Marked Late');
  });
});

describe('applies', () => {
  it('only to a piece that takes work and has a due date', () => {
    expect(LateWork.applies(CID, piece(A))).toBe(true);
    work(A, { students_send: 'nothing' });
    expect(LateWork.applies(CID, piece(A))).toBe(false);
    work(A, { students_send: 'photos_files' });
    due(A, undefined);
    expect(LateWork.applies(CID, piece(A))).toBe(false);
  });
});

describe('closedNow', () => {
  it('is true only while students cannot send to a piece that takes work', () => {
    // Yes, Marked Late never closes.
    expect(LateWork.closedNow(CID, piece(A))).toBe(false);
    // No closes after the due date, not before.
    work(A, { after_due: 'stop' });
    work(B, { after_due: 'stop' });
    expect(LateWork.closedNow(CID, piece(A))).toBe(true);
    expect(LateWork.closedNow(CID, piece(B))).toBe(false);
    // Until closes after its day; today is still open.
    work(A, { after_due: 'until', accept_until: day(-1) });
    expect(LateWork.closedNow(CID, piece(A))).toBe(true);
    work(A, { after_due: 'until', accept_until: today });
    expect(LateWork.closedNow(CID, piece(A))).toBe(false);
    // A piece that takes nothing is never Closed, whatever its setting.
    work(A, { students_send: 'nothing', after_due: 'stop', accept_until: null });
    expect(LateWork.closedNow(CID, piece(A))).toBe(false);
    // No with no due date stays open, as the student page has it.
    work(B, { students_send: 'photos', after_due: 'stop' });
    due(B, undefined);
    expect(LateWork.closedNow(CID, piece(B))).toBe(false);
  });
});

describe('weekAfter, untilDay and validUntil', () => {
  it('count seven calendar days, across a month, a year and the clocks changing', () => {
    expect(LateWork.weekAfter('2026-12-28')).toBe('2027-01-04');
    expect(LateWork.weekAfter('2027-03-10')).toBe('2027-03-17');
    expect(LateWork.weekAfter('2026-11-01')).toBe('2026-11-08');
    expect(LateWork.weekAfter('')).toBe('');
  });

  it('untilDay is the piece’s own day, never one made up', () => {
    expect(LateWork.untilDay(CID, B)).toBe('');
    work(B, { after_due: 'until', accept_until: day(30) });
    expect(LateWork.untilDay(CID, B)).toBe(day(30));
  });

  it('validUntil takes only a whole day, not before the due date (the field’s commit rule)', () => {
    expect(LateWork.validUntil('2026-12-20', '2026-12-06')).toBe(true);
    expect(LateWork.validUntil('2026-12-06', '2026-12-06')).toBe(true);
    expect(LateWork.validUntil('2026-12-05', '2026-12-06')).toBe(false);
    // What a half-typed year leaves in the field.
    expect(LateWork.validUntil('0002-12-06', '2026-12-06')).toBe(false);
    expect(LateWork.validUntil('', '2026-12-06')).toBe(false);
    expect(LateWork.validUntil('2026-02-30', '')).toBe(false);
    expect(LateWork.validUntil('2026-12-20', '')).toBe(true);
  });

  it('choiceLabel names the Until day when the piece has one', () => {
    const until = LateWork.CHOICES[2];
    expect(LateWork.choiceLabel(CID, B, until)).toBe('Until a Day…');
    work(B, { after_due: 'until', accept_until: day(9) });
    expect(LateWork.choiceLabel(CID, B, until)).toBe('Until ' + formatShortDate(day(9), today));
    expect(LateWork.choiceLabel(CID, B, LateWork.CHOICES[3])).toBe('No');
  });
});

describe('set and restore', () => {
  it('set each piece, keep what it held, and put it back', () => {
    work(A, { after_due: 'stop' });
    work(B, { after_due: 'until', accept_until: day(9) });
    const before = LateWork.set(CID, [A, B], 'keep');
    expect(before).toEqual({
      [A]: { after_due: 'stop', accept_until: null },
      [B]: { after_due: 'until', accept_until: day(9) },
    });
    expect([LateWork.setting(CID, A), LateWork.setting(CID, B)]).toEqual([
      { after_due: 'keep', accept_until: null },
      { after_due: 'keep', accept_until: null },
    ]);
    // What students send is left alone.
    expect(getAssessmentStudentWork(CID, A).students_send).toBe('photos');
    LateWork.restore(CID, before);
    expect(LateWork.setting(CID, A)).toEqual({ after_due: 'stop', accept_until: null });
    expect(LateWork.setting(CID, B)).toEqual({ after_due: 'until', accept_until: day(9) });
  });

  it('set Until only on a day given, or a piece’s own day: never a day made up', () => {
    // A was due ten days ago: a made-up "week after" would close it today. It is left alone.
    expect(LateWork.set(CID, [A, B], 'until')).toEqual({});
    expect(LateWork.setting(CID, A)).toEqual({ after_due: 'keep', accept_until: null });
    LateWork.set(CID, [B], 'until', day(20));
    expect(LateWork.setting(CID, B)).toEqual({ after_due: 'until', accept_until: day(20) });
    LateWork.set(CID, [B], 'stop');
    LateWork.set(CID, [B], 'until', day(25));
    expect(LateWork.setting(CID, B).accept_until).toBe(day(25));
  });

  it('pass a setting this list does not name yet through unchanged, and restore it exactly', () => {
    work(B, { after_due: 'term', accept_until: null });
    expect(LateWork.setting(CID, B)).toEqual({ after_due: 'term', accept_until: null });
    // Words fall back to Yes, Marked Late until the choice is added.
    expect(LateWork.words(CID, B)).toBe('Yes, Marked Late');
    const before = LateWork.set(CID, [B], 'keep');
    expect(before).toEqual({ [B]: { after_due: 'term', accept_until: null } });
    LateWork.restore(CID, before);
    expect(getAssessmentStudentWork(CID, B, true).after_due).toBe('term');
  });

  it('skip a piece the class no longer has', () => {
    expect(LateWork.set(CID, ['gone'], 'stop')).toEqual({});
  });
});

describe('Until End of Term', () => {
  // A term that holds both due dates and ends `end` days from today.
  function terms(end) {
    saveCourseConfig(CID, {
      ...getCourseConfig(CID),
      reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: day(-60), ends_on: day(end) }],
    });
  }
  const TERM = LateWork.CHOICES[1];

  it('is offered only for a piece whose due date a term holds', () => {
    expect(LateWork.offered(CID, piece(B), TERM)).toBe(false);
    terms(20);
    expect(LateWork.offered(CID, piece(B), TERM)).toBe(true);
    expect(LateWork.offered(CID, piece(A), TERM)).toBe(true);
    due(B, day(40));
    expect(LateWork.offered(CID, piece(B), TERM)).toBe(false);
    // Every other choice always is.
    expect(LateWork.offered(CID, piece(B), LateWork.CHOICES[0])).toBe(true);
  });

  it('reads Until End of Term, with its day in full; with no term holding the due date, Yes, Marked Late', () => {
    terms(20);
    LateWork.set(CID, [B], 'term');
    expect(LateWork.setting(CID, B)).toEqual({ after_due: 'term', accept_until: null });
    expect(LateWork.words(CID, B)).toBe('Until End of Term');
    expect(LateWork.fullWords(CID, B)).toBe('Until End of Term, ' + formatShortDate(day(20), today));
    due(B, day(40));
    expect(LateWork.words(CID, B)).toBe('Yes, Marked Late');
    expect(getAssessmentStudentWork(CID, B, true).after_due).toBe('term');
    // The menu agrees with the words: Yes, Marked Late ticked, Until End of Term not offered.
    expect(LateWork.offered(CID, piece(B), TERM)).toBe(false);
    expect(LateWork.chosen(CID, piece(B))).toBe('keep');
    // A due date back inside the term reads Until End of Term again.
    due(B, day(10));
    expect(LateWork.words(CID, B)).toBe('Until End of Term');
    expect(LateWork.chosen(CID, piece(B))).toBe('term');
  });

  it('is open through the term’s last day, in the class’s day, and closed the day after', () => {
    terms(0);
    LateWork.set(CID, [A], 'term');
    expect(LateWork.closedNow(CID, piece(A))).toBe(false);
    terms(-1);
    expect(LateWork.closedNow(CID, piece(A))).toBe(true);
    // A due date no term holds: Yes, Marked Late, never closed.
    terms(-20);
    expect(LateWork.closedNow(CID, piece(A))).toBe(false);
  });

  it('set leaves a piece no term holds; Reopen-style keep and restore bring term back exactly', () => {
    terms(20);
    due(B, day(40));
    expect(Object.keys(LateWork.set(CID, [A, B], 'term'))).toEqual([A]);
    expect(LateWork.setting(CID, B).after_due).toBe('keep');
    const before = LateWork.set(CID, [A], 'keep');
    expect(before).toEqual({ [A]: { after_due: 'term', accept_until: null } });
    LateWork.restore(CID, before);
    expect(getAssessmentStudentWork(CID, A, true)).toMatchObject({ after_due: 'term', accept_until: null });
  });
});
