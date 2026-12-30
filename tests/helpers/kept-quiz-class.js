/**
 * A made-up class with quizzes, as tests/fixtures/old-answers/ holds one, put in the data layer of today. A mark, a try
 * and a question are written there so that tests/helpers/kept-quiz-door.js can tell the new layer of the same class.
 */
import { clearClass, seedClass } from './pin-save-paths.js';
import { getQuiz, quizDefaults } from '../../shared/data-quizzes.ts';
import { QuizPiece } from '../../shared/quiz-piece.ts';

export const CID = 'kept-quizzes';
/** Where a class is kept that is one of several. */
export const idOf = told => told.id ?? CID;
export const MODES = { levels: 'proficiency', points: 'points', complete: 'complete' };
export const STATUSES = { missing: 'NS', excused: 'EXC', late: 'LATE' };
const SIGNS = { '+': 1, '-': -1 };

/** "3+" as a level and a sign, and back. */
export const levelFrom = text => ({ level: Number(text[0]), sign: SIGNS[text[1]] ?? 0 });
export const levelText = (level, sign) => `${level}${sign > 0 ? '+' : sign < 0 ? '-' : ''}`;

const byKey = rows => Object.fromEntries(rows);

function entriesOf(piece, mark) {
  const row = { assessmentId: piece.id, date: piece.date, type: 'summative' };
  if (mark.points !== undefined)
    return piece.competencies.map(tagId => ({
      ...{ ...row, tagId, score: mark.points },
      ...(mark.outOf && { outOf: mark.outOf }),
    }));
  return Object.entries(mark.levels ?? {}).map(([tagId, text]) => {
    const { level, sign } = levelFrom(text);
    return { ...row, tagId, score: level, mod: sign };
  });
}

const pieceOf = (told, { id, title, date, scoring, outOf, competencies, quiz }) => ({
  ...{ id, title, date, type: 'summative', isDraft: false, tagIds: competencies, scoreMode: MODES[scoring] },
  ...(outOf && { maxPoints: outOf }),
  ...(quiz && {
    quizLater: byKey(told.marks.filter(m => m.work === id && m.later).map(m => [m.student, m.later])),
  }),
});

const questionOf = ({ id, kind, prompt, choices, isMultiple, points, competency, body }) => ({
  ...{ id, kind, prompt, points, choices: choices ?? null, multiple: isMultiple ?? false },
  ...{ tag_id: competency, body: body ?? null, passage_id: null },
});

/** The order a student saw the questions in: never the teacher's own. */
export const askedIn = (told, work) =>
  told.work
    .find(({ id }) => id === work)
    .questions.map(({ id }) => id)
    .reverse();

/** A try as the student sent it, with what the teacher has done to its answers. */
export function tryOf({ id, number, answers, reviews = {}, fixes = {} }, asked) {
  const at = `2026-11-1${number}T18:00:00.000Z`;
  return {
    ...{ attempt_id: id, try: number, started_at: at, sent_at: at, reopened_at: null, marked: null, marked_at: null },
    question_order: { questions: asked, choices: {} },
    answers: Object.entries(answers).map(([question, [answer, points = null, level = null, note = null]]) => ({
      ...{ question_id: question, answer, given_points: points, given_level: level, note },
    })),
    reviews: Object.entries(reviews).map(([question, [reason, points = null]]) => ({
      ...{ question_id: question, reason, points, note: null, note_only_me: false },
    })),
    fixes: Object.entries(fixes).map(([question, [answer, why = null]]) => ({ question_id: question, answer, why })),
  };
}

function triesOn(told, work) {
  const asked = askedIn(told, work);
  const mine = student => told.tries.filter(each => each.work === work && each.student === student);
  return byKey(
    told.students.map(([student]) => {
      const { isAnswering, isReopened } = told.marks.find(m => m.work === work && m.student === student) ?? {};
      const open = (isAnswering || isReopened) && { try: 9, started: !!isAnswering, reopened: !!isReopened };
      // The server gives them in no promised order.
      return [
        student,
        {
          tries: mine(student)
            .map(sent => tryOf(sent, asked))
            .reverse(),
          ...(open && { open }),
        },
      ];
    }),
  );
}

