/**
 * A class of tests/fixtures/old-answers/, told as the new layer keeps one and opened for the door (data-api/), with no server
 * and nothing kept on the device. kept-assessment-class.js opens the same class for data-api/.
 */
import { noteChoice } from '../../data-api/changes.ts';
import { layer, openFor, putTogether } from '../../data-api/parts.ts';
import { memoryStore } from '../../layer/memory-store.ts';
import { fieldsFrom } from '../../layer/things.ts';

const nobody = () => Promise.reject(new Error('There is no server here.'));

/** A class's competency is its group of wording, which work names by one of its wordings. */
export const competencyOf = (held, tagId) =>
  held.learningMaps.sections.find(({ tags }) => tags.some(({ id }) => id === tagId))?.id;

const SCORING = { points: 'points', complete: 'complete' };

/** Work as the old app stored it, in the new layer's words. */
export function toldOf(held, piece) {
  const { scoreMode, categoryId = null, moduleId = null, rubricId = null, dueDate = null, tagIds = [] } = piece;
  return {
    title: piece.title,
    description: piece.description ?? '',
    assigned: piece.dateAssigned ?? piece.date,
    due: dueDate,
    category: categoryId,
    unit: moduleId,
    rubric: rubricId,
    competencies: tagIds.map(id => competencyOf(held, id)),
    core: piece.coreCompetencyIds ?? [],
    kind: piece.evidenceType ?? '',
    scoring: SCORING[scoreMode] ?? 'levels',
    outOf: scoreMode === 'points' ? piece.maxPoints : null,
    factor: piece.weight ?? 1,
    showsFactored: Boolean(piece.studentsSeeFactored),
    way: piece.collaboration ?? 'alone', // Pair or Group by the same names
    groups: piece.groups ?? piece.pairs ?? [],
    eachStudent: (piece.eachStudent ?? []).map(id => (rubricId ? id : competencyOf(held, id))),
    copyGroup: piece.copyGroup ?? null,
  };
}

const rowsTold = ({ id: rubric, criteria }, held) =>
  criteria.flatMap(({ id, name, tagIds, levels, checks = [], gradeIndividually }, position) => [
    {
      thing: 'criterion',
      id,
      fields: {
        ...{ rubric, name, position, words: levels, isEach: Boolean(gradeIndividually) },
        competencies: tagIds.map(tag => competencyOf(held, tag)),
      },
    },
    ...checks.map((box, at) => ({
      thing: 'checkbox',
      id: box.id,
      fields: { criterion: id, level: box.level, label: box.label, position: at },
    })),
  ]);

function thingsOf(row, held) {
  const { competencyGroups, sections } = held.learningMaps;
  const terms = (held.courseConfigs?.reportingTerms ?? []).map(term => ({
    ...{ number: term.ordinal, name: term.label, starts: term.starts_on, ends: term.ends_on },
  }));
  const told = (thing, list, fields) =>
    list.map((one, position) => ({ thing, id: one.id, fields: { name: one.name, position, ...fields(one) } }));
  return [
    {
      thing: 'class',
      id: row.id,
      fields: { name: row.name, grade: row.gradeLevel, gradingStyle: row.gradingSystem, terms, returns: null },
    },
    ...told('category', held.categories, ({ weight }) => ({ weight })),
    ...told('unit', held.modules ?? [], () => ({})),
    ...told('folder', competencyGroups, () => ({})),
    ...told('competency', sections, ({ groupId, tags }) => ({ folder: groupId, code: tags[0].code })),
    ...told('rubric', held.rubrics, () => ({})),
    ...held.rubrics.flatMap(rubric => rowsTold(rubric, held)),
    ...held.students.flatMap(({ id, firstName, lastName }, position) => [
      { thing: 'person', id: `${id}-person`, fields: { firstName, lastName } },
      { thing: 'student', id, fields: { person: `${id}-person`, position } },
    ]),
    ...held.assessments.map((piece, position) => ({
      thing: 'assessment',
      id: piece.id,
      fields: { ...toldOf(held, piece), position },
    })),
  ];
}

const SAID = { NS: 'missing', EXC: 'excused', LATE: 'late' };
export const statusOn = (student, work, said) => ({ student, work, part: 'status', put: SAID[said] });

/** A mark on work, on one row of it. Points and Complete are one score for the whole of it. */
export function markOn(held, piece, student, row, [score, sign = 0]) {
  const at = { student, work: piece.id };
  if (piece.scoreMode === 'points') return { ...at, part: 'score', put: { points: score, outOf: null } };
  if (piece.scoreMode === 'complete') return { ...at, part: 'score', put: { complete: score > 0 } };
  return { ...at, ...rowOf(held, piece, row), part: 'level', put: { level: score, sign } };
}

/** Which row a mark is about. None: the whole of the work. */
export function rowOf(held, piece, row) {
  if (piece.rubricId) return { criterion: row };
  const competency = competencyOf(held, row);
  return competency ? { competency } : {};
}

function marksOf(held) {
  const pieces = new Map(held.assessments.map(piece => [piece.id, piece]));
  const statuses = Object.entries(held.statuses ?? {}).map(([key, said]) => statusOn(...key.split(':'), said));
  const scores = Object.entries(held.scores ?? {}).flatMap(([student, entries]) =>
    entries.map(({ assessmentId, tagId, score, mod }) =>
      markOn(held, pieces.get(assessmentId), student, tagId, [score, mod]),
    ),
  );
  return [...scores, ...statuses];
}

/** Classes of the same teacher, each as [row, held]. Answers with what each has waiting to be sent, oldest first. */
export async function openAllOnDoor(classes) {
  const store = memoryStore('kept');
  const parts = putTogether({
    teacher: 'teacher',
    server: { exchange: nobody, classes: nobody },
    store,
    door: { put: nobody, arrived: nobody, get: nobody },
    changed: noteChoice,
  });
  const own = classes.map(([{ id, name }]) => ({
    ...fieldsFrom('class', field => ({ name })[field]),
    id,
    role: 'owner',
  }));
  openFor({ ...parts, classes: { read: () => own, refresh: nobody } });
  for (const [row, held] of classes) {
    await parts.changes.open(row.id);
    parts.things.make(row.id, thingsOf(row, held));
    const marks = marksOf(held);
    if (marks.length) parts.changes.add(row.id, marks);
  }
  noteChoice();
  return async classId => (await store.glance(classId)).waiting;
}

export const openOnDoor = (row, held) => openAllOnDoor([[row, held]]);

/** Marks given on the class that is open. */
export function giveOnDoor(classId, edits) {
  layer().changes.add(classId, edits);
  noteChoice();
}
