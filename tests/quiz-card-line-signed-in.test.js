/**
 * The line on a quiz's card ("1 Answered · Confirm Levels",
 * QuizResults.cardLine), signed in, on a page that opens on Assignments.
 *
 * A teacher made a quiz, a student sent it, and the card showed nothing:
 * no count, no way into the answers. Signed in, the quizzes are offered
 * only once the page has asked the class's server whether it keeps them
 * (QuizData.probe), and only the Quiz card on the assessment form asked.
 * A page loaded on Assignments never reached it, so the line stayed off
 * every card until a quiz had been opened to edit. Demo Mode asks nothing,
 * which is why every other quiz test passed.
 *
 * Here the page has asked nothing when the card is drawn. The line asks,
 * reads the quiz and its tries, and draws in place.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, signIn, seedClass, clearClass, settle, serverSaysStudentPageOn } from './helpers/pin-save-paths.js';

const CID = U(1);
const AVA = U(11);
const BEN = U(12);
const T1 = U(41);
// A page remembers which cards it has read for (QuizResults keeps that for
// the life of the page), so each test, a page of its own, has its own pieces.
let page = 0;
let QUIZ;
let ESSAY;
let DRAFT;
const Q1 = U(61);
const C1 = '11111111-1111-4111-8111-111111111111';
const C2 = '22222222-2222-4222-8222-222222222222';
const PROBE = '00000000-0000-4000-8000-000000000000';

const quizReply = () => ({
  quiz: { ...QuizData.defaults(), updated_at: '2026-12-01T18:00:00Z' },
  questions: [
    {
      id: Q1,
      position: 1,
      kind: 'choice',
      prompt: 'Which is a producer?',
      choices: [
        { id: C1, text: 'Grass' },
        { id: C2, text: 'Hawk' },
      ],
      multiple: false,
      points: 1,
      tag_id: T1,
      answered: true,
      archived_at: null,
      key: { answer: [C1], tolerance: null, why: null },
    },
  ],
  archived: [],
});

const triesReply = () => ({
  students: [
    {
      enrollment_id: AVA,
      sent: 1,
      in_progress: false,
      reopened: false,
      tries: [
        {
          attempt_id: U(71),
          try: 1,
          started_at: '2026-12-02T18:00:00Z',
          sent_at: '2026-12-02T18:05:00Z',
          reopened_at: null,
          question_order: { questions: [Q1], choices: { [Q1]: [C1, C2] } },
          marked: null,
          marked_at: null,
          answers: [
            { question_id: Q1, answer: [C1], saved_at: '2026-12-02T18:04:00Z', given_points: null, note: null },
          ],
        },
      ],
    },
    { enrollment_id: BEN, sent: 0, in_progress: false, reopened: false, tries: [] },
  ],
});

/* The server: it keeps quizzes (the probe's id is "not found"), one piece is a quiz. */
function server(session) {
  session.fake.on('list_quiz', p =>
    p.p_assessment_id === PROBE
      ? { data: null, error: { code: 'P0002', message: 'not found' } }
      : { data: p.p_assessment_id === QUIZ ? quizReply() : { quiz: null, questions: [], archived: [] }, error: null },
  );
  session.fake.on('list_quiz_tries', p => ({
    data: p.p_assessment_id === QUIZ ? triesReply() : { students: [] },
    error: null,
  }));
}

// The test page has no CSS.escape; every browser FullVision runs in does.
if (!globalThis.CSS) globalThis.CSS = { escape: s => String(s) };

const piece = id => getAssessments(CID).find(a => a.id === id);
const asked = (session, name) => session.fake.calls.filter(c => c.name === name).map(c => c.params.p_assessment_id);

/* The cards as the list draws them: each line in its card's place. */
function drawCards(ids) {
  document.body.innerHTML = ids
    .map(id => '<div data-card="' + id + '">' + QuizResults.cardLine(CID, piece(id)) + '</div>')
    .join('');
}
const line = id => document.querySelector('[data-card="' + id + '"] [data-quiz-line]');

