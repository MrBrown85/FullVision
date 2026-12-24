import { expect, it, vi } from 'vitest';
import { toChangeId, toClassId, toRowId } from '../../../data-api/ids.ts';
import type { Acts } from '../model/act.ts';
import { boxDone, boxLeft, keyPressed, toldBack, toldStands } from '../model/act.ts';
import { madeAssessment, madeColumn, madeShown, madeStudent } from './made.ts';

const classId = toClassId('c1');
const mateo = madeStudent('mateo', { name: 'Mateo Cruz' });
const lab = madeAssessment('lab', { title: 'Lab 3' });
const quiz = madeAssessment('quiz', { title: 'Quiz', scoring: 'points', outOf: 10 });
const done = madeAssessment('done', { scoring: 'complete' });
const on = (piece: typeof lab) => ({ classId, studentId: mateo.id, assessmentId: piece.id });
const row = toRowId('T1');
const SAVED = { saved: true } as const;

function door(more: Partial<Acts> = {}): Acts {
  return {
    readAssessment: (_, id) => [lab, quiz, done].find(piece => piece.id === id) ?? null,
    readColumns: (_, ids) =>
      ids.map(id => [madeColumn('T1', id === lab.id ? {} : { takes: 'piece', name: 'No Competency', isCode: false })]),
    readRubricColumns: () => 'criteria',
    readCellShown: (_, __, id) =>
      id === quiz.id ? madeShown({ kind: 'points', text: '8', level: 3 }) : madeShown({ kind: 'level', level: 3 }),
    readStudents: () => [mateo],
    hasScore: () => true,
    pointsProblem: () => '',
    typeComplete: vi.fn(() => SAVED),
    typeLevel: vi.fn(() => SAVED),
    typePlusMinus: vi.fn(() => SAVED),
    typePoints: vi.fn(() => SAVED),
    typeRowLevel: vi.fn(() => SAVED),
    lastChange: vi.fn(() => toChangeId('change-7')).mockReturnValueOnce(toChangeId('change-6')),
    canUndo: () => true,
    undoChange: vi.fn(() => ({ cell: { ...on(lab), rowId: null } })),
    isTakingBack: () => false,
    keepReturned: vi.fn(),
    ...more,
  };
}

it('opens the box on a digit in Scores, or on the score for Edit Score, and saves nothing yet (E12 F1)', () => {
  const acts = door();
  expect(keyPressed('scores', on(quiz), null, '9', acts).box).toEqual({
    text: '9',
    scoring: 'points',
    selects: false,
    hasPercent: false,
    label: 'Score for Quiz',
  });
  expect(keyPressed('scores', on(lab), null, null, acts).box).toMatchObject({ text: '3', selects: true });
  expect(keyPressed('scores', on(lab), null, '7', acts)).toMatchObject({
    box: null,
    words: 'Type a level from 1 to 4.',
  });
  expect(keyPressed('scores', on(lab), null, 'a', acts).isTaken).toBe(false);
  expect(acts.typeLevel).not.toHaveBeenCalled();
});

it('says why a score has no box, for a column typed down from its title (E15)', () => {
  const words = (view: 'scores' | 'competencies', piece: typeof lab, more: Partial<Acts> = {}) =>
    keyPressed(view, on(piece), row, 'Enter', door(more)).words;
  const rubric = { readAssessment: () => madeAssessment('lab', { onRubric: true }) };
  const benchmark = { readAssessment: () => madeAssessment('lab', { scoring: 'dibels' }) };
  const missing = { readCellShown: () => madeShown({ kind: 'missing', text: 'M' }) };
  expect(words('scores', quiz)).toBe('');
  expect(words('scores', lab, rubric)).toBe('Scored on the rubric. Press Return to open it.');
  expect(words('scores', lab, benchmark)).toBe('Press Return to enter the scores.');
  expect(words('scores', done)).toBe('Complete or Incomplete work is marked in the grader. Press Return to open it.');
  expect(words('scores', lab, missing)).toBe('Marked Missing. Take it off in the cell menu to score this work.');

  expect(words('competencies', done)).toBe('');
  expect(words('competencies', lab, { readColumns: () => [[madeColumn('T1', { takes: 'nothing' })]] })).toBe(
    'Scored on the rubric. Press Return to open it.',
  );
  expect(words('competencies', lab, missing)).toMatch(/^Marked Missing\. Take it off in Scores/);
});

