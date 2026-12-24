import { expect, it } from 'vitest';
import { firstReportChoices } from '../model/choices.ts';
import { continuedLine, letterhead } from '../model/letterhead.ts';
import { madeCard } from './made.ts';

const { letterhead: first } = firstReportChoices();
const card = madeCard();

it('names the school, class, block and report, then the student and the details', () => {
  expect(letterhead(card, 'Term 1', first)).toEqual({
    title: 'Hill Secondary · Science 8 · Block A · Term 1',
    name: 'Ana One',
    details: [
      { label: 'Term', value: 'Sep 8 – Nov 27, 2026' },
      { label: 'Teacher', value: 'M. Teacher' },
      { label: 'Student No.', value: '100200' },
    ],
    hasStudentPageCode: false,
  });
});

it('says the term’s own name when the report has another', () => {
  expect(letterhead(card, 'Report 1', first).details[0]?.value).toBe('Term 1 · Sep 8 – Nov 27, 2026');
});

it('leaves out what is switched off, and a code no student could use', () => {
  const none = { ...first, school: false, teacher: false, termDates: false, studentNumber: false };
  expect(letterhead(card, 'Term 1', { ...none, studentPageCode: true })).toMatchObject({
    title: 'Science 8 · Block A · Term 1',
    details: [],
    hasStudentPageCode: false,
  });
});

it('starts each later side with the name as the letterhead has it', () => {
  expect(continuedLine(card, { ...first, name: 'first' })).toBe('Anastasia One · Science 8 · Block A (continued)');
});
