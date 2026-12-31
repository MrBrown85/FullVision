/**
 * The made-up classes in tests/fixtures/old-answers/reported-classes*.json, told to layer/ and read through data-api/. A mark
 * there is [piece, row, score, + or −, what else is written on it].
 * A sample server holds the class, as Demo Mode's does, and it is opened as a teacher's own class is.
 */
import { noteChoice } from '../../data-api/changes.ts';
import { tellClassState } from '../../data-api/classes.ts';
import { layer, openFor, putTogether } from '../../data-api/parts.ts';
import { demoServer } from '../../layer/demo/server.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { progressIdOf } from '../../layer/progress.ts';
import { reportIdOf } from '../../layer/reports.ts';
import { copyOf } from '../../layer/view.ts';
import { partKey } from '../../layer/change.ts';

/** Work with no date counts from the day it was marked. */
const DAY_MARKED = '2026-10-01';

/** Work was made in the order it is listed. */
const madeAt = position => `2026-09-01T00:00:${String(position).padStart(2, '0')}.000Z`;

const SCORING = { proficiency: 'levels', points: 'points', complete: 'complete', dibels: 'reading' };
const STATUS = { NS: 'missing', EXC: 'excused', LATE: 'late' };
const PERIOD = { boy: 'start', moy: 'middle', eoy: 'end' };

/** A new id is a long one: a student's report is known by theirs. */
export const studentOn = id => `00000000-0000-4000-8000-00000000000${'xyz'.indexOf(id)}`;

const thing = (name, id, fields, more) => ({ thing: name, id, fields, ...more });
const inOrder = (rows, make) => rows.map((row, position) => make({ ...row, position }));

function settingsOf({ id, course, config }) {
  return thing('class', id, {
    ...{ name: course.name, block: course.block, grade: course.gradeLevel, gradingStyle: course.gradingSystem },
    ...{ method: config.calcMethod, recentLimit: config.recentScoreLimit, roundPercent: config.roundPercent },
    ...{ foldersAsOne: config.foldersCountAsOne, coursesEqual: config.coursesCountEqually, scale: config.gradingScale },
    ...{ levelOrder: config.levelOrder ?? 'desc', timeZone: 'America/Vancouver' },
    ...{ studentPage: config.student_page_enabled ?? false, returns: config.return_grades ?? 'on_save' },
    terms: config.reportingTerms.map(({ ordinal, label, starts_on: starts, ends_on: ends }) => ({
      ...{ number: ordinal, name: label, starts, ends },
    })),
  });
}

function mapOf({ map, categories }) {
  return [
    ...inOrder(categories, ({ id, name, weight, calcMode, position }) =>
      thing('category', id, { name, weight, counting: calcMode, position }),
    ),
    ...inOrder(map.subjects, ({ id, name, position }) => thing('course', id, { name, position })),
    ...inOrder(map.competencyGroups, ({ id, name, countsAsOne, position }) =>
      thing('folder', id, { name, isOne: countsAsOne, position }),
    ),
    ...inOrder(map.sections, ({ name, subject, groupId, tags: [{ id, label }], position }) =>
      thing('competency', id, { name: label, code: id, heading: name, course: subject, folder: groupId, position }),
    ),
  ];
}

const boxOf =
  criterion =>
  ({ id, level, label, displayOrder }) =>
    thing('checkbox', id, { criterion, level, label, position: displayOrder });

function rubricOf({ id: rubric, name, style = 'standard', scale, criteria }) {
  const levels = scale?.map(({ k, name: own, level, mod }) => ({ k, name: own, level, sign: mod }));
  const rows = inOrder(criteria, ({ id, name: row, levels: words, tagIds, position }) =>
    thing('criterion', id, { rubric, name: row, words, competencies: tagIds, position }),
  );
  const boxes = criteria.flatMap(({ id, checks = [] }) => checks.map(boxOf(id)));
  return [thing('rubric', rubric, { name, style, levels: levels ?? null, competencies: [] }), ...rows, ...boxes];
}

const workOf = ({ work }) =>
  inOrder(work, piece => {
    const { id, title, date, tagIds, categoryId, scoreMode, maxPoints, rubricId, weight, collaboration, position } =
      piece;
    const groups = (piece.pairs ?? piece.groups ?? []).map(all => all.map(studentOn));
    const fields = {
      ...{ title, assigned: date, category: categoryId, scoring: SCORING[scoreMode], outOf: maxPoints },
      ...{ rubric: rubricId, competencies: tagIds, factor: weight, way: collaboration ?? 'alone', groups, position },
    };
    return thing('assessment', id, fields, { madeAt: madeAt(position) });
  });

