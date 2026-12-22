import { expect, test } from 'vitest';
import { categoryWords, gradeWords, linePlaces } from '../model/nameCard.ts';

const grade = (text: string) => ({ text, level: 3 });

test('says the grade as the class shows it, with its word in a Proficiency class', () => {
  expect(gradeWords({ grade: grade('3.1'), word: 'Proficient' })).toBe('Proficient (3.1)');
  expect(gradeWords({ grade: grade('B 78%'), word: '' })).toBe('B 78%');
  expect(gradeWords({ grade: { text: '', level: 0 }, word: '' })).toBe('No Evidence');
});

test('reads the categories out with their share, graded or not', () => {
  const categories = [
    { name: 'Tests', share: 60, grade: grade('78%'), fill: 78 },
    { name: 'Projects', share: 40, grade: { text: '', level: 0 }, fill: 0 },
  ];
  expect(categoryWords(categories)).toBe('Tests 78%, 60% of the grade; Projects not yet graded, 40% of the grade');
});

test('draws the line inside its edges, higher for a higher grade', () => {
  const line = [
    { across: 0, up: 0 },
    { across: 1 / 3, up: 0.5 },
    { across: 1, up: 1 },
  ];
  expect(linePlaces(line)).toEqual([
    { x: 4, y: 30 },
    { x: 36, y: 17 },
    { x: 100, y: 4 },
  ]);
});
