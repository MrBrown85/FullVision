import { beforeAll, expect, it } from 'vitest';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { setStatus } from '../../../data-api/marks.ts';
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
