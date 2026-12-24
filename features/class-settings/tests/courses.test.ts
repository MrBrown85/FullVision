import { expect, it } from 'vitest';
import { courseCounts, findCourses } from '../model/courses.ts';

const course = (name: string, subject: string) => ({
  key: name,
  name,
  subject,
  grade: 10,
  competencies: 1,
  folders: 2,
});
const many = Array.from({ length: 21 }, (_, at) => course(`Course ${at}`, 'Arts Education'));

it('finds a course whatever its accents, under its subject in a long list (K6)', () => {
  const { isLong, groups } = findCourses([...many, course('Français langue 10', 'Languages')], 'FRANCAIS');
  expect([isLong, groups.map(({ subject }) => subject)]).toEqual([true, ['Languages']]);
  expect(findCourses(many.slice(0, 3), '').groups).toHaveLength(1);
  expect(courseCounts(course('Art', 'Arts Education'))).toBe('1 Competency · 2 Folders');
});
