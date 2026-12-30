/**
 * Scored work whose scoring is changed so that its marks no longer count: the students' grades move, so once it is saved
 * the form says so and offers Undo, which puts the grades back. The same in another class it is linked to. On the live
 * app's layer (door/gradeMoved.ts); the old app offered it.
 */
import './setup.js';
import { beforeAll, expect, it, vi } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [HERE, THERE] = ['8-1', '8-2'];
const LEVELS = { scoring: 'levels', assigned: '2026-10-05', copyGroup: 'labs' };

let form, saving, copies, undo, grades, parts;
beforeAll(async () => {
  useDoor();
  vi.doMock('../data-api/handouts.ts', async real => ({ ...(await real()), saveHandouts: async () => [] })); // none here
  form = await import('../features/new-assessment/model/form.ts');
  saving = await import('../features/new-assessment/model/saving.ts');
  copies = await import('../data-api/linkedCopies.ts');
  undo = await import('../data-api/undo.ts');
  grades = await import('../door/grades.ts');
  parts = await import('../door/parts.ts');
});

/** Ana has 4 on the lab's rubric and 2 on a quiz. Nobody is marked on the poster, which has the same rubric. */
const classWith = id => ({
  id,
  fields: { name: `Science ${id}`, grade: '8', gradingStyle: 'proficiency' },
  things: [
    ...studentNamed(`ana-${id}`, 'Ana', 'Made'),
    ['folder', `f-${id}`, { name: 'Science' }],
    ['competency', `c-${id}`, { name: 'Question', folder: `f-${id}` }],
    ['rubric', `r-${id}`, { name: 'Lab Rubric' }],
    ['criterion', `row-${id}`, { rubric: `r-${id}`, name: 'Method', competencies: [`c-${id}`] }],
    ['assessment', `lab-${id}`, { title: 'Lab', ...LEVELS, competencies: [`c-${id}`], rubric: `r-${id}` }],
    ['assessment', `quiz-${id}`, { title: 'Quiz', ...LEVELS, copyGroup: null, competencies: [`c-${id}`] }],
    ['assessment', `poster-${id}`, { title: 'Poster', ...LEVELS, copyGroup: null, rubric: `r-${id}` }],
  ],
  marks: [
    { student: `ana-${id}`, work: `lab-${id}`, part: 'level', criterion: `row-${id}`, put: { level: 4, sign: 0 } },
    { student: `ana-${id}`, work: `quiz-${id}`, part: 'level', competency: `c-${id}`, put: { level: 2, sign: 0 } },
  ],
});

const gradeIn = id => grades.readGrade(id, `ana-${id}`).text;

/** The form's Save, with the rest of the draft as it opened. */
async function saved(work, change) {
  const opened = form.openEdit(HERE, `${work}-${HERE}`);
  return saving.formSaved(form.withDraft(opened, { ...opened.draft, ...change }), 'save');
}

const OFF = [
  ['its competencies', { scoring: 'competencies', rubricId: null, competencyIds: [`c-${HERE}`] }],
  ['Points', { scoring: 'points', points: 20 }],
];

it.each(OFF)('off its rubric to %s: said, and Undo puts the grade back, in both classes', async (_, to) => {
  await openOnDoor(classWith(HERE), classWith(THERE));
  const before = [HERE, THERE].map(gradeIn);
  const { stop, words, undo: change, pieces } = await saved('lab', to);
  expect(stop).toBeNull();
  expect(gradeIn(HERE)).not.toBe(before[0]);
  expect(words).toBe('Changed how “Lab” counts.');
  expect(change).not.toBeNull();

  const linked = await copies.readLinkedChanges(HERE, pieces.before, pieces.after);
  const elsewhere = copies.makeLinkedChanges(
    HERE,
    pieces.before,
    pieces.after,
    linked.map(({ copy }) => copy),
  );
  expect(gradeIn(THERE)).not.toBe(before[1]);
  expect(elsewhere).not.toBeNull();

  elsewhere();
  undo.undoChange(change);
  expect([HERE, THERE].map(gradeIn)).toEqual(before);
});

it('says nothing of work nobody is marked on', async () => {
  await openOnDoor(classWith(HERE));
  const before = gradeIn(HERE);
  expect(await saved('poster', OFF[0][1])).toMatchObject({ stop: null, words: '', undo: null });
  expect(gradeIn(HERE)).toBe(before);
});
