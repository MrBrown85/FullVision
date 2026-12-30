/**
 * The Learner Profile's student voice (docs/STUDENT-VOICE-PLAN.md, PR 8;
 * canvas 9d): shared/student-voice.ts reads a student's questionnaire
 * answers and picks out what the profile places by name. Every answer is
 * there, a blank as null.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CID = 'course-lp';
const T = id => QUESTIONNAIRE_TEMPLATES.find(t => t.id === id);

function questionnaire(id, tid, extra) {
  const t = T(tid);
  return Object.assign(
    {
      id,
      course_id: CID,
      kind: t.kind,
      title: t.title,
      theme: t.theme || null,
      template_id: tid,
      is_on: true,
      questions: t.questions.map((q, i) =>
        Object.assign(
          { id: id + '-' + (i + 1), core_ids: [], options: {}, repeated_key: null, teacher_only: false },
          q,
        ),
      ),
    },
    extra,
  );
}

function answersFor(q, byNumber) {
  const out = {};
  Object.keys(byNumber).forEach(n => {
    const v = byNumber[n];
    out[q.id + '-' + n] =
      typeof v === 'string'
        ? { num: null, text: v, json: null }
        : Array.isArray(v)
          ? { num: null, text: v.join(', '), json: v }
          : v;
  });
  return out;
}

function seed() {
  const about = questionnaire('qa', 'about-me');
  const refl = questionnaire('qr', 'core-8-1', { report_period: 1 });
  const goal = questionnaire('qg', 'goal-checkin', { parent_id: 'qr' });
  localStorage.setItem('gb-questionnaires-' + CID, JSON.stringify([about, refl, goal]));
  localStorage.setItem(
    'gb-responses-' + CID,
    JSON.stringify({
      qa: {
        e1: [
          {
            id: 'r1',
            submitted_at: '2025-09-16T18:00:00Z',
            answers: answersFor(about, {
              1: 'HAR-jote',
              2: ['English', 'Punjabi'],
              3: ['In a group'],
              4: 'Cricket <b>with</b> cousins',
              5: 'Building things',
              7: 'Study 15 min after school\n- ask when stuck',
              8: 'Tired in the mornings',
            }),
          },
        ],
      },
      qr: {
        e1: [
          {
            id: 'r2',
            submitted_at: '2025-11-07T18:00:00Z',
            answers: answersFor(refl, {
              1: { num: null, text: 'funny · family', json: ['funny', '', '', 'family'] },
              3: { num: null, text: 'x', json: { levels: { PAR: 1, PPI: 3 }, why: { PPI: 'Family is everything' } } },
            }),
          },
        ],
      },
      qg: {
        e1: [
          {
            id: 'r3',
            submitted_at: '2025-11-07T18:00:00Z',
            answers: answersFor(goal, {
              1: { num: 1, text: 'Not Started', json: null },
              2: 'study earlier',
              3: 'PAR',
              4: 'turn stuff in',
            }),
          },
        ],
      },
    }),
  );
}

describe('StudentVoice', () => {
  let originals;
  beforeEach(() => {
    localStorage.clear();
    originals = { isDemoMode: globalThis.isDemoMode };
    globalThis.isDemoMode = () => true;
    Questionnaires._reset();
    StudentVoice._reset();
    seed();
  });
  afterEach(() => {
    globalThis.isDemoMode = originals.isDemoMode;
  });

  it('gives each submission newest first, every question in order, blanks as null', () => {
    expect(StudentVoice.loaded(CID)).toBe(true);
    const list = StudentVoice.entries(CID, 'e1');
    expect(list).toHaveLength(3);
    expect(list[list.length - 1].kind).toBe('about_me');
    const about = list.find(e => e.kind === 'about_me');
    expect(about.items).toHaveLength(8);
    expect(about.items[5].v).toBeNull(); // "What is hard for me right now?" skipped
    expect(StudentVoice.entries(CID, 'someone-else')).toEqual([]);
  });

  it('picks out what the profile places by name, and keeps the rest', () => {
    const p = StudentVoice.profile(StudentVoice.entries(CID, 'e1'));
    expect(p.about.say.v.text).toBe('HAR-jote');
    expect(p.about.languages.v.json).toEqual(['English', 'Punjabi']);
    expect(p.about.learns.v.json).toEqual(['In a group']);
    expect(p.about.goal.q.repeated_key).toBe('better_at');
    expect(p.about.note.q.teacher_only).toBe(true);
    expect(p.about.rest).toHaveLength(0);
    expect(p.checkin.status.v.text).toBe('Not Started');
    expect(p.checkin.next.v.text).toBe('study earlier');
    expect(p.checkin.core.v.text).toBe('PAR');
    expect(p.checkin.coreGoal.v.text).toBe('turn stuff in');
    expect(p.checkin.coreStep.v).toBeNull();
    expect(p.reflections).toHaveLength(1);
    expect(p.last).toBe('2025-11-07T18:00:00Z');
  });

  it("the Core Competencies for a term, as the student answered them: step, why and the check-in's goal", () => {
    const list = StudentVoice.entries(CID, 'e1');
    const core = StudentVoice.coreSelf(list, 1);
    expect(core.PPI).toMatchObject({ level: 3, text: 'Family is everything', goal: '', fromStudent: true });
    // The Goal Check-In follows the reflection, so its goal is that term's.
    expect(core.PAR).toMatchObject({ level: 1, text: '', goal: 'turn stuff in' });
    expect(Object.keys(core).sort()).toEqual(['PAR', 'PPI']);
    expect(StudentVoice.coreSelf(list, 2)).toEqual({});
  });
});

describe('StudentVoice reads answers again', () => {
  it('when the copy is over the age given, and calls back once it has them', async () => {
    const stubV2 = window.v2;
    const stubDemo = globalThis.isDemoMode;
    const realNow = Date.now;
    let reads = 0;
    try {
      globalThis.isDemoMode = () => false;
      Questionnaires._reset();
      StudentVoice._reset();
      window.v2 = Object.assign({}, stubV2, {
        listCourseQuestionnaires: () => Promise.resolve({ data: [] }),
        listQuestionnaireTemplates: () => Promise.resolve({ data: null }),
        listCourseResponses: () => {
          reads++;
          return Promise.resolve({ data: {} });
        },
      });
      await StudentVoice.load(CID);
      expect(reads).toBe(1);
      expect(StudentVoice.refreshIfStale(CID, 15000, () => {})).toBe(false);
      const t = realNow() + 20000;
      Date.now = () => t;
      let called = 0;
      expect(StudentVoice.refreshIfStale(CID, 15000, () => called++)).toBe(true);
      await new Promise(r => setTimeout(r, 10));
      expect(reads).toBe(2);
      expect(called).toBe(1);
    } finally {
      Date.now = realNow;
      window.v2 = stubV2;
      globalThis.isDemoMode = stubDemo;
      Questionnaires._reset();
      StudentVoice._reset();
    }
  });
});

/* A reflection the teacher built (docs/plans/reflect-plan.md): its answers
   read as words in Reflections, the ready-made one beside it as before. */
