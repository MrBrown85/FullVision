import { beforeAll, expect, it } from 'vitest';
import { commentBank, loadCommentEngine } from '../../../data-api/commentEngine.ts';
import {
  bankRow,
  compose,
  ended,
  inParagraphs,
  isTheirs,
  pickedTexts,
  sentencesFor,
  teacherTexts,
  typedRow,
} from '../model/rows.ts';
import { madeDesk } from './made.ts';

beforeAll(loadCommentEngine);

it('names the student in whichever sentence comes first, and leaves the teacher’s words alone (K32)', () => {
  const { context } = madeDesk();
  const [first, second] = sentencesFor(context)
    .filter(sentence => sentence.text.startsWith('{He}') && commentBank().fits(sentence, context))
    .slice(0, 2)
    .map(sentence => bankRow(sentence, context));
  if (!first || !second) throw new Error('The bank has no such sentences.');
  const typed = typedRow('Well done.');
  const said = compose([typed, first, second]).rows.map(({ text }) => text);
  expect(said[0]).toBe('Well done.');
  expect(said[1]).toMatch(/^Noor /);
  expect(said[2]).toMatch(/^She /);
  expect(compose([second, first]).rows[0]?.text).toMatch(/^Noor /);
});

it('records whose each sentence is (F2, K14)', () => {
  const typed = typedRow('Mine.');
  const picked = { ...typedRow('Picked.'), step: 'overall', drafted: 'Picked.', isEdited: false, isPicked: true };
  const plain = { ...picked, text: 'The bank’s.', isPicked: false };
  expect([typed, picked, plain].map(isTheirs)).toEqual([true, true, false]);
  expect(teacherTexts([typed, picked, plain])).toEqual(['Mine.']);
  expect(pickedTexts([typed, picked, plain])).toEqual(['Picked.']);
});

it('ends a sentence, and keeps the teacher’s paragraphs', () => {
  expect([ended(' Well  done '), ended('Is it?'), ended('')]).toEqual(['Well done.', 'Is it?', '']);
  const rows = ['One.', 'New.', 'Two.'].map(text => typedRow(text));
  expect(inParagraphs(rows, 'One.\n\nTwo.')).toBe('One. New.\n\nTwo.');
});
