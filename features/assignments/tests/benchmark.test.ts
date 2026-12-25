import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { setStatus } from '../../../data-api/marks.ts';
import type { WindowKey } from '../../../data-api/readings.ts';
import { pickWindow, readReadings } from '../../../data-api/readings.ts';
import { numberLeft, readBenchmarkCard } from '../model/benchmark.ts';
import { openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  classId = await openMade();
});

it('counts who is tested and at each level, a Missing student among the class but in neither (W8 W10)', () => {
  const read = toAssessmentId('read');
  const students = ['s1', 's2', 's3', 's4'].map(toStudentId);
  const cell = (studentId: (typeof students)[number]) => ({ classId, assessmentId: read, studentId });
  const window = readBenchmarkCard(classId, read, students)?.window ?? 'boy';
  for (const id of students.slice(0, 3)) numberLeft(cell(id), window, 'orfWrc', '300');
  const [, , third] = students;
  if (third) setStatus(cell(third), 'missing');
  const card = readBenchmarkCard(classId, read, students);
  expect(card?.tested).toBe('2 of 4 tested');
  expect(card?.tallies[0]?.counts[0]).toEqual({ level: 4, name: 'Above', count: 2 });
});

it('keeps a student’s other numbers when one is typed, each in its own window (W6 W7)', () => {
  const cell = { classId, assessmentId: toAssessmentId('read'), studentId: toStudentId('s4') };
  numberLeft(cell, 'boy', 'orfWrc', '120');
  numberLeft(cell, 'boy', 'mazeCorrect', '18');
  numberLeft(cell, 'eoy', 'orfWrc', '150');
  const numbersIn = (window: WindowKey) => {
    pickWindow(cell.assessmentId, window);
    return readReadings(classId, cell.studentId, cell.assessmentId).numbers;
  };
  expect(numbersIn('boy')).toMatchObject({ orfWrc: '120', mazeCorrect: '18' });
  expect(numbersIn('eoy')).toMatchObject({ orfWrc: '150', mazeCorrect: '' });
});

it('Accuracy is the words correct of those read, to one decimal, and a window emptied is cleared (W11)', () => {
  const read = toAssessmentId('read');
  const cell = { classId, assessmentId: read, studentId: toStudentId('s4') };
  pickWindow(read, 'moy');
  numberLeft(cell, 'moy', 'orfWrc', '120');
  numberLeft(cell, 'moy', 'orfErrors', '7');
  const now = () => readReadings(classId, cell.studentId, read);
  expect(now().accuracy).toBe('94.5%');
  numberLeft(cell, 'moy', 'orfWrc', '');
  numberLeft(cell, 'moy', 'orfErrors', '');
  expect(now()).toMatchObject({ accuracy: '', fluency: null });
  expect(readBenchmarkCard(classId, read, [cell.studentId])?.tested).toBe('0 of 1 tested');
});