it('saves a level at once in Competencies and goes down, and stays for + and − (H9 H10)', () => {
  const acts = door();
  expect(keyPressed('competencies', on(lab), row, '4', acts)).toMatchObject({
    isTaken: true,
    goesDown: true,
    words: '',
  });
  expect(acts.typeRowLevel).toHaveBeenCalledWith({ ...on(lab), rowId: row }, row, 4);
  expect(keyPressed('competencies', on(lab), row, '+', acts).goesDown).toBe(false);
  expect(acts.typePlusMinus).toHaveBeenCalledWith({ ...on(lab), rowId: row }, row, 1);
  expect(keyPressed('competencies', on(lab), row, '7', acts).isTaken).toBe(false);
  expect(keyPressed('competencies', on(done), row, 'c', acts).goesDown).toBe(true);
  expect(acts.typeComplete).toHaveBeenCalledWith({ ...on(done), rowId: null }, true);
});

it('opens the box with the % for points in Competencies, and says why a refused save stayed (H11 I4)', () => {
  expect(keyPressed('competencies', on(quiz), row, '5', door()).box).toMatchObject({ text: '5', hasPercent: true });
  const locked = door({ typeRowLevel: () => ({ saved: false, why: 'locked' }) });
  expect(keyPressed('competencies', on(lab), row, '2', locked)).toMatchObject({
    words: 'Not saved. Take off Missing or Excused to change this score.',
    isRefusal: true,
    goesDown: false,
  });
});

it('says what to press for Edit Score in Competencies, and opens the box on points (F1)', () => {
  const edit = (piece: typeof lab, more?: Partial<Acts>) =>
    keyPressed('competencies', on(piece), row, null, door(more));
  expect(edit(quiz).box).toMatchObject({ text: '8', selects: true, hasPercent: true });
  expect(edit(lab)).toMatchObject({ box: null, words: 'Type a level from 1 to 4.' });
  expect(edit(done).words).toBe('Type C for Complete or I for Incomplete.');
  const missing = { readCellShown: () => madeShown({ kind: 'missing', text: 'M' }) } as const;
  expect(edit(quiz, missing).box).toBeNull();
  expect(edit(quiz, missing).words).toMatch(/^Marked Missing/);
});

it('says when Edit Score is the Grader’s, on Missing and Excused work too, and never of a digit (F1)', () => {
  const opens = (
    view: 'scores' | 'competencies',
    piece: typeof lab,
    more: Partial<Acts> = {},
    key: string | null = null,
  ) => keyPressed(view, on(piece), row, key, door(more)).opensGrader;
  const rubric = { readAssessment: () => madeAssessment('lab', { onRubric: true }) };
  const benchmark = { readAssessment: () => madeAssessment('lab', { scoring: 'dibels' }) };
  const byCompetency = { readColumns: () => [[madeColumn('T1', { takes: 'nothing' })]] };
  for (const kind of ['level', 'missing', 'excused'] as const) {
    const shown = { readCellShown: () => madeShown({ kind }) };
    expect([opens('scores', lab, shown), opens('scores', quiz, shown)], kind).toEqual([false, false]);
    expect([opens('scores', done, shown), opens('scores', lab, { ...rubric, ...shown })], kind).toEqual([true, true]);
    expect([
      opens('scores', lab, { ...benchmark, ...shown }),
      opens('competencies', lab, { ...benchmark, ...shown }),
    ]).toEqual([true, true]);
    expect([opens('competencies', lab, { ...byCompetency, ...shown }), opens('competencies', done, shown)]).toEqual([
      true,
      false,
    ]);
  }
  expect(opens('scores', done, {}, '1')).toBe(false);
});

