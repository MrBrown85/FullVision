/**
 * Rows of pair and group work put back to the group or graded for each student, on the new layer (data-api/eachStudent.ts,
 * layer/each-student.ts), which the live site runs on: who takes the group's mark, comment, Went Beyond note and ticks,
 * who is kept apart, everyone's grade, and Undo. The answers are the old computer app's, recorded before it was deleted
 * (Dec 29, 2026): fixtures/old-answers/each-student-rows.json. Which rows a new form starts with is the form's to say, not
 * the layer's: each-student-rows-kept-answers.test.js holds those cases.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { competencyOf, markOn, openOnDoor, rowOf, statusOn } from './helpers/kept-class-on-door.js';
import { storedPiece, writePiece } from '../data-api/assessmentFields.ts';
import { noteChoice } from '../data-api/changes.ts';
import { setEachRows } from '../data-api/eachStudent.ts';
import { readGrade } from '../data-api/grades.ts';
import { layer } from '../data-api/parts.ts';
import { markKey } from '../layer/change.ts';

const url = new URL('./fixtures/old-answers/each-student-rows.json', import.meta.url);
const kept = JSON.parse(readFileSync(url, 'utf8'));
const { held } = kept;
const CID = kept.class.id;
const [LAB] = held.assessments;
const CASES = Object.entries(kept.cases).filter(([, { each, rubric, copies }]) => each && !rubric && !copies);
const pieceNamed = id => held.assessments.find(piece => piece.id === id);
const boxes = held.rubrics.flatMap(({ criteria }) => criteria.flatMap(({ checks }) => checks));

/** What a case's marks are, each as a press gives it. */
const givesOf = ([student, work, row, level, sign, note, beyond, ticks = []]) => {
  const at = { student, work, ...rowOf(held, pieceNamed(work), row) };
  return [
    ...(level ? [markOn(held, pieceNamed(work), student, row, [level, sign])] : []),
    ...(note ? [{ ...at, part: 'line', put: note }] : []),
    ...(beyond ? [{ ...at, part: 'beyond', put: beyond }] : []),
    ...ticks.map(checkbox => ({ student, work, part: 'tick', checkbox, put: true })),
  ];
};

async function open(style, { work = LAB.id, own = [], marks = [], said = {}, way, groups }) {
  await openOnDoor({ ...kept.class, gradingSystem: style }, held);
  for (const student of own) layer().marks.separate(CID, { student, work }, true);
  for (const one of marks) expect(layer().marks.give(CID, givesOf(one)).refused).toEqual([]);
  const statuses = Object.entries(said).map(([student, status]) => statusOn(student, work, status));
  if (statuses.length) layer().changes.add(CID, statuses);
  noteChoice();
  const start = grades();
  const now = { ...storedPiece(CID, work), ...(way && { way }), ...(groups && { groups }) };
  if (way || groups) writePiece(CID, work, now);
  return start;
}

const grades = () => held.students.map(({ id }) => readGrade(CID, id).text);

/** The rows of a piece, by what their marks are kept under and by name. */
function rowsOf({ rubricId }) {
  const rubric = held.rubrics.find(({ id }) => id === rubricId);
  if (rubric) return rubric.criteria.map(({ id, name, checks }) => ({ id, name, checks }));
  return held.learningMaps.sections.map(({ id, tags }) => ({ id, name: tags[0].label, checks: [] }));
}

function heldOn(student, work, rows) {
  const parts = Object.values(layer().changes.read(CID, markKey({ student, work })).parts).filter(({ put }) => put);
  const on = (part, row) => parts.find(one => one.part === part && (one.criterion ?? one.competency) === row)?.put;
  const ticked = parts.filter(({ part }) => part === 'tick').map(({ checkbox }) => checkbox);
  const all = rows.map(({ id, name, checks }) => {
    const { level = null, sign = 0 } = on('level', id) ?? {};
    const labels = boxes.filter(box => checks.includes(box) && ticked.includes(box.id)).map(({ label }) => label);
    return [name, [level, sign, on('line', id) ?? '', on('beyond', id) ?? '', labels]];
  });
  const isApart = parts.filter(({ part }) => part === 'separate').map(one => one.criterion ?? one.competency);
  return {
    apart: rows.filter(({ id }) => isApart.includes(id)).map(({ name }) => name),
    marks: Object.fromEntries(
      all.filter(([, [level, , line, beyond, labels]]) => level || line || beyond || labels[0]),
    ),
  };
}

function stateOf(work) {
  const rows = rowsOf(pieceNamed(work));
  const each = held.students.map(({ id, firstName }) => [firstName, heldOn(id, work, rows)]);
  const { eachStudent } = layer().work.read(CID, work);
  return {
    eachStudent: rows
      .filter(({ id }) => eachStudent.includes(id))
      .map(({ name }) => name)
      .sort(),
    apart: Object.fromEntries(each.filter(([, { apart }]) => apart.length).map(([name, { apart }]) => [name, apart])),
    marks: Object.fromEntries(
      each.filter(([, { marks }]) => Object.keys(marks).length).map(([name, { marks }]) => [name, marks]),
    ),
  };
}

beforeEach(() => vi.useFakeTimers({ now: new Date(kept.now), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

describe.each(['proficiency', 'letter', 'both'])('in a %s class', style => {
  it.each(CASES)('saves %s', async (_name, { old, ...one }) => {
    const { work = LAB.id, each } = one;
    const [start, saved, undone] = old.grades[style];
    expect(await open(style, one)).toEqual(start);
    const rowId = row => (pieceNamed(work).rubricId ? row : competencyOf(held, row));
    const settings = Object.entries(each).map(([row, isEach]) => ({ rowId: rowId(row), isEach, wasEach: false }));
    const { takeBack } = setEachRows(CID, work, settings);
    noteChoice();
    expect(stateOf(work)).toEqual(old.saved);
    expect(grades()).toEqual(saved);
    if (!old.undone) return;
    takeBack();
    noteChoice();
    expect(stateOf(work)).toEqual(old.undone);
    expect(grades()).toEqual(undone);
  });
});
