/**
 * A made-up class written out in tests/fixtures/old-answers/made-up-classes.json, put where today's data layer keeps a
 * class (shared/) or in the new one (data-api/, layer/), so the same class can be asked of both. A mark is written short:
 * "3+", 7.5 (points), true (Complete), "Missing", ["Late", "3+"], { "row": "2-" } for a level on each row, or
 * { "points": 7, "outOf": 9 } where the student has a total of their own, or { "reading": { "start": [120, 4] } } for words
 * right and errors. A student's `leftover` is points left by work since deleted.
 */
import { vi } from 'vitest';
import { demoServer } from '../../layer/demo/server.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { openClassList } from '../../layer/class-list.ts';
import { progressIdOf } from '../../layer/progress.ts';

/** The day every class is read on. */
export const TODAY = '2026-12-15';
export function onThatDay() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
}

const STATUSES = { Missing: ['NS', 'missing'], Excused: ['EXC', 'excused'], Late: ['LATE', 'late'] };
const LEVEL = /^([1-4])([+-]?)$/;
const levelIn = text => {
  const [, level, sign] = LEVEL.exec(text);
  return { level: Number(level), sign: { '+': 1, '-': -1 }[sign] ?? 0 };
};
const rubricOf = (made, piece) => made.rubrics?.find(({ id }) => id === piece.rubric);
const keysOf = (made, piece) => rubricOf(made, piece)?.rows.map(({ id }) => id) ?? piece.competencies ?? [];

/** A mark in full: its status, and the points, the Complete or the levels in it. */
function markIn(made, piece, short) {
  const [status, put] = Array.isArray(short) ? short : short in STATUSES ? [short, null] : [null, short];
  const mark = { status, points: null, outOf: null, complete: null, reading: {}, levels: [] };
  if (put === null) return mark;
  if (typeof put === 'boolean') return { ...mark, complete: put };
  if (typeof put === 'number') return { ...mark, points: put };
  if (typeof put === 'object' && ('points' in put || 'reading' in put)) return { ...mark, ...put };
  const keys = keysOf(made, piece);
  const each = typeof put === 'string' ? (keys.length ? keys : ['']).map(key => [key, put]) : Object.entries(put);
  return { ...mark, levels: each.map(([key, text]) => ({ key, ...levelIn(text) })) };
}

const marksOf = made =>
  made.students.flatMap(({ id: student, marks }) =>
    Object.entries(marks).map(([work, short]) => {
      const piece = made.work.find(({ id }) => id === work);
      return { student, piece, ...markIn(made, piece, short) };
    }),
  );
const levelsSet = made =>
  made.students.flatMap(({ id: student, set = {} }) =>
    Object.entries(set).map(([competency, level]) => ({ student, competency, level, day: '2026-10-20' })),
  );

/* ── Where today's data layer keeps it ── */

const MODES = { levels: 'proficiency', points: 'points', complete: 'complete', reading: 'dibels' };
const PERIODS = { start: 'boy', middle: 'moy', end: 'eoy' };
/** Work with no date counts from the day it was marked. */
const MARKED = '2026-10-20';

/** Points and a Complete are kept under each competency the work is on, and a level under its own row. */
function entriesOf({ piece, points, outOf, complete, levels }) {
  const entry = (tagId, score, more) => ({
    ...{ id: `${piece.id}-${tagId}`, assessmentId: piece.id, tagId, score, mod: 0, date: piece.date || MARKED },
    ...{ type: 'summative', note: '', ...more },
  });
  const score = points ?? (complete === null ? null : Number(complete));
  if (score === null) return levels.map(({ key, level, sign }) => entry(key || UNLINKED_TAG_ID, level, { mod: sign }));
  const ids = piece.competencies?.length ? piece.competencies : [UNLINKED_TAG_ID];
  return ids.map(id => entry(id, score, outOf && { outOf }));
}

