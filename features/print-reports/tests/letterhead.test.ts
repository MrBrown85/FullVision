import { expect, it } from 'vitest';
import { firstReportChoices } from '../model/choices.ts';
import { continuedLine, letterhead } from '../model/letterhead.ts';
import { madeCard } from './made.ts';

const { letterhead: first } = firstReportChoices();
const card = madeCard();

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
