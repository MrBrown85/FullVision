/**
 * One class seen from both sides: what its teacher's screens and report say of the grades a student was given
 * (layer/grades/), and what that student's page says of them. The page is sent as the server sends it
 * (layer/student-page/) and worked out by the code the student-submit function, the page and Preview share.
 */
import { demoServer } from '../../layer/demo/server.ts';
import { givenOn } from '../../layer/grades/cell.ts';
import { gradesOf } from '../../layer/grades/for-class.ts';
import { levelsByWork, monthChange } from '../../layer/grades/over-time.ts';
import { gradeOn, groupShown, overallForStudents } from '../../layer/grades/overall.ts';
import { levelRead } from '../../layer/grades/scale.ts';
import { classWord, forStudents, levelText, pointsText, stepName } from '../../layer/grades/words.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { progressIdOf } from '../../layer/progress.ts';
import { pageReply } from '../../layer/student-page/page.ts';
import { putTogether } from '../../data-api/parts.ts';
import { pageResults } from '../../supabase/functions/student-submit/results.ts';

/** The layer with one class open: `held` is what the server has of it. */
export async function openClass(classId, held) {
  const server = demoServer({
    now: () => Date.now(),
    classIds: () => [classId],
    classOf: id => (id === classId ? held : undefined),
    isOwn: () => false,
  });
  const door = { put: async () => {}, arrived: async () => [], get: async () => new Blob([]) };
  const parts = putTogether({ teacher: 'demo', server, store: memoryStore('dev'), door, changed: () => {} });
  await parts.changes.open(classId);
  await parts.changes.send([classId]);
  return parts;
}

/* ── The teacher's side ── */

function resultOf(grades, student, piece) {
  const { of } = grades;
  const cell = givenOn(grades, student, piece);
  if (cell.kind === 'complete') return ['Complete', null];
  if (cell.kind === 'incomplete') return ['Incomplete', null];
  if (cell.kind === 'points')
    return [`${pointsText(cell.points)} / ${pointsText(cell.outOf ?? piece.outOf)}`, cell.level];
  if (cell.kind === 'level') return [forStudents.mark(of, cell.value, cell.percent), levelRead(cell.value)];
  return ['', null];
}

/** On work whose day has come, as the student's page lists it. `shown`: their page, which leaves work they are to revise, or
    that has no result, out of the pieces it names under a competency, and still counts its grade. */
export function teachers(parts, classId, student, shown) {
  const isNamed = id => shown.work.some(each => each.id === id && each.kind === 'back' && each.result.text);
  const all = gradesOf(parts, classId, { which: 'returned', until: null });
  const grades = all.as({}, { work: all.of.work.filter(({ date }) => date <= all.of.today) });
  const { of } = grades;
  const isLetter = of.style === 'letter';
  const { letter, percent } = grades.course(student);
  const month = monthChange(grades, student);
  return {
    overall: overallForStudents(grades, student),
    letter: of.style === 'proficiency' || percent === null ? null : [letter, `${percent}%`],
    month: month && month.dir ? { dir: month.dir, from: month.from } : null,
    categories: (of.style === 'proficiency' ? [] : of.categories).flatMap(({ id, counting }) => {
      const work = grades.work.filter(({ category }) => category === id);
      const grade = gradeOn(grades, student, work, counting);
      const percent = grade.percent === null ? null : grades.shown(grade.percent);
      return percent === null ? [] : [[id, `${grades.letter(percent)} ${percent}%`, groupShown(grades, grade).level]];
    }),
    competencies: Object.fromEntries(
      of.competencies.map(({ id }) => {
        const value = grades.competency(student, id);
        const text = value > 0 ? (isLetter ? levelText(of, value) : classWord(of, value)) : '';
        const on = levelsByWork(grades, student, id)
          .filter(({ work }) => isNamed(work))
          .map(({ work, value: each }) => [work, isLetter ? levelText(of, each) : stepName(each)]);
        return [id, { text, level: value > 0 ? levelRead(value) : 0, on: on.sort() }];
      }),
    ),
    work: Object.fromEntries(
      grades.work.flatMap(piece => {
        const [text, level] = resultOf(grades, student, piece);
        const isMissing = grades.mark(student, piece).status === 'missing';
        return text && !isMissing ? [[piece.id, [text, level]]] : [];
      }),
    ),
  };
}

/* ── The student's ── */