const todaysPiece = piece => ({
  ...{ id: piece.id, title: piece.title ?? piece.id, date: piece.date, isDraft: Boolean(piece.isDraft) },
  ...{ scoreMode: MODES[piece.scoring], weight: piece.factor ?? 1, type: 'summative' },
  ...{ tagIds: piece.competencies ?? [], categoryId: piece.category ?? null, rubricId: piece.rubric },
  created_at: `2026-09-01T09:${String(piece.made).padStart(2, '0')}:00.000Z`,
  ...(piece.scoring !== 'levels' && { maxPoints: piece.outOf ?? 1 }),
});

const todaysRubric = ({ id, name, rows }) => ({
  ...{ id, name, tagIds: [] },
  criteria: rows.map(({ id: row, name: called, competencies, weight = 1 }) => ({
    ...{ id: row, name: called, tagIds: competencies, weight, levels: {} },
  })),
});

const todaysMap = ({ courses, folders = [], competencies }) => ({
  ...{ _customized: true, _version: 1, subjects: courses.map(id => ({ id, name: id })) },
  competencyGroups: folders.map(({ id, name, isOne = true }, sortOrder) => ({
    id,
    name,
    sortOrder,
    countsAsOne: isOne,
  })),
  sections: competencies.map(({ id, name, folder, course = courses[0] }) => ({
    ...{ id, name, subject: course, groupId: folder },
    tags: [{ id, code: id, label: name }],
  })),
});

const LEFTOVER = { id: 'gone', date: '2026-10-01' };
function todaysMarks(made) {
  const [scores, statuses, overrides, dibels] = [{}, {}, {}, {}];
  for (const { id, leftover } of made.students)
    if (leftover)
      scores[id] = entriesOf({ piece: { ...LEFTOVER, competencies: [made.competencies[0].id] }, points: leftover });
  for (const { student, piece, status, reading, ...mark } of marksOf(made)) {
    const read = Object.entries(reading).map(([when, [orfWrc, orfErrors]]) => [PERIODS[when], { orfWrc, orfErrors }]);
    if (read.length) dibels[`${student}:${piece.id}`] = Object.fromEntries(read);
    (scores[student] ??= []).push(...entriesOf({ piece, ...mark }));
    if (status) statuses[`${student}:${piece.id}`] = STATUSES[status][0];
  }
  for (const { student, competency, level, day } of levelsSet(made))
    (overrides[student] ??= {})[competency] = { level, reason: 'Seen in class.', date: day };
  return { scores, statuses, overrides, dibels };
}

const termsOf = made =>
  (made.terms ?? []).map(({ number, starts, ends }) => ({
    ...{ ordinal: number, label: `Term ${number}`, starts_on: starts, ends_on: ends },
  }));

/** Puts the class in shared/'s own memory, as if it had been loaded. `classId` is new each time: nothing is left over. */
export function openToday(classId, made) {
  const fields = {
    students: made.students.map(({ id, firstName, lastName, preferred = '' }) => ({
      ...{ id, firstName, lastName, preferred, designations: [] },
    })),
    categories: (made.categories ?? []).map(({ id, name, weight, counting = 'points' }, displayOrder) => ({
      ...{ id, name, weight, calcMode: counting, displayOrder },
    })),
    assessments: made.work.map(todaysPiece),
    rubrics: (made.rubrics ?? []).map(todaysRubric),
    learningMaps: todaysMap(made),
    ...todaysMarks(made),
    courseConfigs: {
      ...{ calcMethod: made.method, foldersCountAsOne: made.foldersAsOne ?? true, gradingScale: made.scale },
      ...{ coursesCountEqually: Boolean(made.coursesEqual), roundPercent: Boolean(made.isWholePercent) },
      reportingTerms: termsOf(made),
    },
    ...{ goals: {}, observations: {}, termRatings: {} },
  };
  for (const [field, put] of Object.entries(fields)) _cache[field][classId] = structuredClone(put);
  COURSES[classId] = { id: classId, name: made.name, gradingSystem: made.style, gradeLevel: '9' };
  setActiveCourse(classId);
  setActiveTerm(classId, made.termShown ?? null);
  clearProfCache();
  return classId;
}

/* ── Where the new one does ── */

const thing = (kind, id, fields) => ({ thing: kind, id, fields });
const inOrder = (kind, rows, fieldsOf) =>
  rows.map((row, position) => thing(kind, row.id, { ...fieldsOf(row), position }));

