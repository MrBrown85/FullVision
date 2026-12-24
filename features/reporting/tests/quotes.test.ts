import { expect, it } from 'vitest';
import type { Answer } from '../../../data-api/commentVoice.ts';
import { quotable, quotesOf, withQuotes } from '../model/quotes.ts';
import { typedRow } from '../model/rows.ts';
import { madeFacts } from './made.ts';

const { name, pronouns } = madeFacts();
const NOOR = { name, pronouns };
const said = (text: string, more: Partial<Answer> = {}): Answer => ({
  key: 'good',
  text,
  standing: '',
  isPrivate: false,
  ...more,
});

it('never quotes what the student wrote to the teacher only (I2)', () => {
  expect(quotesOf(NOOR, said('I am tired.', { isPrivate: true }))).toEqual([]);
  expect(quotesOf(NOOR, said('By doing.', { key: 'learns' }))).toEqual([]);
});

it('quotes the first paragraph in the student’s exact words (I3 I23)', () => {
  expect(quotable(said('I ask good\nquestions\n\nand more'))).toBe('I ask good questions');
  expect(quotesOf(NOOR, said('I ask why!')).map(({ text }) => text)).toEqual([
    'Asked what she is good at as a learner, Noor wrote: “I ask why!”',
    'Noor named what she is good at as a learner: “I ask why!”',
  ]);
  expect(quotesOf(NOOR, said('maps'))[1]?.text).toMatch(/“maps”\.$/);
});

it('knows a quoted answer again after a reload, even one of several sentences (I24)', () => {
  const answer = said('I ask why. I listen.');
  const read = ['Noor named what she is good at as a learner: “I ask why.', 'I listen.”', 'Mine.'].map(text =>
    typedRow(text),
  );
  expect(withQuotes(read, NOOR, [answer]).map(({ words }) => words)).toEqual(['good', '']);
});