/** A page as it is drawn, in the shape above. `work`: each piece with its result. */
export function shownOn({ learning, work }) {
  return {
    overall: { text: learning.overall.text, level: learning.overall.level },
    letter: learning.overall.letter && [learning.overall.letter.grade, learning.overall.letter.pct],
    month: learning.trend && { ...learning.trend },
    categories: learning.categories.map(({ id, text, level }) => [id, text, level]),
    competencies: Object.fromEntries(
      learning.groups
        .flatMap(({ skills }) => skills)
        .map(({ id, text, level, pieces }) => [
          id,
          { text, level, on: pieces.map(each => [each.id, each.text]).sort() },
        ]),
    ),
    work: Object.fromEntries(
      work.filter(({ result }) => result.text).map(({ id, result }) => [id, [result.text, result.level ?? null]]),
    ),
  };
}

/** What the student-submit function answers a phone, worked out on the server. */
export function answered(math, parts, classId, student) {
  const { pieces, learning } = pageResults(math, pageReply(parts, { classId, student }));
  return { learning, work: Object.entries(pieces).map(([id, piece]) => ({ id, ...piece })) };
}

/* ── A made-up class (odd-graded-class.js), as the server holds it ── */

const row = (thing, id, { madeAt, ...fields }) => ({ thing, id, fields, ...(madeAt && { madeAt }) });

export function heldOf(classId, roster, { settings: s, pieces, scale, marks, set }, { hidden = [], teams = {} } = {}) {
  const named = (thing, all) =>
    all.map(({ id, ...fields }, position) => row(thing, id, { name: id, position, ...fields }));
  const own = {
    ...{ name: 'Odd', grade: '9', timeZone: 'America/Vancouver', gradingStyle: s.style, method: s.method },
    ...{ decay: s.decay, recentLimit: s.recentLimit, typeWeights: s.typeWeights, roundPercent: s.isWholePercent },
    ...{ foldersAsOne: s.foldersAsOne, coursesEqual: s.coursesEqual, scale, levelOrder: 'desc' },
    terms: s.terms.map(({ number, starts, ends }) => ({ number, name: `Report ${number}`, starts, ends })),
    ...{ studentPage: true, returns: 'on_return', showOverall: true },
  };
  const rubrics = pieces.flatMap(({ id, rubric }) =>
    rubric
      ? [
          row('rubric', `r-${id}`, { name: id, style: 'standard', competencies: rubric.competencies, position: 0 }),
          ...rubric.rows.map(({ key, weight, points, competencies }, position) =>
            row('criterion', key, {
              ...{ rubric: `r-${id}`, name: key, weight, competencies, position },
              points: Object.fromEntries(points.map((worth, at) => [at + 1, worth])),
            }),
          ),
        ]
      : [],
  );
  const work = pieces.flatMap((piece, position) => {
    const { id, date, isDraft, scoring, outOf, dropped, factor, category, competencies, rubric, made } = piece;
    const fields = {
      ...{ title: id, assigned: date, isDraft, scoring, factor, category, competencies, position },
      ...{
        outOf: scoring === 'points' ? outOf : null,
        rubric: rubric && `r-${id}`,
        madeAt: new Date(made).toISOString(),
      },
      ...(dropped && { quiz: { tries: 1 } }),
      ...teams[id],
    };
    const question = { work: id, kind: 'short', prompt: 'Why?', points: dropped, forEveryone: 'dropped', position: 0 };
    return [row('assessment', id, fields), ...(dropped ? [row('question', `q-${id}`, question)] : [])];
  });
  const levels = Object.entries(set).map(([key, { level, day }]) => {
    const [student, competency] = key.split('/');
    const at = day && `${day}T20:00:00.000Z`;
    return row('progress', progressIdOf({ student, competency }), {
      student,
      competency,
      level: { level, reason: 'x', at },
    });
  });
  return {
    things: [
      row('class', classId, own),
      ...named('category', s.categories),
      ...named(
        'course',
        ['c1', 'c2'].map(id => ({ id })),
      ),
      ...named('folder', s.folders),
      ...named('competency', s.competencies),
      ...roster.flatMap((id, position) => [
        row('person', `${id}-person`, { firstName: id, lastName: 'L' }),
        row('student', id, { person: `${id}-person`, position, showOverall: hidden.includes(id) ? false : null }),
      ]),
      ...rubrics,
      ...work,
      ...levels,
    ],
    marks: Object.entries(marks).map(([key, { parts, returned }]) => {
      const [student, id] = key.split('/');
      return {
        ...{ student, work: id, parts: Object.values(parts) },
        ...(returned.given?.length && { returned: { ...returned, returnedAt: '2026-12-12T20:00:00.000Z' } }),
      };
    }),
  };
}
