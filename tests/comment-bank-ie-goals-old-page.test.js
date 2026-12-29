/** Tests of the old computer app (teacher/), from tests/comment-bank-ie-goals.test.js. They go with it. */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The deadlines below fall in this school year: today is pinned to
// November 1, 2026 (a saved deadline that has passed counts as none).
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-01T19:00:00Z'));
});
afterAll(() => vi.useRealTimers());

const CID = 'course-ie-goals';
const TERM = 'term-1';
const NOOR = { id: 'stu-noor', firstName: 'Noor', lastName: 'Khan', pronouns: 'she/her' };
const MAYA = { id: 'stu-maya', firstName: 'Maya', lastName: 'Lopez', pronouns: 'she/her' };
const section = (id, tagId, name) => ({ id, name, shortName: name, tags: [{ id: tagId, label: name }] });

/* Eight proficiency-scored tasks. Maya has a mark on all of them; Noor on
   the ones `noor` gives a level for (null = no mark). `missing` lists the
   tasks labelled Missing for Noor. */
function seed(opts) {
  opts = opts || {};
  const noor = opts.noor || [3, 3, 3, null, null, null, null, null];
  COURSES[CID] = {
    id: CID,
    name: 'History 12',
    gradingSystem: opts.mode || 'letter',
    gradeLevel: opts.gradeLevel == null ? '12' : opts.gradeLevel,
  };
  _cache.students[CID] = [
    Object.assign({}, NOOR, { designations: opts.designations || [] }),
    Object.assign({}, MAYA, { designations: [] }),
  ];
  _cache.learningMaps[CID] = {
    sections: [section('sec-1', 't1', 'Cause and Consequence'), section('sec-2', 't2', 'Evidence')],
  };
  _cache.categories[CID] = [];
  const titles = (opts.titles || []).slice();
  _cache.assessments[CID] = noor.map((_, i) => ({
    id: 'a' + i,
    title: titles[i] || 'Task ' + (i + 1),
    scoreMode: 'proficiency',
    tagIds: [i % 2 ? 't2' : 't1'],
    type: 'summative',
    date: '2026-10-' + String(i + 1).padStart(2, '0'),
  }));
  const row = (v, i) => ({
    assessmentId: 'a' + i,
    tagId: i % 2 ? 't2' : 't1',
    score: v,
    date: '2026-10-' + String(i + 1).padStart(2, '0'),
  });
  _cache.scores[CID] = {
    [NOOR.id]: noor.map((v, i) => (v == null ? null : row(v, i))).filter(Boolean),
    [MAYA.id]: noor.map((_, i) => row(3, i)),
  };
  const st = {};
  (opts.missing || []).forEach(i => (st[NOOR.id + ':a' + i] = 'NS'));
  _cache.statuses[CID] = st;
  _cache.overrides[CID] = {};
  _cache.courseConfigs[CID] = {};
  _cache.observations[CID] = {};
  _cache.reflections[CID] = {};
  _cache.termRatings[CID] = {};
  clearProfCache();
}
const student = () => getStudents(CID).find(s => s.id === NOOR.id);
const rate = data => upsertTermRating(CID, NOOR.id, TERM, data);

beforeEach(() => localStorage.clear());
afterEach(() => {
  delete COURSES[CID];
  clearProfCache();
});

describe('the report and the gradebook read the reporting basis (calc.js)', () => {
  it('the Academic Summary block prints IE or No Letter Grade with its line', () => {
    seed();
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    let html = ReportBlocks.renderBlockAcademicSummary(CID, student(), { termId: TERM });
    expect(html).toContain('>IE<');
    expect(html).toContain('Insufficient Evidence');
    // The overall grade prints IE, not the course %. Competencies still
    // print their own % in a Letter class (Colin, 2026-11-01).
    const overall = html.slice(html.indexOf('report-overall-main'), html.indexOf('report-overall-sections'));
    expect(overall).not.toContain('75%');
    rate({ reportingBasis: 'iep_goals' });
    html = ReportBlocks.renderBlockAcademicSummary(CID, student(), { termId: TERM });
    expect(html).toContain('No Letter Grade');
    expect(html).toContain('Assessed on IEP goals');
    // Another report prints the letter.
    expect(ReportBlocks.renderBlockAcademicSummary(CID, student(), { termId: 'term-2' })).toContain('B (75%)');
  });
});

