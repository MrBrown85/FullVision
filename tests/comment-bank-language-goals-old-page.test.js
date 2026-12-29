/** Tests of the old computer app (teacher/), from tests/comment-bank-language-goals.test.js. They go with it. */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const RQ = ReportQuestionnaire;
const CID = 'course-lang-goals';
const TERM = 'term-1';
const NOOR = { id: 'stu-noor', firstName: 'Noor', lastName: 'Khan', pronouns: 'she/her' };
const SAM = { id: 'stu-sam', firstName: 'Sam', lastName: 'Lee' };
const section = (id, tagId, name) => ({ id, name, shortName: name, tags: [{ id: tagId, label: name }] });

function seed(opts) {
  opts = opts || {};
  COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
  _cache.students[CID] = [
    Object.assign({}, NOOR, { designations: ['ELL'] }),
    Object.assign({}, SAM, { designations: opts.samEll ? ['ELL'] : [] }),
  ];
  _cache.learningMaps[CID] = {
    sections: [section('sec-1', 't1', 'Cause and Consequence'), section('sec-2', 't2', 'Evidence')],
  };
  _cache.categories[CID] = [];
  _cache.assessments[CID] = Array.from({ length: 8 }, (_, i) => ({
    id: 'a' + i,
    title: 'Task ' + (i + 1),
    scoreMode: 'proficiency',
    tagIds: [i % 2 ? 't2' : 't1'],
    type: 'summative',
    date: '2026-10-' + String(i + 1).padStart(2, '0'),
  }));
  const rows = () =>
    _cache.assessments[CID].map(a => ({ assessmentId: a.id, tagId: a.tagIds[0], score: 3, date: a.date }));
  _cache.scores[CID] = { [NOOR.id]: rows(), [SAM.id]: rows() };
  _cache.statuses[CID] = {};
  _cache.overrides[CID] = {};
  _cache.courseConfigs[CID] = {};
  _cache.observations[CID] = {};
  _cache.reflections[CID] = {};
  _cache.termRatings[CID] = {};
  _cache.reportConfig[CID] = null;
  localStorage.removeItem('gb-report-config-' + CID);
  clearProfCache();
}
const settings = () => (getReportConfig(CID) || {}).commentSettings || {};

let hadDoc, oldDoc, inputs;
beforeAll(() => {
  hadDoc = 'document' in globalThis;
  oldDoc = globalThis.document;
  inputs = {};
  globalThis.document = {
    getElementById: id => (id === 'tq-approve-next' ? { disabled: false, title: '' } : inputs[id] || null),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
});
afterAll(() => {
  if (hadDoc) globalThis.document = oldDoc;
  else delete globalThis.document;
  delete COURSES[CID];
});
beforeEach(() => localStorage.clear());
afterEach(() => {
  delete COURSES[CID];
  clearProfCache();
});

function open(sid) {
  RQ.configure({ activeCourse: CID, renderReports: () => {} });
  RQ.tqStudentIndex = RQ.getTqStudents().findIndex(s => s.id === (sid || NOOR.id));
  return RQ.renderTermQuestionnaire(CID);
}

describe('the Language Goals row on the review screen', () => {
  it('shows only for a student assessed on language goals, with the empty state and Choose…', () => {
    seed();
    expect(open()).not.toContain('wc-fact-name">Language Goals</span>');
    upsertTermRating(CID, NOOR.id, TERM, { reportingBasis: 'language_goals' });
    const html = open();
    expect(html).toContain('wc-fact-name">Language Goals</span>');
    expect(html).toContain('>+ Language Goal ▾</button>');
    expect(html).toContain('data-do="langMenu"');
    // The other student, on the grade path, has no such row.
    expect(open(SAM.id)).not.toContain('wc-fact-name">Language Goals</span>');
  });

  it('ticks lines for the class, writes one, and picks or leaves out a line for one student', () => {
    seed();
    upsertTermRating(CID, NOOR.id, TERM, { reportingBasis: 'language_goals' });
    open();
    RQ.tqLineChange({ dataset: { tqLang: 'lg-reads-aloud' }, checked: true });
    expect(settings().languageGoalsChosen).toEqual(['lg-reads-aloud']);
    let html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('No language goal picked for Noor. The comment leaves this sentence out.');
    expect(html).toContain('>+ Language Goal ▾</button>');
    RQ.tqLine('langMenu');
    html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('role="menu" aria-label="Language goal lines for History 12"');
    expect(html).toContain('Use for Noor');
    expect(html).toContain('Lines you use in History 12');
    expect(html).toContain(
      'She can read a text aloud in English; the next step is answering a question about what it says.',
    );
    expect(html).toContain('Leave this sentence out');
    expect(html).toContain('+ Write Your Own');
    RQ.tqLine('writeOwnLang');
    inputs['tq-line-own-lang'] = {
      value: '{He} can greet the class in English; the next step is a full sentence.',
      focus() {},
    };
    // Return in the box saves this line, and leaves the class's late work line alone.
    COURSES[CID].lateWorkPolicy = 'Late work is marked for a week.';
    RQ.handleKey({ key: 'Enter', target: { dataset: { tqLineInput: 'ownLang' } }, preventDefault() {} });
    delete inputs['tq-line-own-lang'];
    expect(COURSES[CID].lateWorkPolicy).toBe('Late work is marked for a week.');
    const own = settings().languageGoalsOwn[0];
    expect(own.text).toBe('{He} can greet the class in English; the next step is a full sentence.');
    expect(settings().languageGoalsChosen).toEqual(['lg-reads-aloud', own.id]);
    RQ.tqLine('pickLang', { dataset: { line: own.id } });
    expect(settings().languageGoalsFor[TERM][NOOR.id]).toBe(own.id);
    html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('She can greet the class in English; the next step is a full sentence.');
    RQ.tqLine('pickLang', { dataset: { line: 'none' } });
    expect(settings().languageGoalsFor[TERM][NOOR.id]).toBeNull();
    html = RQ.renderTermQuestionnaire(CID);
    expect(html).toContain('No language goal picked for Noor.');
    // The support row and the closing row are still there, in their style.
    expect(html).toContain('wc-fact-name">Support Line</span>');
    expect(html).toContain('wc-fact-name">Closing Sentence</span>');
  });
});
