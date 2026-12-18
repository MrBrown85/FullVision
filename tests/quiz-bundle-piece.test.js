/**
 * A quiz piece in the class bundle (A2 of the quiz card fixes; migrations/2026120507_quiz_bundle_dropped.sql).
 *
 * Decision 8 (docs/decisions/2026-12-05-quiz-grading-math.md): a question dropped for everyone lowers the quiz's
 * total for everyone. get_class_bundle sends what the dropped questions are worth (quiz_dropped_points) and the
 * students with a Text answer still to assess (quiz_assessing, by their place in its roster). The cache keeps them on
 * the piece (QuizPiece.fromBundle), calc.js's pieceTotal takes the dropped points off its Out of, and every screen
 * that shows the piece's total reads 12 for a 13-point quiz with a 1-point question dropped, with no quiz loaded.
 * A student with no Doesn't Count of their own has no own total: 12 / 12, not 12 / 12 written as theirs.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import { U, seedClass, clearClass } from './helpers/pin-save-paths.js';
import { mount, unmount, showCompetencies } from './helpers/gradebook-dom.js';

const CID = U(1);
const ADA = U(11);
const ALAN = U(12);
const QUIZ = U(31);
const LEVELS = U(32);
const EXIT = U(33);
const TAG = U(41);

const entry = (sid, aid, score, more) => ({
  id: sid + ':' + aid,
  assessmentId: aid,
  tagId: TAG,
  score,
  date: '2026-10-10',
  type: 'summative',
  note: '',
  created: '2026-10-10T17:00:00.000Z',
  ...more,
});

function seed(quiz) {
  seedClass(CID, {
    students: [
      { id: ADA, firstName: 'Ada', lastName: 'Lovelace' },
      { id: ALAN, firstName: 'Alan', lastName: 'Turing' },
    ],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: TAG, label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [
      { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 13, tagIds: [TAG], date: '2026-10-11', ...quiz },
      { id: EXIT, title: 'Exit Ticket', scoreMode: 'complete', maxPoints: 1, tagIds: [TAG], quizDroppedPoints: 1 },
    ],
    // Ada: 12 of the 12 left, no own total. Alan: a question doesn't count for him alone, 10 of his 11.
    scores: { [ADA]: [entry(ADA, QUIZ, 12)], [ALAN]: [entry(ALAN, QUIZ, 10, { outOf: 11 })] },
  });
}
const piece = () => getAssessments(CID).find(a => a.id === QUIZ);

afterEach(() => clearClass(CID));

describe('the class bundle’s two keys on a quiz piece', () => {
  const gb = { students: [{ enrollment_id: ADA }, { enrollment_id: ALAN }] };

  it('the dropped points, and the students with an answer still to assess by their place in the roster', () => {
    expect(QuizPiece.fromBundle(gb, { quiz_dropped_points: 1, quiz_assessing: [1] })).toEqual({
      quizDroppedPoints: 1,
      quizAssessing: [ALAN],
    });
  });

  it('a piece with neither, or a bundle from before 2026120507, keeps the shape it had', () => {
    expect(QuizPiece.fromBundle(gb, {})).toEqual({});
    expect(QuizPiece.fromBundle(gb, { quiz_dropped_points: null, quiz_assessing: null })).toEqual({});
    // A place past the roster names nobody.
    expect(QuizPiece.fromBundle(gb, { quiz_assessing: [5] })).toEqual({});
  });

  it('a class loaded from the bundle keeps them on the piece', () => {
    seed();
    _bundleToCache(CID, {
      gradebook: {
        course: { id: CID },
        students: [
          { enrollment_id: ADA, student_id: U(21), first_name: 'Ada', last_name: 'Lovelace', roster_position: 1 },
          { enrollment_id: ALAN, student_id: U(22), first_name: 'Alan', last_name: 'Turing', roster_position: 2 },
        ],
        assessments: [
          {
            id: QUIZ,
            title: 'Quiz',
            score_mode: 'points',
            max_points: 13,
            quiz_dropped_points: 1,
            quiz_assessing: [0],
          },
          { id: LEVELS, title: 'Lab', score_mode: 'proficiency', max_points: null },
        ],
        categories: [],
        score_rows: [],
      },
    });
    const [quiz, lab] = getAssessments(CID);
    expect(quiz).toMatchObject({ maxPoints: 13, quizDroppedPoints: 1, quizAssessing: [ADA] });
    expect(pieceTotal(quiz)).toBe(12);
    expect('quizDroppedPoints' in lab || 'quizAssessing' in lab).toBe(false);
  });
});

describe('the piece’s total for everyone, in calc.js', () => {
  it('a 13-point quiz with a 1-point question dropped is out of 12 for everyone; maxPoints stays 13', () => {
    seed({ quizDroppedPoints: 1 });
    expect(piece().maxPoints).toBe(13);
    expect(pieceTotal(piece())).toBe(12);
    // Ada has no own total: the piece's 12. Alan keeps his own 11.
    expect(pointsPossibleFor(CID, ADA, piece())).toBe(12);
    expect(pointsPossibleFor(CID, ALAN, piece())).toBe(11);
    expect(studentPointsReading(CID, ADA, piece(), 12).text).toBe('12 / 12 · 100%');
    expect(assessmentCellValue(CID, ADA, piece())).toMatchObject({ kind: 'points', value: 12, level: 4, outOf: null });
    expect(classSpreadFigureText(CID, piece(), { median: 11, points: true }, 'median')).toBe('11/12');
  });

  it('with nothing dropped, the Out of; Complete/Incomplete is always 1; a drop of the whole total is ignored', () => {
    seed();
    expect(pieceTotal(piece())).toBe(13);
    expect(studentPointsReading(CID, ADA, piece(), 12).text).toBe('12 / 13 · 92%');
    expect(pieceTotal(getAssessments(CID).find(a => a.id === EXIT))).toBe(1);
    expect(pieceTotal({ scoreMode: 'points', maxPoints: 2, quizDroppedPoints: 2 })).toBe(2);
    expect(pieceTotal(null)).toBe(0);
  });
});

describe('the Gradebook reads the piece’s total for everyone with no quiz loaded', () => {
  afterEach(() => unmount());

  it('its column says Out of 12 and / 12, and its cells 12 out of 12 and Alan’s own 10 out of 11', () => {
    const doc = mount(() => seed({ quizDroppedPoints: 1 }), { course: CID });
    expect(doc.body.textContent).toContain('Oct 11 · Out of 12');
    expect(doc.body.textContent).not.toContain('Out of 13');
    const label = sid =>
      doc.querySelector('td[data-sid="' + sid + '"][data-aid="' + QUIZ + '"]').getAttribute('aria-label');
    expect(label(ADA)).toBe('Ada Lovelace, Quiz: 12 out of 12');
    expect(label(ALAN)).toBe('Alan Turing, Quiz: 10 out of 11');
    showCompetencies();
    expect(document.querySelector('.gb-grid-colheads-row1').textContent).toContain('Quiz' + 'Oct 11' + '/ 12');
  });
});

describe('Return leaves out and names the students the bundle says have an answer still to assess', () => {
  const HELD = { student_page_enabled: true, return_grades: 'on_return' };
  let realOn = null;
  afterEach(() => {
    if (realOn) BuildFlags.on = realOn;
    realOn = null;
  });
  function drafts() {
    seedClass(CID, {
      students: [
        { id: ADA, firstName: 'Ada', lastName: 'Lovelace' },
        { id: ALAN, firstName: 'Alan', lastName: 'Turing' },
      ],
      assessments: [{ id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 13, quizAssessing: [ALAN] }],
      courseConfigs: HELD,
    });
    Grader.setPoints(CID, ADA, QUIZ, 12);
    Grader.setPoints(CID, ALAN, QUIZ, 9);
    expect(GradeState.draftsIn(CID, QUIZ, [ADA, ALAN])).toEqual([ADA, ALAN]);
  }

  it('with the quiz switches on and no quiz read on this page: Ada is returned, Alan is named', () => {
    realOn = BuildFlags.on;
    BuildFlags.on = name => name === 'quizzes' || name === 'quizCard' || realOn(name);
    drafts();
    expect(GraderWork.draftsIn(CID, QUIZ, [ADA, ALAN])).toEqual([ADA]);
    expect(QuizPiece.leftOut(CID, QUIZ, [ADA, ALAN])).toBe(' Not returned: Alan, with an answer still to assess.');
  });

  it('with the switches off, every draft is returned as before', () => {
    // quizCard is turned off here, not left to its default, which turns on with G8.
    realOn = BuildFlags.on;
    BuildFlags.on = name => name !== 'quizCard' && realOn(name);
    drafts();
    expect(GraderWork.draftsIn(CID, QUIZ, [ADA, ALAN])).toEqual([ADA, ALAN]);
    expect(QuizPiece.leftOut(CID, QUIZ, [ADA, ALAN])).toBe('');
  });
});
