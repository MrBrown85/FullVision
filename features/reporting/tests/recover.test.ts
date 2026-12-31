import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { recordOf } from '../model/desk.ts';
import { recoverRows } from '../model/recover.ts';
import { bankRow, classRow, compose, sentencesFor, typedRow } from '../model/rows.ts';
import { sentenceFor } from '../model/say.ts';
import { madeDesk, madeFacts } from './made.ts';

beforeAll(loadCommentEngine);
const LINES = { ...madeFacts().classLines, closing: 'Extra help is on Tuesday. Come by.' };

it('knows each sentence again from its record: the bank’s, a picked one, the class’s and the teacher’s (F20)', () => {
  const desk = madeDesk({ facts: { classLines: LINES } });
  const strength = sentenceFor(desk, { box: 'strength', fact: '' }, {});
  if (!strength) throw new Error('The bank has no strength for Noor.');
  const { rows, text } = compose([strength, typedRow('She is kind.'), classRow('closer', LINES.closing)]);
  const read = recoverRows(text, desk.context, recordOf(desk, rows));
  expect(read.map(row => [row.id.split(':')[0], row.isPicked, row.isEdited, row.isClassLine])).toEqual([
    [strength.id, true, false, false],
    ['text', false, true, false],
    ['class', false, false, true],
  ]);
});

it('takes a sentence for the teacher’s only when the record says so (F15)', () => {
  const { context } = madeDesk();
  expect(recoverRows('She sings well.', context, null)[0]?.isEarlier).toBe(true);
  const [own] = recoverRows('She sings well.', context, { teacher_text: ['She sings well.'] });
  expect(own).toMatchObject({ isEarlier: false, isEdited: true });
});

it('knows the bank’s sentence with old marks in it, and what it said then', () => {
  const then = madeDesk({ facts: { absent: 3, late: 0 } });
  const said = sentencesFor(then.context).find(
    ({ group, needs = [] }) => group === 'Attendance' && needs.includes('absentClasses'),
  );
  if (!said) throw new Error('The bank has no sentence for absences.');
  const { text } = bankRow(said, then.context);
  const now = madeDesk({ facts: { absent: 5, late: 0 } });
  const [row] = recoverRows(text, now.context, null);
  expect(row).toMatchObject({ text, isEdited: false, step: 'attendance' });
});

it('takes a typed sentence for the teacher’s though the bank has one that reads so, with these marks or others (K14)', () => {
  const { context } = madeDesk();
  const said = sentencesFor(context).find(({ id }) => id === 'n374');
  if (!said) throw new Error('The bank has no such sentence.');
  const { text: same } = bankRow(said, context);
  const other = same.replace('Research Poster', 'Map Quiz');
  expect(other).not.toBe(same);
  for (const text of [same, other]) {
    expect(recoverRows(text, context, { teacher_text: [text] })[0]).toMatchObject({ text, isEdited: true });
    expect(recoverRows(text, context, null)[0]).toMatchObject({ text, isEdited: false });
  }
});
