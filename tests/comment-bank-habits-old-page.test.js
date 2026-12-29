/** Tests of the old computer app (teacher/), from tests/comment-bank-habits.test.js. They go with it. */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const KEYS = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];
const all = v => Object.fromEntries(KEYS.map(k => [k, v]));

describe('the Work Habits grid (teacher/report-questionnaire.ts)', () => {
  const RQ = ReportQuestionnaire;
  const CID = 'course-habits';
  const TERM = 'term-1';
  const GABRIEL = { id: 'stu-gabriel', firstName: 'Gabriel', lastName: 'Ortiz', pronouns: 'he/him' };
  let hadDoc, oldDoc, box;

  function seed() {
    COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter', gradeLevel: '12' };
    _cache.students[CID] = [Object.assign({}, GABRIEL, { designations: [] })];
    _cache.learningMaps[CID] = {
      sections: [{ id: 'sec-1', name: 'Evidence', shortName: 'Evidence', tags: [{ id: 't1', label: 'Evidence' }] }],
    };
    _cache.categories[CID] = [];
    _cache.assessments[CID] = Array.from({ length: 6 }, (_, i) => ({
      id: 'a' + i,
      title: 'Task ' + (i + 1),
      scoreMode: 'proficiency',
      tagIds: ['t1'],
      type: 'summative',
      date: '2026-10-' + String(i + 1).padStart(2, '0'),
    }));
    _cache.scores[CID] = {
      [GABRIEL.id]: Array.from({ length: 6 }, (_, i) => ({
        assessmentId: 'a' + i,
        tagId: 't1',
        score: 3,
        date: '2026-10-' + String(i + 1).padStart(2, '0'),
      })),
    };
    _cache.statuses[CID] = {};
    _cache.overrides[CID] = {};
    _cache.courseConfigs[CID] = {};
    _cache.observations[CID] = {};
    _cache.reflections[CID] = {};
    _cache.termRatings[CID] = {};
    clearProfCache();
  }

  beforeAll(() => {
    hadDoc = 'document' in globalThis;
    oldDoc = globalThis.document;
  });
  afterAll(() => {
    if (hadDoc) globalThis.document = oldDoc;
    else delete globalThis.document;
  });
  beforeEach(() => {
    localStorage.clear();
    seed();
    box = {
      value: '',
      dataset: { cid: CID, sid: GABRIEL.id, term: TERM },
      style: {},
      scrollHeight: 0,
      focus() {},
      select() {},
    };
    globalThis.document = {
      getElementById: id => (id === 'tq-narrative' ? box : null),
      querySelector: () => null,
      querySelectorAll: () => [],
      body: { classList: { add() {}, remove() {} } },
    };
    RQ.configure({ activeCourse: CID, renderReports: () => {} });
    RQ.tqStudentIndex = 0;
    upsertTermRating(CID, GABRIEL.id, TERM, { habits: { ...all(4), feedback: 2 } });
  });
  afterEach(() => {
    delete COURSES[CID];
    clearProfCache();
  });
  const saved = () => RQ.plainComment((getStudentTermRating(CID, GABRIEL.id, TERM) || {}).narrative || '');

  it('a rating change redraws the habits sentence Generate wrote, and nothing else', () => {
    expect(ReportBlocks.getTermId()).toBe(TERM);
    RQ.tqGenerate();
    const first = box.value;
    expect(first).toMatch(/feedback/i);
    RQ.tqRate('devices', 1);
    expect(box.value).toMatch(/using feedback to improve his work, and keeping his phone and devices on his work\./);
    // Everything but the habits part is as it was.
    const strip = t =>
      RQ.sentencesOf(t)
        .filter(x => !/feedback|phone|hands in|ready to start|listens|discussions/.test(x))
        .join(' ');
    expect(strip(box.value)).toBe(strip(first));
    expect(saved()).toBe(box.value);
  });

  it('an edited habits sentence survives a rating change', () => {
    // The habits sentence as a whole sentence (a quoted title's period
    // would cut a regex short).
    const habitsOf = text => RQ.sentencesOf(text).find(x => /using feedback/i.test(x));
    RQ.tqGenerate();
    const habit = habitsOf(box.value);
    box.value = box.value.replace(habit, 'He is learning to act on feedback.');
    RQ.tqNarrativeInput();
    const edited = box.value;
    RQ.tqRate('devices', 1);
    expect(box.value).toBe(edited);
    // Generate again keeps the edited sentence (the rows follow the box
    // before it runs).
    RQ.tqGenerate();
    expect(box.value).toContain('He is learning to act on feedback.');
    // Put back as Generate wrote it, it is no longer the teacher's; another
    // sentence edited, the habits sentence untouched: only it changes.
    box.value = box.value.replace('He is learning to act on feedback.', habit);
    RQ.tqNarrativeInput();
    RQ.tqGenerate();
    const again = box.value;
    const sentence = habitsOf(again);
    box.value = again.replace(/^[^.]*\./, 'Gabriel worked hard.');
    RQ.tqRate('devices', 4);
    RQ.tqRate('feedback', 4);
    expect(box.value).not.toContain(sentence);
    expect(box.value).toMatch(/^Gabriel worked hard\./);
    expect(box.value).toMatch(/hands in his work on time/);
  });

  /* The Sentences card follows the comment without another Generate: a
     rating adds or changes the Habits row, attendance adds and removes
     the Attendance row (the States mockup's "Attendance entered"). */
  describe('the Sentences card follows', () => {
    let drawn, els;
    const label = (html, name) => html.includes('aria-label="' + name + '"');
    beforeEach(() => {
      drawn = [];
      els = {
        'wc-boxes': {
          set innerHTML(v) {
            drawn.push(v);
          },
          querySelector: () => null,
        },
        'tq-att-absences': { value: '', classList: { toggle() {} } },
        'tq-att-lates': { value: '', classList: { toggle() {} } },
        'tq-att-note': { innerHTML: '' },
      };
      globalThis.document.getElementById = id => (id === 'tq-narrative' ? box : els[id] || null);
    });

    it('a rating adds the Habits row, and changes it, without Generate', () => {
      upsertTermRating(CID, GABRIEL.id, TERM, { habits: {} });
      RQ.tqGenerate();
      expect(box.value).not.toMatch(/hands in his work/);
      drawn = [];
      KEYS.forEach(k => RQ.tqRate(k, 4));
      const excellent = /hands in his work on time/;
      expect(box.value).toMatch(excellent);
      expect(drawn.length).toBeGreaterThan(0);
      const card = drawn[drawn.length - 1];
      expect(label(card, 'Work Habits')).toBe(true);
      expect(card).toMatch(excellent);
      RQ.tqRate('devices', 1);
      expect(box.value).toMatch(/keeping his phone and devices on his work/);
      expect(drawn[drawn.length - 1]).toMatch(/keeping his phone and devices on his work/);
      expect(label(drawn[drawn.length - 1], 'Work Habits')).toBe(true);
      expect(saved()).toBe(box.value);
    });

    it('attendance entered adds the Attendance row and its sentence; cleared, both go', () => {
      RQ.tqGenerate();
      expect(box.value).not.toMatch(/has missed/);
      els['tq-att-absences'].value = '3';
      els['tq-att-lates'].value = '1';
      RQ.tqSetAttendance(GABRIEL.id);
      expect(els['tq-att-note'].innerHTML).toBe('Added to the comment.');
      // One of the both-count attendance frames, the exact counts said.
      const att = box.value.match(/[^.]*three classes[^.]*\./);
      expect(att).not.toBeNull();
      expect(att[0]).toMatch(/\bonce\b/);
      let card = drawn[drawn.length - 1];
      expect(label(card, 'Attendance')).toBe(true);
      expect(card).toContain(att[0].trim());
      expect(saved()).toBe(box.value);
      els['tq-att-absences'].value = '';
      els['tq-att-lates'].value = '';
      RQ.tqSetAttendance(GABRIEL.id);
      expect(box.value).not.toMatch(/has missed/);
      card = drawn[drawn.length - 1];
      expect(card).not.toContain(att[0].trim());
      expect(saved()).toBe(box.value);
    });
  });
});
