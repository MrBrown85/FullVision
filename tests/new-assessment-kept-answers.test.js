/**
 * What the form that makes an assessment stores and sends (data-api/newAssessment.ts, assessmentFields.ts), and every
 * student's grade once the work is marked, in all three grading styles. The answers are the old computer app's, recorded
 * by pressing the same choices on its form before it was deleted (Dec 29, 2026): fixtures/old-answers/new-assessment.json.
 *
 * Seven students' marks go on the new work: plain, with + and with −, Late, Missing, Excused over a mark, and none.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { forgetKept, openKept, signedIn, unnamed } from './helpers/kept-assessment-class.js';
import { readCellShown, readGrade } from '../data-api/grades.ts';
import { withAssigned } from '../features/new-assessment/model/draft.ts';
import { openForm, withDraft } from '../features/new-assessment/model/form.ts';
import { draftCreated } from '../features/new-assessment/model/saving.ts';
import { getSectionProficiency } from '../shared/calc.ts';
import { scoreTagIds } from '../shared/constants.ts';

const kept = JSON.parse(readFileSync(new URL('./fixtures/old-answers/new-assessment.json', import.meta.url), 'utf8'));
const CID = kept.class.id;
const STUDENTS = kept.held.students;

/** The choices, by the rules the form calls as each is made. Answers with what stopped it, null for nothing. */
function create({ rubric, assigned, ...rest }) {
  let form = openForm(CID);
  const change = changes => (form = withDraft(form, { ...form.draft, ...changes }));
  if (assigned !== undefined) change(withAssigned(form.draft, assigned));
  if (rest.competencyIds) change({ competencyIds: rest.competencyIds });
  if (rubric) change({ scoring: 'rubric', rubricId: rubric });
  change({ ...rest, competencyIds: form.draft.competencyIds });
  return draftCreated(CID, form.draft);
}

/** Everyone's mark on the new work, on each row it is scored by. */
function mark(piece) {
  const marks = kept.marks[piece.scoreMode ?? 'proficiency'];
  STUDENTS.forEach(({ id }, i) => {
    const rows = marks[i] ? scoreTagIds(piece, CID) : [];
    for (const tagId of rows)
      getScores(CID)[id].push({
        id: uid(),
        assessmentId: piece.id,
        tagId,
        score: marks[i][0],
        mod: marks[i][1] ?? 0,
        date: piece.date,
      });
    if (kept.said[i]) _cache.statuses[CID][`${id}:${piece.id}`] = kept.said[i];
  });
  clearProfCache();
}

const levelIn = (studentId, sectionId) => Math.round(getSectionProficiency(CID, studentId, sectionId) * 1e4) / 1e4;

/** For each student: the grade and its level, what their cell says, and their level in each competency. */
const gradesWith = piece =>
  STUDENTS.map(({ id }) => {
    const { text, level } = readGrade(CID, id);
    return [text, level, readCellShown(CID, id, piece.id).text, getSections(CID).map(each => levelIn(id, each.id))];
  });

let session;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] });
  localStorage.clear();
  session = signedIn();
});
afterEach(() => {
  forgetKept(CID);
  session.signOut();
  vi.useRealTimers();
});

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(Object.entries(kept.cases))('stores, sends and grades %s', async (_name, { choices, more, ...old }) => {
    openKept({ ...kept.class, gradingSystem: style }, { ...kept.held, ...more });
    const had = getAssessments(CID).map(({ id }) => id);
    expect(create(choices)).toBeNull();
    await settle();
    const [piece, ...others] = getAssessments(CID).filter(({ id }) => !had.includes(id));
    expect(others).toEqual([]);
    expect(unnamed(piece)).toEqual(old.stored);
    expect(session.sent()).toEqual([['create_assessment', old.sent]]);
    mark(piece);
    expect(gradesWith(piece)).toEqual(old.grades[style]);
  });
});
