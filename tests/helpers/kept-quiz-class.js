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

/* ── What the class comes to ── */

export const paper = value => (typeof value === 'number' ? Number(value.toPrecision(11)) : (value ?? null));

export function withMarking(told, own, marked) {
  const rows = told.students.map(([student]) => {
    const kept = marked(student).map(([number, { earned, possible }]) => `try ${number}: ${earned} / ${possible}`);
    return [student, { ...own(student), ...(kept.length && { kept: kept.join() }) }];
  });
  return byKey(rows.filter(([, row]) => Object.keys(row).length));
}