describe('the review screen (teacher/report-questionnaire.ts)', () => {
  const RQ = ReportQuestionnaire;
  let hadDoc, oldDoc, btn;
  beforeAll(() => {
    hadDoc = 'document' in globalThis;
    oldDoc = globalThis.document;
    btn = { disabled: false, title: '' };
    globalThis.document = {
      getElementById: id => (id === 'tq-approve-next' ? btn : null),
      querySelector: () => null,
      querySelectorAll: () => [],
    };
  });
  afterAll(() => {
    if (hadDoc) globalThis.document = oldDoc;
    else delete globalThis.document;
  });
  function open() {
    RQ.configure({ activeCourse: CID, renderReports: () => {} });
    RQ.tqStudentIndex = RQ.getTqStudents().findIndex(s => s.id === NOOR.id);
    return RQ.renderTermQuestionnaire(CID);
  }

  it('says "Only N of M are marked" only while IE is on offer, not when IE was only chosen before', () => {
    const line = 'assignments are marked. You can report IE (Insufficient Evidence)';
    // Offered (3 of 8 marked) and chosen: the line stays.
    seed();
    rate({ reportingBasis: 'ie' });
    expect(open()).toContain(line);
    // Chosen, but every assignment is marked: the switch stays, the claim goes.
    seed({ noor: [3, 3, 3, 3, 3, 3, 3, 3] });
    rate({ reportingBasis: 'ie' });
    const html = open();
    expect(html).toContain('data-basis="ie"');
    expect(html).not.toContain(line);
    expect(html).not.toContain('Only 8 of 8');
  });

  it('shows Letter Grade | IE with the mockup’s line when IE is on offer', () => {
    seed();
    const html = open();
    expect(html).toContain(
      'Only 3 of 8 assignments are marked. You can report IE (Insufficient Evidence) instead of a letter grade.',
    );
    expect(html).toContain('role="radiogroup" aria-label="Report this term as"');
    expect(html).toContain('data-basis="grade"');
    expect(html).toContain('data-basis="ie"');
    expect(html).toContain('title="Report B 75% from the 3 marked assignments."');
    expect(html).not.toContain('qn-required');
  });

  it('chosen IE: the header says IE, the Required rows show, Approve and Next goes to the date', () => {
    seed({ missing: [3] });
    rate({ reportingBasis: 'ie' });
    const html = open();
    expect(html).toContain('<span class="wc-val">IE</span>');
    expect(html).toContain('Insufficient Evidence');
    ['Grade', 'Problem', 'Plan', 'Deadline', 'Meeting'].forEach(l =>
      expect(html).toContain('<span class="qn-req-label">' + l + '</span>'),
    );
    expect(html).not.toContain('I checked this');
    expect(html).toContain('Pick a Date');
    expect(html).toContain('Pick the date by which the IE must become a grade.');
    const st = RQ.getTqStudents()[RQ.tqStudentIndex];
    expect(RQ.approveBlockers(st)).toEqual(['deadline']);
    RQ.syncApprove();
    // The button is never off; pressing it goes to the deadline.
    expect(btn.disabled).toBe(false);
    expect(btn.title).toBe('Saves this comment to the report card and opens the next student. ⌘ Return');
    rate({ reportingBasis: 'ie', ieDeadline: '2026-12-18' });
    open();
    expect(RQ.approveBlockers(st)).toEqual([]);
  });

  it('goals: the header says No Letter Grade and the Statement row is Required', () => {
    seed({ noor: [3, 3, 3, 3, 3, 3, 3, 3], designations: ['ELL'] });
    let html = open();
    expect(html).toContain('Noor has an ELL designation.');
    expect(html).toContain('role="radiogroup" aria-label="Assess this student against"');
    expect(html).toContain('>Language Goals<');
    expect(html).toContain('she/her · ELL · ');
    rate({ reportingBasis: 'language_goals' });
    html = open();
    expect(html).toContain('<span class="wc-val">No Letter Grade</span>');
    expect(html).toContain('Assessed on language goals');
    expect(html).toContain('Required when Language Goals is chosen. Fixed wording; it cannot be reworded.');
    expect(RQ.approveBlockers(RQ.getTqStudents()[RQ.tqStudentIndex])).toEqual([]);
  });

  it('no switch for a student with nothing to offer', () => {
    seed({ noor: [3, 3, 3, 3, 3, 3, 3, 3] });
    const html = open();
    expect(html).not.toContain('qn-basis');
    expect(html).not.toContain('qn-required');
  });

  it('limits the deadline to the school year', () => {
    seed();
    expect(RQ.schoolYear(CID, '2026-10-30')).toEqual({ start: '2026-09-01', end: '2027-06-30' });
    expect(RQ.schoolYear(CID, '2027-02-10')).toEqual({ start: '2026-09-01', end: '2027-06-30' });
    _cache.courseConfigs[CID] = {
      reportingTerms: [
        { ordinal: 1, label: 'Term 1', starts_on: '2026-09-03', ends_on: '2026-11-27' },
        { ordinal: 3, label: 'Term 3', starts_on: '2027-03-01', ends_on: '2027-06-25' },
      ],
    };
    expect(RQ.schoolYear(CID, '2026-10-30')).toEqual({ start: '2026-09-03', end: '2027-06-25' });
  });
});