function thingsOf(classId, made) {
  return [
    thing('class', classId, {
      ...{ name: made.name, grade: '9', timeZone: 'America/Vancouver', courses: made.courses, terms: made.terms ?? [] },
      ...{ gradingStyle: made.style, method: made.method, scale: made.scale ?? null },
      ...{ foldersAsOne: made.foldersAsOne ?? true, coursesEqual: Boolean(made.coursesEqual) },
      roundPercent: Boolean(made.isWholePercent),
    }),
    ...inOrder('category', made.categories ?? [], ({ name, weight, counting = 'points' }) => ({
      name,
      weight,
      counting,
    })),
    ...made.courses.map((id, position) => thing('course', id, { name: id, position })),
    ...inOrder('folder', made.folders ?? [], ({ name, isOne = true }) => ({ name, isOne })),
    ...inOrder('competency', made.competencies, ({ id, name, folder = null, course = made.courses[0] }) => ({
      ...{ name, code: id, heading: name, course, folder },
    })),
    ...inOrder('rubric', made.rubrics ?? [], ({ name }) => ({ name, style: 'standard', competencies: [] })),
    ...(made.rubrics ?? []).flatMap(({ id: rubric, rows }) =>
      inOrder('criterion', rows, ({ name, competencies, weight = 1 }) => ({ rubric, name, competencies, weight })),
    ),
    ...made.students.map(({ id, firstName, lastName, preferred = '' }) =>
      thing('person', `${id}-person`, { firstName, lastName, preferred }),
    ),
    ...inOrder('student', made.students, ({ id }) => ({ person: `${id}-person`, designations: [] })),
    ...inOrder('assessment', made.work, piece => ({
      ...{ title: piece.title ?? piece.id, assigned: piece.date, isDraft: Boolean(piece.isDraft), way: 'alone' },
      ...{ scoring: piece.scoring, outOf: piece.outOf ?? null, factor: piece.factor ?? 1 },
      ...{ rubric: piece.rubric ?? null, competencies: piece.competencies ?? [], category: piece.category ?? null },
    })).map((row, at) => ({ ...row, madeAt: `2026-09-01T09:${String(made.work[at].made).padStart(2, '0')}:00.000Z` })),
    ...levelsSet(made).map(({ student, competency, level, day }) =>
      thing('progress', progressIdOf({ student, competency }), {
        ...{ student, competency, level: { level, reason: 'Seen in class.', at: day } },
      }),
    ),
  ];
}

function partsOf(made, { piece, status, points, outOf, complete, reading, levels }) {
  const kind = rubricOf(made, piece) ? 'criterion' : 'competency';
  return [
    ...(status ? [{ part: 'status', put: STATUSES[status][1] }] : []),
    ...(points === null ? [] : [{ part: 'score', put: { points, outOf } }]),
    ...(complete === null ? [] : [{ part: 'score', put: { complete } }]),
    ...Object.entries(reading).map(([period, words]) => ({ part: 'reading', period, put: [...words, null, null] })),
    ...levels.map(({ key, ...put }) => ({ part: 'level', ...(key && { [kind]: key }), put })),
  ];
}

/** Signs a teacher in to the new data layer, on the server Demo Mode has, with this class and no other. `parts` is
 * data-api/parts.ts. */
export async function openOnDoor(classId, made, { putTogether, openFor }) {
  const marks = marksOf(made).map(mark => ({ student: mark.student, work: mark.piece.id, parts: partsOf(made, mark) }));
  const server = demoServer({
    now: () => Date.now(),
    classIds: () => [classId],
    classOf: id => (id === classId ? { things: thingsOf(classId, made), marks } : undefined),
    isOwn: () => false,
  });
  const store = memoryStore('kept');
  const nothing = async () => undefined;
  const door = { put: nothing, get: nothing, arrived: async () => [] };
  const parts = putTogether({ teacher: 'teacher', server, store, door, changed: () => undefined });
  const classes = await openClassList({ teacher: 'teacher', server, store, changes: parts.changes });
  await classes.refresh();
  await parts.changes.open(classId);
  await parts.changes.send([classId]);
  openFor({ ...parts, classes });
  return classId;
}
