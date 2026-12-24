import { beforeAll, expect, it } from 'vitest';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { fieldsOf, listOf } from '../../../data-api/check.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toClassId } from '../../../data-api/ids.ts';
import { quizCopiedWords } from '../../../data-api/quizCopied.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { lookInClass } from '../../../data-api/rubricElsewhere.ts';
import { askedOf, bringIn, readBringIn, tickAllBrought, tickBrought } from '../model/bringIn.ts';
import { madePieceOfWork, mapOf, openMade } from './made.ts';

const beside = toClassId('beside');
const GRASS = '11111111-1111-4111-8111-111111111111';
const question = {
  id: 'q1',
  kind: 'choice',
  prompt: 'Which is a producer?',
  choices: [
    { id: GRASS, text: 'Grass' },
    { id: '22222222-2222-4222-8222-222222222222', text: 'Hawk' },
  ],
  multiple: false,
  points: 2,
  tag_id: 'Plan',
};
let classId: ClassId;
beforeAll(async () => {
  classId = await openMade(
    {
      assessments: [
        madePieceOfWork('b1', 'Map', { scoreMode: 'points', maxPoints: 20, isDraft: true }),
        madePieceOfWork('b2', 'Quiz', { scoreMode: 'points', maxPoints: 10 }),
        madePieceOfWork('b3', 'Reading', { scoreMode: 'dibels' }),
        madePieceOfWork('b4', 'Essay'),
      ],
      categories: [],
    },
    {
      takesWork: true,
      stored: {
        'learningmap-beside': mapOf(['Plan']),
        'courseconfig-beside': { student_page_enabled: true, return_grades: 'on_return' },
        'quizzes-beside': { quizzes: { b2: { quiz: { updated_at: 't' }, passages: [], questions: [question] } } },
        'quiz-keys-beside': { q1: { answer: [GRASS], tolerance: null, why: null } },
      },
    },
  );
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
  const copy = readAssignments(classId).find(({ title, points }) => title === 'Quiz' && points === '10');
  // oxlint-disable-next-line no-restricted-globals -- what is stored, and not what the door says
  const stored = fieldsOf(JSON.parse(localStorage.getItem('gb-quizzes-made') ?? '{}'));
  const quizzes = Object.values(fieldsOf(stored['quizzes'])).map(fieldsOf);
  expect(copy).toBeDefined();
  expect(
    quizzes.map(({ questions }) => listOf(questions).map(each => [fieldsOf(each)['prompt'], fieldsOf(each)['tag_id']])),
  ).toEqual([[['Which is a producer?', null]]]);
  expect(words).toMatch(/^Added 1 assessment from Beside 8\. 1 quiz question is set to Counts Toward No Competency/);
});
