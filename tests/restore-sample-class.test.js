/* A backup of Demo Mode's class, whose ids are of another kind ("sci8", "QP1"), as a class of its own: nothing in it may
   name the first class's things, or its marks go to no one (layer/usual-ids.ts). In the browser: e2e/new-demo-restore.spec.js. */
import { expect, it } from 'vitest';
import sample from '../data-api/sampleClass.json';
import { editsFromFile } from '../layer/backup.ts';
import { withUsualIds } from '../layer/usual-ids.ts';

const KEPT = [
  'class',
  'course',
  'folder',
  'competency',
  'category',
  'rubric',
  'criterion',
  'person',
  'student',
  'assessment',
];
const CLASS = '00000000-0000-4000-8000-0000000000c1';
const newId = () => crypto.randomUUID();

it('a mark, and whose words are whose on a row, are on the new class’s own student, work and row', () => {
  const things = sample.things.filter(({ thing }) => KEPT.includes(thing));
  const [first] = sample.marks.filter(({ parts }) => parts.some(({ criterion }) => criterion));
  const { criterion } = first.parts.find(part => part.criterion);
  const parts = [
    { part: 'line', criterion, put: 'Good pair work.\n\nSee me.' },
    { part: 'wrote', put: { [`line/${criterion}`]: { put: 'See me.', from: null } } },
  ];
  const file = {
    fullvision: 2,
    course: sample.id,
    things,
    marks: [{ student: first.student, work: first.work, parts }],
  };
  const isKnown = id => id.endsWith('-person');
  const edits = editsFromFile(withUsualIds(file, newId, isKnown), { classId: CLASS, name: 'Again', newId, isKnown });

  const made = kind => new Set(edits.filter(({ thing }) => thing === kind).map(({ id }) => id));
  const old = new Set(things.filter(({ thing }) => thing !== 'person').map(({ id }) => id));
  expect(edits.filter(({ id }) => old.has(id))).toEqual([]);
  const [line, note] = edits.filter(({ work }) => work);
  expect([made('student').has(line.student), made('assessment').has(line.work)]).toEqual([true, true]);
  expect(made('criterion').has(line.criterion)).toBe(true);
  expect(Object.keys(note.put)).toEqual([`line/${line.criterion}`]);
  // A competency's code is its own, though the id was the same letters.
  expect(edits).toContainEqual(expect.objectContaining({ thing: 'competency', part: 'code', put: 'QP1' }));
});
