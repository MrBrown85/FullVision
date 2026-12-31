/**
 * The same choices as new-assessment-kept-answers.test.js, made on the new layer (data-api/newAssessment.ts,
 * assessmentFields.ts), which the live site runs on: what is stored, and every student's grade and cell once the work is
 * marked, in all three grading styles. The answers are the old computer app's, recorded before it was deleted
 * (Dec 29, 2026): fixtures/old-answers/new-assessment.json.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { giveOnDoor, markOn, openOnDoor, statusOn, toldOf } from './helpers/kept-class-on-door.js';
import { readCellShown, readGrade } from '../data-api/grades.ts';
import { createAssessment, newAssessmentId } from '../data-api/newAssessment.ts';
import { layer } from '../data-api/parts.ts';
import { ALONE } from '../data-api/assessmentFields.ts';

const kept = JSON.parse(readFileSync(new URL('./fixtures/old-answers/new-assessment.json', import.meta.url), 'utf8'));
const CID = kept.class.id;
const STUDENTS = kept.held.students;

/** What the form hands on for a case's choices: what it starts with (the old app's own first values), then each choice. */
function workOf({ rubric = null, points, ...choices }, { scoreMode = 'proficiency', maxPoints, dueDate, date }) {
  const { scoring = scoreMode === 'proficiency' ? 'competencies' : scoreMode } = choices;
  const own = kept.held.rubrics.find(({ id }) => id === rubric)?.criteria.flatMap(({ tagIds }) => tagIds) ?? [];
  const { sections } = kept.held.learningMaps;
  const scored = sections.filter(({ tags }) => tags.some(({ id }) => own.includes(id))).map(({ id }) => id);
  return {
    ...{
      description: '',
      categoryId: null,
      moduleId: null,
      kind: 'written',
      core: [],
      factor: 1,
      showsFactored: false,
    },
    ...{ assigned: date, due: dueDate ?? '', together: ALONE },
    ...choices,
    id: newAssessmentId(),
    scoring,
    rubricId: rubric,
    competencyIds: scored.length ? scored : (choices.competencyIds ?? []),
    outOf: scoring === 'points' ? Number(points ?? maxPoints) : null,
  };
}

/** Everyone's mark on the new work, on each row it is scored by. */
function mark(held, piece) {
  const marks = kept.marks[piece.scoreMode ?? 'proficiency'];
  const rubric = held.rubrics.find(({ id }) => id === piece.rubricId);
  const rows = rubric ? rubric.criteria.map(({ id }) => id) : piece.tagIds.length ? piece.tagIds : [null];
  const on = piece.scoreMode ? rows.slice(0, 1) : rows;
  const given = STUDENTS.flatMap(({ id }, i) => [
    ...(marks[i] ? on.map(row => markOn(held, piece, id, row, marks[i])) : []),
    ...(kept.said[i] ? [statusOn(id, piece.id, kept.said[i])] : []),
  ]);
  giveOnDoor(CID, given);
}

beforeEach(() => vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(Object.entries(kept.cases))('stores and grades %s', async (_name, { choices, more, ...old }) => {
    const held = { ...kept.held, ...more };
    await openOnDoor({ ...kept.class, gradingSystem: style }, held);
    const work = workOf(choices, old.stored);
    expect(createAssessment(CID, work)).toBe('created');
    const { core, ...stored } = layer().work.read(CID, work.id);
    const { core: oldCore, ...told } = toldOf(held, old.stored);
    expect(stored).toMatchObject({ ...told, isDraft: false });
    // Kept in the order they were pressed. The old app put them in BC’s order. No grade counts them.
    expect([...core].sort()).toEqual([...oldCore].sort());
    mark(held, { ...old.stored, id: work.id });
    const shown = STUDENTS.map(({ id }) => {
      const { text, level } = readGrade(CID, id);
      return [text, level, readCellShown(CID, id, work.id).text];
    });
    expect(shown).toEqual(old.grades[style].map(answer => answer.slice(0, 3)));
  });
});
