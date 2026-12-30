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
import { U, signIn, seedClass, clearClass, serverSaysStudentPageOn } from './helpers/pin-save-paths.js';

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

// The test page has no CSS.escape; every browser FullVision runs in does.
if (!globalThis.CSS) globalThis.CSS = { escape: s => String(s) };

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
});
