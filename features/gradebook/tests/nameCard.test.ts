import { expect, test } from 'vitest';
import { toClassId, toStudentId } from '../../../data-api/ids.ts';
import { categoryWords, gradeWords, linePlaces, nameCardAt } from '../model/nameCard.ts';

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

test('gives the card whole, in the web card’s words and places (D4 D5)', () => {
  const said = {
    grade: grade('B 78%'),
    word: '',
    move: { isUp: true, words: '5% Since Oct 26' },
    line: [
      { across: 0, up: 0 },
      { across: 1, up: 1 },
    ],
    categories: [{ name: 'Tests', share: 100, grade: grade('78%'), fill: 78 }],
    missing: [
      { title: 'Lab', day: 'Oct 10', gain: 4 },
      { title: 'Quiz', day: 'Oct 12', gain: null },
    ],
    more: 3,
    withAll: { words: 'With All 5 Handed In', grade: grade('B 82%') },
  };
  const card = nameCardAt(toClassId('c1'), toStudentId('mateo'), { readStudentCard: () => said });
  expect(card).toMatchObject({
    said,
    grade: 'B 78%',
    bars: 'Tests 78%, 100% of the grade',
    shares: ['100%'],
    places: [
      { x: 4, y: 30 },
      { x: 100, y: 4 },
    ],
    lineSize: { width: 104, height: 34 },
    lineWords: 'The grade over the year',
    missingHead: 'Missing Work',
    gainsHead: 'If Handed In',
    gains: ['+4%', ''],
    more: '3 More',
  });
  // A Proficiency class can't tell what a piece would add, and a card with it all listed says no more.
  const plain = { ...said, more: 0, missing: [{ title: 'Lab', day: 'Oct 10', gain: null }] };
  const without = nameCardAt(toClassId('c1'), toStudentId('mateo'), { readStudentCard: () => plain });
  expect(without).toMatchObject({ gainsHead: '', gains: [''], more: '' });
});
