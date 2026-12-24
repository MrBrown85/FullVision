import { expect, it, vi } from 'vitest';
import type { Reflection } from '../../../data-api/reflection.ts';
import { answerSent, reflectionKept, reflectionOf, reportNoteLeft } from '../model/reflection.ts';
import { cell } from './made.ts';

const made = (more: Partial<Reflection> = {}): Reflection => ({
  id: 'r1',
  day: 'Nov 4',
  daysAfter: 1,
  makesSense: false,
  question: 'What is a variable?',
  plan: '',
  wentWell: '',
  answer: null,
  makesSenseNow: false,
  followUp: '',
  followUpAnswer: null,
  isWaiting: true,
  isKept: false,
  ...more,
});

it('has the question with a box for the answer, then the reply with room for a second (N27, N28, N31)', () => {
  expect(reflectionOf(made(), 'Leo')).toMatchObject({
    when: 'Nov 4, the day after you returned it',
    sense: 'Not sure about the feedback',
    lines: [{ by: 'Leo asks:', words: 'What is a variable?' }],
    answer: { who: 'Only Leo sees your answer.' },
    keeps: '',
  });
  const again = made({ answer: { words: 'What you change.', day: 'Nov 5' }, followUp: 'Which one?' });
  expect(reflectionOf(again, 'Leo')?.lines.map(({ by }) => by)).toEqual([
    'Leo asks:',
    'You answered Nov 5:',
    'Leo is still not sure and asks:',
  ]);
  const plain = made({ makesSense: true, plan: 'Label it.', isWaiting: false });
  expect(reflectionOf(plain, 'Leo')).toMatchObject({ answer: null, keeps: 'Save as Observation' });
});

it('sends no blank answer, and says so when one doesn’t go (N29)', async () => {
  const send = vi.fn(async () => 'failed' as const);
  expect(await answerSent(cell.classId, 'r1', '  ', send)).toBe('Write an answer first.');
  expect(send).not.toHaveBeenCalled();
  expect(await answerSent(cell.classId, 'r1', 'Yes', send)).toBe('The answer couldn’t be sent. Try again.');
  expect(reflectionKept(cell, () => true)).toBe('');
});

it('saves the Note for the Report only when it changed, and there is a score to save it with (N35)', () => {
  const typeNote = vi.fn(() => ({ saved: true }) as const);
  const setReportNote = vi.fn(() => ({ saved: true }) as const);
  const left = (text: string, isOff = false) =>
    reportNoteLeft(cell, text, {
      typeNote,
      setReportNote,
      readReportNote: () => ({ text: 'Used three sources', isOff }),
    });
  left('Used three sources ');
  left('Explained why', true);
  expect(typeNote).not.toHaveBeenCalled();
  left('Explained why');
  expect(typeNote).toHaveBeenCalledOnce();
});
