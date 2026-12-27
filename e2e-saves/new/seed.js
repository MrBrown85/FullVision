// The save tests' made-up class (seed.sql) on the new layer, made as the app makes one. No real person is here.
import { randomUUID } from 'node:crypto';
import { askAs, teacherId } from './database.js';
import { daysAgo, deviceOn } from './device.js';

const CLASS = {
  name: 'Science 8 Saves',
  grade: '8',
  gradingStyle: 'both',
  studentPage: true,
  // Grades are held until they are returned, for Return and Take Back.
  returns: 'on_return',
};
const STUDENTS = [
  { firstName: 'Ada', lastName: 'Birch', schoolNumber: '9000001' },
  { firstName: 'Ben', lastName: 'Cedar', schoolNumber: '9000002' },
  { firstName: 'Cleo', lastName: 'Dale', schoolNumber: '9000003' },
  // No test marks Dev's work, so nothing of theirs waits to be returned when their report prints.
  { firstName: 'Dev', lastName: 'Elm', schoolNumber: '9000004' },
];

export async function seed() {
  const teacher = await teacherId();
  await askAs(teacher, `select public.me('Ms. Saves')`);
  const id = randomUUID();
  const { things, rubrics, students, work, marks, returns, send } = await deviceOn(teacher, id);
  const [course, category, planning, questioning] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const [plan, ask] = [randomUUID(), randomUUID()];
  things.make(id, [
    { thing: 'class', id, fields: CLASS },
    { thing: 'category', id: category, fields: { name: 'Class Work', weight: 100, position: 0 } },
    { thing: 'course', id: course, fields: { name: 'Science', position: 0 } },
    { thing: 'folder', id: planning, fields: { name: 'Planning', colour: '#336699', position: 0 } },
    { thing: 'folder', id: questioning, fields: { name: 'Questioning', colour: '#993366', position: 1 } },
    {
      thing: 'competency',
      id: plan,
      fields: {
        course,
        folder: planning,
        name: 'Plan an Experiment',
        code: 'PC1',
        words: 'I can plan an experiment',
      },
    },
    {
      thing: 'competency',
      id: ask,
      fields: { course, folder: questioning, name: 'Ask Questions', code: 'QP1', words: 'I can ask questions' },
    },
  ]);
  const row = (name, words, competency) => ({
    ...rubrics.newRow(),
    name,
    words: { 3: words },
    competencies: [competency],
  });
  const lab = randomUUID();
  rubrics.save(id, {
    id: lab,
    name: 'Lab Rubric',
    style: 'standard',
    levels: null,
    competencies: [],
    comments: [],
    copyGroup: null,
    rows: [row('Method', 'Clear steps', plan), row('Question', 'Can be tested', ask)],
  });
  const { ids } = students.add(id, STUDENTS);
  const points = { scoring: 'points', category };
  work.make(id, { ...points, title: 'Points Quiz', outOf: 20, assigned: daysAgo(20) });
  work.make(id, {
    title: 'Rubric Lab',
    scoring: 'levels',
    category,
    rubric: lab,
    competencies: [plan, ask],
    assigned: daysAgo(15),
  });
  const { id: quiz } = work.make(id, { ...points, title: 'Delete Me Quiz', outOf: 10, assigned: daysAgo(10) });
  // Every student has a score on it, for the delete and its restore.
  ids.forEach((student, place) => {
    const cell = { student, work: quiz };
    marks.give(id, [{ ...cell, part: 'score', put: { points: 6 + place, outOf: null } }]);
    marks.give(id, [{ ...cell, part: 'comment', put: `Kept words ${place + 1}` }]);
  });
  // Returned, so there is a grade to report.
  returns.give(id, quiz, ids);
  await send();
}