describe('StudentVoice: a reflection the teacher built', () => {
  let originals;
  const CQ = {
    id: 'qc',
    course_id: CID,
    kind: 'custom',
    title: 'Unit 2 Exit Reflection',
    theme: 'A few questions about how the unit went.',
    template_id: null,
    is_on: true,
    questions: [
      {
        id: 'c1',
        kind: 'rating',
        prompt: 'How confident?',
        options: { levels: 5, low: 'Not Yet', high: 'Could Teach It' },
      },
      { id: 'c2', kind: 'rating', prompt: 'How ready?', options: {} },
      { id: 'c3', kind: 'section', prompt: 'Looking Ahead', options: { subtitle: 'Two more.' } },
      { id: 'c4', kind: 'date', prompt: 'When is your test?', options: {} },
      { id: 'c5', kind: 'ranking', prompt: 'Most to least helpful', options: { choices: ['Labs', 'Notes'] } },
      {
        id: 'c6',
        kind: 'likert',
        prompt: 'How often?',
        options: { statements: ['I asked', 'I checked'], choices: ['Never', 'Always'] },
      },
      { id: 'c7', kind: 'mystery', prompt: 'A new kind', options: {} },
      { id: 'c8', kind: 'text', prompt: 'Anything else?', options: {} },
    ],
  };
  beforeEach(() => {
    localStorage.clear();
    originals = { isDemoMode: globalThis.isDemoMode };
    globalThis.isDemoMode = () => true;
    Questionnaires._reset();
    StudentVoice._reset();
    seed();
    const qs = JSON.parse(localStorage.getItem('gb-questionnaires-' + CID));
    localStorage.setItem('gb-questionnaires-' + CID, JSON.stringify(qs.concat([CQ])));
    const resp = JSON.parse(localStorage.getItem('gb-responses-' + CID));
    resp.qc = {
      e1: [
        {
          id: 'rc',
          submitted_at: '2025-11-20T18:00:00Z',
          answers: {
            c1: { num: 5, text: null, json: null },
            c2: { num: 3, text: null, json: null },
            c4: { num: null, text: '2025-11-28', json: null },
            c5: { num: null, text: '1. Notes · 2. Labs', json: ['Notes', 'Labs'] },
            c6: {
              num: null,
              text: 'I checked: Always · I asked: Never',
              json: { 'I checked': 'Always', 'I asked': 'Never' },
            },
            c7: { num: null, text: null, json: { a: 'b' } },
          },
        },
      ],
    };
    localStorage.setItem('gb-responses-' + CID, JSON.stringify(resp));
  });
  afterEach(() => {
    globalThis.isDemoMode = originals.isDemoMode;
  });

  it('answerText: a rating as "n of N" with its end word, a date in words, a ranking numbered, a grid one line per statement', () => {
    const q = id => CQ.questions.find(x => x.id === id);
    expect(StudentVoice.answerText(q('c1'), { num: 5 })).toBe('5 of 5 (Could Teach It)');
    expect(StudentVoice.answerText(q('c1'), { num: 1 })).toBe('1 of 5 (Not Yet)');
    expect(StudentVoice.answerText(q('c2'), { num: 3 })).toBe('3 of 5');
    expect(StudentVoice.answerText(q('c4'), { text: '2025-11-28' })).toBe('November 28, 2025');
    expect(StudentVoice.answerText(q('c5'), { json: ['Notes', 'Labs'] })).toBe('1. Notes\n2. Labs');
    expect(StudentVoice.answerText(q('c6'), { json: { 'I checked': 'Always', 'I asked': 'Never' } })).toBe(
      'I asked: Never\nI checked: Always',
    );
    expect(StudentVoice.answerText(q('c3'), { text: 'x' })).toBe('');
    expect(StudentVoice.answerText(q('c7'), { json: { a: 'b' } })).toBe('a: b');
    expect(StudentVoice.answerText({ kind: 'choice' }, { json: ['Labs', 'Other thing'] })).toBe('Labs, Other thing');
  });

  it('counts among Reflections, newest first', () => {
    const model = StudentVoice.profile(StudentVoice.entries(CID, 'e1'));
    expect(model.reflections.map(e => e.kind)).toEqual(['custom', 'core_reflection']);
  });
});
