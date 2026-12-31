import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { readSavedComment } from '../../../data-api/commentSaved.ts';
import {
  approve,
  changeSentence,
  endTyping,
  generate,
  moveSentence,
  rate,
  removeSentence,
  say,
  switchHabit,
  writeSentence,
} from '../model/act.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk } from '../model/desk.ts';
import { habitsIn } from '../model/habits.ts';
import { PLACE } from './made.ts';
import { begin, saveCommentChange } from './stand.ts';

vi.mock(import('../../../data-api/commentSaved.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).savedDoor,
}));
vi.mock(import('../../../data-api/commentFacts.ts'), async load => ({
  ...(await load()),
  ...(await import('./stand.ts')).factsDoor,
}));

beforeAll(loadCommentEngine);
beforeEach(() => begin());

function desk(): Desk {
  const now = readDesk(PLACE);
  if (!now) throw new Error('There is no desk.');
  return now;
}
const words = () => readSavedComment(PLACE).words;
const at = (find: (row: Desk['rows'][number]) => boolean) => desk().rows.findIndex(find);

it('Generate Again keeps all the teacher put in: typed, two changed in one part, quoted, picked (K14)', () => {
  saveCommentChange(PLACE, { habits: { completes: 4, ready: 4, others: 4, part: 2, feedback: 2, devices: 4 } });
  generate(desk());
  changeSentence(
    desk(),
    at(({ step }) => step === 'habits'),
    'My own habits',
  );
  changeSentence(
    desk(),
    at(({ step }) => step === 'overall'),
    'My own strength.',
  );
  writeSentence(desk(), 'yours', 'She sings.');
  say(desk(), { box: 'next', fact: 'comp:sig' });
  const picked = desk()
    .rows.filter(({ isPicked }) => isPicked)
    .map(({ text }) => text);
  const before = words();
  expect(generate(desk())).toMatchObject({ words: 'Replaced, with 4 sentences from the earlier comment.' });
  expect(words()).not.toBe(before);
  for (const text of ['My own habits.', 'My own strength.', 'She sings.', ...picked]) expect(words()).toContain(text);
  expect(picked).toHaveLength(1);
});

/** A comment the teacher typed, as it is read back when the page opens. */
const typedBefore = (text: string) =>
  saveCommentChange(PLACE, { words: text, record: { v: 1, sentences: [], teacher_text: [text] } });
const NAMES_BEST = /best piece|highest score|scored highest/;

it('names no second best piece beside the one the teacher typed, on any press (K14)', () => {
  for (const best of [
    'Her map quiz was her strongest assessment yet.',
    'Noor’s best piece so far is the quiz.',
    'She scored highest on her map quiz.',
  ]) {
    const typed = ['She enjoyed the energy unit.', best, 'She is learning to focus.'];
    typedBefore(typed.join(' '));
    for (let press = 0; press < 8; press += 1) {
      generate(desk());
      for (const own of typed) expect(words()).toContain(own);
      expect(words().replace(best, '')).not.toMatch(NAMES_BEST);
    }
  }
  expect(desk().rows.length).toBeGreaterThan(3);
});

it('still names the best piece beside typed words that name none (K14)', () => {
  for (const typed of ['She does her best work in the morning.', 'Her essay was among her strongest pieces.']) {
    typedBefore(typed);
    generate(desk());
    expect(words()).toContain(typed);
    expect(words()).toMatch(NAMES_BEST);
  }
});

it('says how many sentences it kept, and a new version only when it kept none (K15)', () => {
  generate(desk());
  expect(generate(desk())).toMatchObject({ words: 'Replaced with a new version.' });
  typedBefore('She sings.');
  expect(generate(desk())).toMatchObject({ words: 'Replaced, with 1 sentence from the earlier comment.' });
  typedBefore('She sings. She paints. She draws.');
  expect(generate(desk())).toMatchObject({ words: 'Replaced, with 3 sentences from the earlier comment.' });
  // Nobody recorded whose this one is, so it goes and nothing was kept.
  saveCommentChange(PLACE, { words: 'She sings well.', record: { v: 1, sentences: [] } });
  expect(generate(desk())).toMatchObject({ words: 'Replaced with a new version.' });
  expect(words()).not.toContain('She sings well.');
});

it('drafts nothing for a student with no marks (K18)', () => {
  begin({ grade: { ...desk().facts.grade, marked: { mine: 0, all: 5 } } });
  expect(generate(desk())).toBe('noMarks');
  expect(words()).toBe('');
});

it('any change takes the approval off, and Undo brings back the words alone (M7 M23)', () => {
  generate(desk());
  const first = words();
  expect(approve(PLACE)).toBe('approved');
  expect(desk().isApproved).toBe(true);
  const told = removeSentence(desk(), 0);
  expect([desk().isApproved, words() === first]).toEqual([false, false]);
  told.undo?.();
  expect([desk().isApproved, words()]).toEqual([false, first]);
});

it('saves what is typed to the student it was typed for, and reads it back into sentences (K20 K22)', () => {
  generate(desk());
  const begun = desk();
  const told = endTyping(begun, `${begun.words} A new one.`);
  expect(desk().rows.at(-1)).toMatchObject({ text: 'A new one.', isEdited: true, step: null });
  expect(desk().rows.slice(0, -1)).toEqual(begun.rows);
  told?.undo?.();
  expect(words()).toBe(begun.words);
});

it('emptying a sentence leaves it, and moving one keeps every word (F12 F24)', () => {
  generate(desk());
  const before = words();
  changeSentence(desk(), 1, '  ');
  expect(words()).toBe(before);
  const second = desk().rows[1]?.id;
  moveSentence(desk(), 1, 2);
  expect(desk().rows[2]?.id).toBe(second);
  expect(moveSentence(desk(), 1, 1)).toBeNull();
});

it('a rating rewrites the habits Generate wrote, never one the teacher changed (H13)', () => {
  rate(desk(), 'completes', 4);
  generate(desk());
  rate(desk(), 'part', 4);
  expect(desk().rows.flatMap(habitsIn)).toEqual(['completes', 'part']);
  changeSentence(
    desk(),
    at(row => habitsIn(row).length > 0),
    'My own habits.',
  );
  const mine = words();
  rate(desk(), 'part', 1);
  expect([words(), readSavedComment(PLACE).habits]).toEqual([mine, { completes: 4, part: 1 }]);
});

it('a habit switched off stays out after Generate (H10)', () => {
  saveCommentChange(PLACE, { habits: { completes: 4, part: 4 } });
  generate(desk());
  switchHabit(desk(), 'part', false);
  generate(desk());
  expect(desk().rows.flatMap(habitsIn)).toEqual(['completes']);
});

it('names a piece below the top mark, which stands through Generate and stops no approval (G7)', () => {
  generate(desk());
  expect(say(desk(), { box: 'best', fact: 'work:w1' })).toMatchObject({ words: 'Named instead.' });
  generate(desk());
  expect(words()).toContain('Map Quiz');
  expect(approve(PLACE)).toBe('approved');
});
