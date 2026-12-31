import { beforeAll, expect, it } from 'vitest';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toClassId } from '../../../data-api/ids.ts';
import { layer } from '../../../data-api/parts.ts';
import { quizCopiedWords } from '../../../data-api/quizCopied.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { askedOf, bringIn, readBringIn, tickAllBrought, tickBrought } from '../model/bringIn.ts';
import { madePieceOfWork, openMade } from './made.ts';

const beside = toClassId('beside');
const GRASS = '11111111-1111-4111-8111-111111111111';
const question = {
  work: 'b2',
  kind: 'choice',
  prompt: 'Which is a producer?',
  choices: [
    { id: GRASS, text: 'Grass' },
    { id: '22222222-2222-4222-8222-222222222222', text: 'Hawk' },
  ],
  points: 2,
  competency: 'Plan',
  answer: { answer: [GRASS] },
};
let classId: ClassId;
beforeAll(async () => {
  classId = await openMade({
    beside: {
      fields: { name: 'Beside 8', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
      competencies: ['Plan'],
      work: [
        madePieceOfWork('b1', 'Map', { scoring: 'points', outOf: 20, isDraft: true }),
        madePieceOfWork('b2', 'Quiz', { scoring: 'points', outOf: 10, competencies: ['Plan'], quiz: { tries: 1 } }),
        madePieceOfWork('b3', 'Reading', { scoring: 'reading' }),
        madePieceOfWork('b4', 'Essay'),
      ],
      more: [['question', 'q1', question]],
    },
  });
  await lookInClass(beside);
});

it('Select All leaves out a title this class has, and hidden ticks stay and are counted (N15 N16 N17)', () => {
  const { rows } = readBringIn(classId, askedOf(beside));
  expect(rows.find(({ id }) => id === 'b3')?.stands).toBe('refused');
  const all = tickAllBrought(askedOf(beside), rows, true);
  expect([...all.ticked].sort()).toEqual(['b1', 'b4']);
  expect(all.leftOut).toBe(1);
  const quiz = tickBrought(all, rows, toAssessmentId('b2'), true, false);
  expect(readBringIn(classId, { ...quiz, search: 'essay' }).status).toBe(
    '3 selected (2 not shown). A Draft stays a Draft until you assign it here.',
  );
});

it('adds a linked copy with no scores, and Don’t Add adds nothing (N5 N16 N19 N20)', async () => {
  const picked = { ...askedOf(beside), ticked: [toAssessmentId('b1'), toAssessmentId('b4')] };
  expect(await bringIn(classId, picked, () => Promise.resolve(null))).toBe('');
  expect(await bringIn(classId, picked, plans => Promise.resolve(plans))).toBe('Added 2 assessments from Beside 8.');
  const map = readAssignments(classId).find(({ title }) => title === 'Map');
  expect(map).toMatchObject({ isDraft: true, points: '20' });
  const marks = readStudents(classId, 'lastName').map(({ id }) =>
    map ? readMark({ classId, studentId: id, assessmentId: map.id }).points : 0,
  );
  expect(marks).toEqual([null, null, null, null]);
  expect(readBringIn(classId, askedOf(beside)).rows.find(({ id }) => id === 'b1')?.stands).toBe('here');
});

// Quizzes L11: "each question finds its competency by name. With no match it counts toward none, and a message says how
// many did". The class it comes to has no Plan.
it('brings a quiz with its questions, one with no competency here counting toward none, and says so', async () => {
  let added = '';
  const lost = await new Promise<string>((resolve, reject) => {
    bringIn(
      classId,
      { ...askedOf(beside), ticked: [toAssessmentId('b2')] },
      plans => Promise.resolve(plans),
      copied => resolve(quizCopiedWords(copied)),
    )
      .then(words => (added = words))
      .catch(reject);
  });
  const words = `${added} ${lost}`;
  const copy = readAssignments(classId).find(({ id, title }) => title === 'Quiz' && id !== 'points');
  expect(copy).toBeDefined();
  const questions = layer().things.list(classId, 'question');
  expect(questions.map(({ work, prompt, competency }) => [work, prompt, competency])).toEqual([
    [copy?.id, 'Which is a producer?', null],
  ]);
  expect(words).toMatch(/^Added 1 assessment from Beside 8\. 1 quiz question is set to Counts Toward No Competency/);
});