const peopleOf = ({ students, byHand, basis }) =>
  students.flatMap(({ id, firstName, lastName, preferred, studentNumber }, position) => {
    const student = studentOn(id);
    const levels = Object.entries(byHand[id] ?? {}).map(([section, { level, reason, date }]) => {
      const place = { student, competency: section.replace('s', 't') };
      return thing('progress', progressIdOf(place), { ...place, level: { level, reason, at: date } });
    });
    const reports = Object.entries(basis[id] ?? {}).map(([term, { reportingBasis }]) => {
      const place = { student, report: Number(term.replace('term-', '')) };
      return thing('report', reportIdOf(place), { ...place, basis: reportingBasis });
    });
    const named = { firstName, lastName, preferred, schoolNumber: studentNumber };
    const person = `${student}-person`;
    return [thing('person', person, named), thing('student', student, { person, position }), ...levels, ...reports];
  });

/** What one row of a mark says: a level, with what is written on it. */
function levelParts({ rubricId }, row, { value, modifier, line, beyond }) {
  const on = row === 'overall' ? {} : rubricId ? { criterion: row } : { competency: row };
  return [
    { part: 'level', ...on, put: { level: value, sign: modifier } },
    ...(line ? [{ part: 'line', ...on, put: line }] : []),
    ...(beyond ? [{ part: 'beyond', ...on, put: beyond }] : []),
  ];
}

function partsOf(kept, student, piece) {
  const key = `${student}:${piece.id}`;
  const rows = (kept.marks[student] ?? []).filter(([id]) => id === piece.id);
  const [, , score, , more] = rows[0] ?? [];
  const note = rows.map(([, , , , each]) => each?.note).find(Boolean);
  const status = STATUS[kept.statuses[key]];
  const marked = {
    proficiency: rows.flatMap(([, row, value, modifier, each]) =>
      levelParts(piece, row, { value, modifier, line: each?.critNote, beyond: each?.critBeyond }),
    ),
    points: rows.length ? [{ part: 'score', put: { points: score, outOf: more?.outOf ?? null } }] : [],
    complete: rows.length ? [{ part: 'score', put: { complete: score > 0 } }] : [],
    dibels: Object.entries(kept.readings[key] ?? {}).map(([period, read]) => ({
      ...{ part: 'reading', period: PERIOD[period] },
      put: [read.orfWrc, read.orfErrors, read.mazeCorrect, read.mazeIncorrect],
    })),
  }[piece.scoreMode];
  return [
    ...marked,
    ...(note ? [{ part: 'comment', put: note }] : []),
    ...(status ? [{ part: 'status', put: status }] : []),
    ...(kept.ticks[key] ?? []).map(checkbox => ({ part: 'tick', checkbox, put: true })),
  ];
}

/** The mark a piece went home with before it was changed. */
function givenBefore(piece, { value, tags, criteria }) {
  if (piece.scoreMode === 'points') return [{ part: 'score', put: { points: value, outOf: null } }];
  if (piece.scoreMode === 'complete') return [{ part: 'score', put: { complete: value > 0 } }];
  return Object.entries({ ...tags, ...criteria }).flatMap(([row, level]) => levelParts(piece, row, level));
}

const marksOf = kept =>
  kept.students.flatMap(({ id: student }) =>
    kept.work.flatMap(piece => {
      const parts = partsOf(kept, student, piece);
      const draft = kept.drafts[piece.id]?.[student];
      if (!parts.length && !draft?.returned_copy) return [];
      const asItIs = copyOf({ parts: Object.fromEntries(parts.map(held => [partKey(held), held])), returned: {} });
      const given = !draft ? asItIs : draft.returned_copy && givenBefore(piece, draft.returned_copy);
      const returned = given ? { given, returnedAt: draft?.returned_at ?? '2026-10-20T18:00:00Z' } : undefined;
      return [{ student: studentOn(student), work: piece.id, parts, returned }];
    }),
  );

/** Opens the class on the new layer, and gives its id. */
export async function openOnNewLayer(kept, rubrics) {
  const things = [
    ...[settingsOf(kept), ...mapOf(kept), ...kept.rubrics.flatMap(id => rubricOf(rubrics[id]))],
    ...[...workOf(kept), ...peopleOf(kept)],
  ];
  const sample = structuredClone(JSON.parse(JSON.stringify({ things, marks: marksOf(kept) })));
  const undated = new Set(kept.work.filter(({ date }) => !date).map(({ id }) => id));
  const sent = demoServer({
    now: () => Date.now(),
    classIds: () => [kept.id],
    classOf: id => (id === kept.id ? sample : undefined),
    isOwn: () => false,
  });
  const dayOn = mark => (undated.has(mark.work) ? { ...mark, firstDay: DAY_MARKED } : mark);
  const server = {
    classes: () => sent.classes(),
    async exchange(asked) {
      const answer = await sent.exchange(asked);
      return { ...answer, marks: answer.marks.map(dayOn) };
    },
  };
  const none = async () => [];
  const door = { put: none, get: none, arrived: none };
  const parts = putTogether({ teacher: null, server, store: memoryStore('here'), door, changed: () => undefined });
  openFor({ ...parts, classes: { read: () => [], refresh: none } });
  await layer().changes.open(kept.id);
  await layer().changes.send([kept.id]);
  tellClassState(kept.id, 'here');
  noteChoice();
  return kept.id;
}
