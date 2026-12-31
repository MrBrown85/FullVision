/**
 * A made-up class with quizzes, as tests/fixtures/old-answers/ holds one. tests/helpers/kept-quiz-door.js opens it.
 */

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

/* ── What the class comes to ── */

export const paper = value => (typeof value === 'number' ? Number(value.toPrecision(11)) : (value ?? null));

export function withMarking(told, own, marked) {
  const rows = told.students.map(([student]) => {
    const kept = marked(student).map(([number, { earned, possible }]) => `try ${number}: ${earned} / ${possible}`);
    return [student, { ...own(student), ...(kept.length && { kept: kept.join() }) }];
  });
  return byKey(rows.filter(([, row]) => Object.keys(row).length));
}
