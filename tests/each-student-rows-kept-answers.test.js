/**
 * Pair and group work with rows graded for each student (features/new-assessment/model/each.ts, data-api/eachStudent.ts):
 * the rows new work starts with and keeps, the mark, comment, Went Beyond note and ticks a member with nothing takes when
 * a row goes back to the group, that the form asks first when a grade would move, and that one Undo takes all of it off
 * again. The answers are the old computer app's, recorded before it was deleted (Dec 29, 2026):
 * fixtures/old-answers/each-student-rows.json. A row is told by its name, since a copy of a rubric has ids of its own.
 *
 * Two cases are left out, reported on Dec 29, 2026: Undo after a copy of the rubric is put on scored work, and the rows
 * group work had before it was made Individual.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetKept, openKept } from './helpers/kept-assessment-class.js';
import { readGrade } from '../data-api/grades.ts';
import { copyRubric } from '../data-api/rubricSave.ts';
import { undoChange } from '../data-api/undo.ts';
import { readWholeRubric } from '../data-api/wholeRubric.ts';
import { openEdit, openForm, withDraft } from '../features/new-assessment/model/form.ts';
import { formSaved, questionsBefore } from '../features/new-assessment/model/saving.ts';

const url = new URL('./fixtures/old-answers/each-student-rows.json', import.meta.url);
const kept = JSON.parse(readFileSync(url, 'utf8'));
const CID = kept.class.id;
const STUDENTS = kept.held.students;
const [LAB] = kept.held.assessments;
const isThere = id => kept.held.assessments.some(piece => piece.id === id);

/** The class, with the marks of a case on its work. */
function open(style, { work = LAB.id, was, own, marks = [], said = {} }) {
  openKept({ ...kept.class, gradingSystem: style }, kept.held);
  const piece = getAssessments(CID).find(({ id }) => id === work);
  if (piece) Object.assign(piece, was, own && { gradedSeparately: own });
  for (const [who, on, row, level, sign, note, beyond, ticks = []] of marks) {
    const hasRubric = getAssessments(CID).find(({ id }) => id === on).rubricId;
    if (level) upsertScore(CID, who, on, row, level, LAB.date, 'summative', '', sign);
    if (note && hasRubric) Grader.setCriterionComment(CID, who, on, row, note);
    else if (note) Grader.setCompetencyComment(CID, who, on, row, note);
    if (beyond) Grader.setWentBeyond(CID, who, on, row, beyond);
    for (const box of ticks) Grader.setTick(CID, who, on, box, true);
  }
  for (const [who, status] of Object.entries(said)) _cache.statuses[CID][`${who}:${work}`] = status;
}

/** The form with the case's choices made on it. */
function filledIn({ work = LAB.id, rubric, copies, way, groups, each = {} }) {
  let form = isThere(work) ? openEdit(CID, work) : openForm(CID);
  const change = changes => (form = withDraft(form, { ...form.draft, ...changes }));
  if (!isThere(work)) change({ title: LAB.title, categoryId: LAB.categoryId, scoring: 'rubric' });
  if (rubric) change({ rubricId: rubric });
  const copy = copies && copyRubric(readWholeRubric(CID, LAB.rubricId), 'Jigsaw · Copy');
  if (copy) change({ made: { ...copy, keepsEach: true }, rubricId: copy.rubric.id });
  const { together } = form.draft;
  const now = way ?? together.way;
  const inGroups = groups && (now === 'pair' ? { pairs: groups } : { groups, groupCount: groups.length });
  if (way || groups) change({ together: { ...together, way: now, ...inGroups } });
  const rowNow = first => (copy ? Object.keys(copy.from.rows).find(id => copy.from.rows[id] === first) : first);
  change({ each: Object.fromEntries(Object.entries(each).map(([row, isOn]) => [rowNow(row), isOn])) });
  return form;
}

const boxesOn = ({ checks = [] }, ticked) => checks.filter(({ id }) => ticked.includes(id)).map(({ label }) => label);

/** What one student has on each row: the level, + or −, comment, Went Beyond note and ticks. */
function heldOn(studentId, assessmentId, rows) {
  const ticked = getRubricCheckIds(CID, studentId, assessmentId);
  const held = rows.map(row => {
    const isIt = entry => entry.assessmentId === assessmentId && entry.tagId === row.id;
    const { score, mod, critNote = '', critBeyond = '' } = (getScores(CID)[studentId] ?? []).find(isIt) ?? {};
    return [row.name, [score || null, mod || 0, critNote, critBeyond, boxesOn(row, ticked)]];
  });
  return Object.fromEntries(held.filter(([, all]) => all.some(one => (Array.isArray(one) ? one.length : one))));
}

/** The work as it is stored: the rows graded for each student, who is kept apart, and everyone's marks. */
function stateOf(assessmentId) {
  const piece = getAssessments(CID).find(({ id }) => id === assessmentId);
  const rubric = getRubrics(CID).find(({ id }) => id === piece.rubricId);
  const rows = rubric ? rubric.criteria : getAllTags(CID).map(({ id, label }) => ({ id, name: label }));
  const named = ids => rows.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
  const firstName = id => STUDENTS.find(student => student.id === id).firstName;
  const marks = STUDENTS.map(student => [student.firstName, heldOn(student.id, assessmentId, rows)]);
  return {
    eachStudent: named(piece.eachStudent ?? []).sort(),
    apart: Object.fromEntries(Object.entries(piece.apart ?? {}).map(([id, ids]) => [firstName(id), named(ids)])),
    marks: Object.fromEntries(marks.filter(([, held]) => Object.keys(held).length)),
  };
}

const grades = () => STUDENTS.map(({ id }) => readGrade(CID, id).text);

let wasDemo;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] });
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
});
afterEach(() => {
  forgetKept(CID);
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(Object.entries(kept.cases))('saves %s', async (_name, { old, ...one }) => {
    open(style, one);
    const [start, saved, undone] = old.grades[style];
    if (start) expect(grades()).toEqual(start);
    const form = filledIn(one);
    const asked = questionsBefore(form, form, 'save').some(({ yes }) => yes === 'Grade as a Group');
    expect(asked).toBe(old.asked);
    const answer = await formSaved(form, isThere(form.editing?.id) ? 'save' : 'create');
    expect(answer.stop).toBeNull();
    expect(stateOf(answer.id)).toEqual(old.saved);
    expect(grades()).toEqual(saved);
    if (!old.undone) return;
    undoChange(answer.undo);
    expect(stateOf(answer.id)).toEqual(old.undone);
    expect(grades()).toEqual(undone);
  });
});