describe('the quiz line on a card, signed in, before the page has asked anything', () => {
  let session;
  let teacher;
  let wasDemo;
  let stubDocument;
  beforeEach(() => {
    page++;
    QUIZ = U(300 + page * 10 + 1);
    ESSAY = U(300 + page * 10 + 2);
    DRAFT = U(300 + page * 10 + 3);
    // A real page: the line is drawn into its card's place.
    stubDocument = globalThis.document;
    globalThis.document = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
    localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    wasDemo = window.isDemoMode;
    window.isDemoMode = () => false;
    teacher = _teacherId;
    _teacherId = 'teacher-a';
    session = signIn();
    seedClass(CID, {
      students: [
        { id: AVA, firstName: 'Ava', lastName: 'Adams' },
        { id: BEN, firstName: 'Ben', lastName: 'Brown' },
      ],
      learningMaps: {
        subjects: [],
        sections: [{ id: U(51), name: 'Question', tags: [{ id: T1, label: 'Question', text: 'Ask questions' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
      assessments: [
        { id: QUIZ, title: 'Charter Basics Quiz', tagIds: [T1], date: '2026-12-01', isDraft: false },
        { id: ESSAY, title: 'Essay', tagIds: [T1], date: '2026-12-01', isDraft: false },
        { id: DRAFT, title: 'Next Quiz', tagIds: [T1], date: '2026-12-08', isDraft: true },
      ],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
    serverSaysStudentPageOn(CID, true);
    localStorage.setItem('fv-build-quizzes', '1');
    // What a page has learned of the server is per page load: this one has learned nothing.
    _quizProbe = {};
    _quizHeld = {};
  });
  afterEach(() => {
    globalThis.document = stubDocument;
    serverSaysStudentPageOn(CID, false);
    session.signOut();
    _teacherId = teacher;
    window.isDemoMode = wasDemo;
    clearClass(CID);
    localStorage.clear();
  });

  it('nothing has asked the server yet, so the quizzes are not offered when the card is drawn', () => {
    expect(QuizData.offered(CID)).toBe(false);
  });

  it('draws "1 Answered" on the quiz’s card, in place, once the server has answered', async () => {
    server(session);
    drawCards([QUIZ]);
    // A place is held at once; nothing to say yet.
    expect(line(QUIZ)).not.toBeNull();
    expect(line(QUIZ).hidden).toBe(true);
    await settle();
    const btn = line(QUIZ);
    expect(btn.tagName).toBe('BUTTON');
    expect(btn.dataset.action).toBe('openQuizResults');
    expect(btn.dataset.aid).toBe(QUIZ);
    expect(btn.textContent).toMatch(/^1 Answered/);
  });

  it('leaves a piece that is not a quiz with no line, and a Draft unasked', async () => {
    server(session);
    drawCards([QUIZ, ESSAY, DRAFT]);
    await settle();
    expect(line(ESSAY).hidden).toBe(true);
    expect(line(ESSAY).textContent).toBe('');
    expect(line(DRAFT)).toBeNull();
    expect(asked(session, 'list_quiz')).not.toContain(DRAFT);
  });

  it('asks the class’s server once for all its cards, and reads tries only for the quiz', async () => {
    server(session);
    drawCards([QUIZ, ESSAY]);
    await settle();
    expect(asked(session, 'list_quiz').filter(id => id === PROBE)).toHaveLength(1);
    expect(
      asked(session, 'list_quiz')
        .filter(id => id !== PROBE)
        .sort(),
    ).toEqual([QUIZ, ESSAY].sort());
    expect(asked(session, 'list_quiz_tries')).toEqual([QUIZ]);
  });

  it('a server that does not keep quizzes gets no line and no further asks', async () => {
    session.fake.on('list_quiz', () => ({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.list_quiz' },
    }));
    drawCards([QUIZ, ESSAY]);
    await settle();
    expect(line(QUIZ).hidden).toBe(true);
    expect(asked(session, 'list_quiz')).toEqual([PROBE]);
    expect(asked(session, 'list_quiz_tries')).toEqual([]);
  });

  it('a class whose Student Page is off holds no place on its cards and is asked nothing', async () => {
    server(session);
    serverSaysStudentPageOn(CID, false);
    drawCards([QUIZ, ESSAY]);
    await settle();
    expect(document.querySelector('[data-quiz-line]')).toBeNull();
    expect(asked(session, 'list_quiz')).toEqual([]);
  });

  // Three, not four, since the line reads on To Grade's own queue (GraderQuiz.read): the page's quiz reads, the
  // Inbox's and the cards', are three at a time together rather than four for the cards beside three for the Inbox.
  it('a long list reads three cards at a time, in the order they were drawn, and reaches them all', async () => {
    const ids = Array.from({ length: 12 }, (_, i) => U(900 + page * 20 + i));
    const list = getAssessments(CID);
    ids.forEach((id, i) => list.push({ id, title: 'Piece ' + i, tagIds: [T1], date: '2026-12-01', isDraft: false }));
    saveAssessments(CID, list);
    let inFlight = 0;
    let most = 0;
    const order = [];
    const waiting = [];
    session.fake.on('list_quiz', p => {
      if (p.p_assessment_id === PROBE) return { data: null, error: { code: 'P0002', message: 'not found' } };
      order.push(p.p_assessment_id);
      inFlight++;
      most = Math.max(most, inFlight);
      return new Promise(done => {
        waiting.push(() => {
          inFlight--;
          done({ data: { quiz: null, questions: [], archived: [] }, error: null });
        });
      });
    });
    drawCards(ids);
    await settle();
    expect(order).toEqual(ids.slice(0, 3));
    while (waiting.length) {
      waiting.shift()();
      await settle(3);
    }
    await settle();
    expect(most).toBe(3);
    expect(order).toEqual(ids);
  });

  it('a card that left the page before the answer came is not drawn, and nothing throws', async () => {
    server(session);
    drawCards([QUIZ]);
    document.body.innerHTML = '';
    await settle();
    expect(document.querySelector('[data-quiz-line]')).toBeNull();
  });
});
