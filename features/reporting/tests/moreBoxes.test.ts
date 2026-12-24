import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { sheetOf } from '../model/lines.ts';
import { mayUseLine, otherBox } from '../model/moreBoxes.ts';
import { madeDesk, madeFacts } from './made.ts';

beforeAll(loadCommentEngine);

it('marks an answer to the teacher only Private, with nothing to quote (I2)', () => {
  const answers = [
    { key: 'good', text: 'Maps', standing: '', isPrivate: false },
    { key: 'private', text: 'I am worried.', standing: '', isPrivate: true },
  ] as const;
  const { facts, head } = otherBox(sheetOf({ ...madeDesk(), answers }), 'voice', []);
  expect(head).toBe('About Me');
  expect(facts.map(({ say, chips }) => [say?.fact, chips[0]?.text])).toEqual([
    [undefined, undefined],
    ['good', undefined],
    [undefined, 'Private'],
  ]);
});

it('says how many habits are rated, and lists the low ones as next steps, lowest first (H7 J6)', () => {
  const sheet = sheetOf(madeDesk({ habits: { completes: 3, part: 1, others: 4 } }));
  expect(otherBox(sheet, 'habits', []).head).toBe('3 of 6 Rated');
  expect(
    otherBox(sheet, 'next', [])
      .facts.slice(0, 2)
      .map(({ name, value }) => [name, value]),
  ).toEqual([
    ['Takes Part', 'Rarely'],
    ['Completes Work', 'Usually'],
  ]);
});

it('offers the late work line only to a student with missing work (J16)', () => {
  const classLines = { ...madeFacts().classLines, late: 'Late work is fine.' };
  expect(mayUseLine(madeDesk({ facts: { classLines } }), 'late')).toBe(false);
  const notHandedIn = { count: 1, titles: ['Essay'], groups: [] };
  expect(mayUseLine(madeDesk({ facts: { classLines, notHandedIn } }), 'late')).toBe(true);
});