it('clears a score and offers it back by name, and does nothing to an empty cell (H13)', () => {
  const acts = door();
  const cleared = keyPressed('competencies', on(lab), row, 'Backspace', acts);
  expect(acts.typeRowLevel).toHaveBeenCalledWith({ ...on(lab), rowId: row }, row, null);
  expect(cleared.told).toEqual({ words: 'Score cleared for Mateo Cruz', undoes: { change: 'change-7' } });
  expect(keyPressed('competencies', on(lab), row, '0', door({ hasScore: () => false }))).toMatchObject({
    isTaken: true,
    told: null,
  });
});

it('saves what the box holds, and names the student when it could not (I1 I2 E14)', () => {
  const acts = door();
  expect(boxDone(on(quiz), '9.5', true, 'points', acts)).toBe('');
  expect(acts.typePoints).toHaveBeenCalledWith(on(quiz), 9.5);
  // Nobody typed in it, a typo, or a blank box with no score to clear: nothing is written.
  expect(boxDone(on(lab), '3', false, 'levels', acts)).toBe('');
  expect(boxDone(on(quiz), '8..5', true, 'points', acts)).toBe('');
  expect(boxDone(on(quiz), '', true, 'points', { ...acts, hasScore: () => false })).toBe('');
  expect(acts.typeLevel).not.toHaveBeenCalled();
  expect(acts.typePoints).toHaveBeenCalledTimes(1);
  // The 3 the box opened on, typed: every competency becomes 3.
  expect(boxDone(on(lab), '3', true, 'levels', acts)).toBe('');
  expect(acts.typeLevel).toHaveBeenCalledWith(on(lab), 3);
  const over = door({ pointsProblem: () => 'Not saved. The most this can take is 20.' });
  expect(boxDone(on(quiz), '25', true, 'points', over)).toBe('Mateo Cruz: Not saved. The most this can take is 20.');
  expect(over.typePoints).not.toHaveBeenCalled();
});

it('goes down on Return and across on Tab, opening the next box only in Scores (E13)', () => {
  const at = { row: 0, column: 1 };
  expect(boxLeft('scores', at, 'Enter', false, 3, 4)).toEqual({
    saves: true,
    place: { row: 1, column: 1 },
    opensNext: true,
  });
  expect(boxLeft('competencies', at, 'Tab', true, 3, 4)).toEqual({
    saves: true,
    place: { row: 0, column: 0 },
    opensNext: false,
  });
  // A name takes no score, the last row has none after it, Escape saves nothing, and a click elsewhere saves and stays.
  expect(boxLeft('scores', { row: 0, column: 0 }, 'Tab', true, 3, 4).place).toBe(null);
  expect(boxLeft('scores', { row: 2, column: 1 }, 'Enter', false, 3, 4).place).toBe(null);
  expect(boxLeft('scores', at, 'Escape', false, 3, 4)).toEqual({ saves: false, place: null, opensNext: false });
  expect(boxLeft('scores', at, '', false, 3, 4)).toEqual({ saves: true, place: null, opensNext: false });
});

it('takes back what was told for as long as it still can (J6 F5)', () => {
  const acts = door({ canUndo: () => false });
  const cleared = { words: '', undoes: { change: toChangeId('change-7') } };
  expect(toldStands(cleared, acts)).toBe(false);
  expect(toldBack(cleared, acts)).toEqual({ cell: { ...on(lab), rowId: null } });
  const onItsWay = { words: '', undoes: { takingBack: on(lab) } };
  expect(toldStands(onItsWay, acts)).toBe(false);
  expect(toldBack(onItsWay, acts)).toBe(null);
  expect(acts.keepReturned).toHaveBeenCalled();
});