function keepQuizzes(told) {
  const cid = idOf(told);
  const quizzes = told.work.filter(({ quiz }) => quiz);
  const questions = quizzes.flatMap(each => each.questions);
  const put = (name, value) => localStorage.setItem(`gb-${name}-${cid}`, JSON.stringify(value));
  const stored = ({ id, quiz, questions: asked }) => [
    id,
    { quiz: { ...quizDefaults(), ...quiz, updated_at: null }, passages: [], questions: asked.map(questionOf) },
  ];
  put('quizzes', { quizzes: byKey(quizzes.map(stored)) });
  put('quiz-keys', byKey(questions.map(q => [q.id, { tolerance: null, why: null, ...q.key }])));
  put(
    'quiz-extras',
    byKey(questions.map(q => [q.id, { for_everyone: q.forEveryone ?? null, accepted: q.accepted ?? null }])),
  );
  put('quiz-tries', byKey(quizzes.map(({ id }) => [id, triesOn(told, id)])));
  for (const { id } of quizzes) QuizPiece.keepDropped(cid, id, getQuiz(cid, id));
}

/** Opens the class in Demo Mode, which keeps every quiz save on the device. */
export function openToday(told) {
  localStorage.clear();
  putToday(told);
}

/** Puts it beside the classes that are there. */
export function putToday(told) {
  const cid = idOf(told);
  clearClass(cid);
  window.isDemoMode = () => true;
  seedClass(cid, {
    students: told.students.map(([id, firstName, lastName]) => ({ id, firstName, lastName })),
    learningMaps: {
      ...{ subjects: [], _customized: true, _version: 1, _flatVersion: 2 },
      sections: told.competencies.map(([id, name]) => ({
        ...{ id: `in-${id}`, name, tags: [{ id, label: name, text: '' }] },
      })),
    },
    assessments: told.work.map(each => pieceOf(told, each)),
    scores: byKey(
      told.students.map(([student]) => [
        student,
        told.marks
          .filter(m => m.student === student)
          .flatMap(m =>
            entriesOf(
              told.work.find(({ id }) => id === m.work),
              m,
            ),
          ),
      ]),
    ),
    statuses: byKey(told.marks.filter(m => m.status).map(m => [`${m.student}:${m.work}`, STATUSES[m.status]])),
    courseConfigs: {
      ...{ student_page_enabled: true, return_grades: told.returns },
      ...(told.scale && { gradingScale: told.scale }),
    },
  });
  COURSES[cid].gradingSystem = told.style;
  keepQuizzes(told);
  clearProfCache();
}

/* ── What the class comes to ── */

export const paper = value => (typeof value === 'number' ? Number(value.toPrecision(11)) : (value ?? null));

/** What each student has on a quiz: their levels or score, and what Confirm kept of how their try was marked. */
export function marksToday(told, { id, scoring }) {
  const sent = globalThis.QuizTries.get(CID, id).students;
  const own = student => {
    const entries = (getScores(CID)[student] ?? []).filter(each => each.assessmentId === id);
    // A 0 on a competency is no level: an Undo leaves one.
    if (scoring === 'levels')
      return byKey(entries.filter(e => e.score > 0).map(e => [e.tagId, levelText(e.score, e.mod)]));
    const points = getPointsScore(CID, student, id);
    return points === null ? {} : { points, ...(entries[0].outOf && { outOf: entries[0].outOf }) };
  };
  return withMarking(told, own, student =>
    sent
      .find(each => each.enrollment_id === student)
      .tries.filter(each => each.marked)
      .map(t => [t.try, t.marked]),
  );
}

export function withMarking(told, own, marked) {
  const rows = told.students.map(([student]) => {
    const kept = marked(student).map(([number, { earned, possible }]) => `try ${number}: ${earned} / ${possible}`);
    return [student, { ...own(student), ...(kept.length && { kept: kept.join() }) }];
  });
  return byKey(rows.filter(([, row]) => Object.keys(row).length));
}

/** Each student's overall grade in words, their course level, percent and letter, their overall and each competency. */
export function gradesToday(told) {
  clearProfCache();
  return byKey(
    told.students.map(([student]) => {
      const { Q: level, R: percent, S: letter } = getCourseLetterData(CID, student);
      const competencies = told.competencies.map(([id]) => getTagProficiency(CID, student, id));
      const figures = [level, percent, letter, getOverallProficiency(CID, student), ...competencies];
      return [student, [studentGradeSummary(CID, student).text, ...figures.map(paper)]];
    }),
  );
}

/** A student sends another try. */
export function sendTryToday(sent) {
  const name = `gb-quiz-tries-${CID}`;
  const all = JSON.parse(localStorage.getItem(name));
  all[sent.work][sent.student].tries.push(tryOf(sent, Object.keys(sent.answers)));
  localStorage.setItem(name, JSON.stringify(all));
}

/** The answers counted as right beside a question's own, as they are kept. */
export const acceptedToday = question =>
  JSON.parse(localStorage.getItem(`gb-quiz-extras-${CID}`))[question].accepted ?? [];
