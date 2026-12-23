import { expect, it } from 'vitest';
import type { Marking } from '../../../data-api/marking.ts';
import type { Level } from '../../../data-api/marks.ts';
import type { GraderCard } from '../model/cards.ts';
import { cardsOf, hasLevelWords } from '../model/cards.ts';
import { BOX, madeMark, madeMarked, madeMarking, ROW, SIX } from './made.ts';

function cardOn(marking: Marking, level?: Level, key: number = level?.level ?? 0, locked = false): GraderCard {
  const mark = madeMark({ levels: level ? { [ROW]: level } : {}, locked });
  const [card] = cardsOf(marking, mark, madeMarked(key ? { keys: { [ROW]: key } } : {}), 'Ben');
  if (!card) throw new Error('No card.');
  return card;
}

const chosen = (card: GraderCard) => card.levels.filter(({ isChosen }) => isChosen);

it('gives each level its name and what the rubric says at it, in the class’s order (L3, L8)', () => {
  const { levels, barLabel } = cardOn(madeMarking());
  expect(levels.map(({ name, short }) => [name, short])).toEqual([
    ['Emerging', 'EMG'],
    ['Developing', 'DEV'],
    ['Proficient', 'PRF'],
    ['Extending', 'EXT'],
  ]);
  expect(levels[2]).toMatchObject({ tip: 'Proficient: Words at 3.', words: 'Words at 3.', number: '' });
  expect(barLabel).toBe('Level');
});

it('puts − and + on the chosen level alone, off where it can’t have one and while it is Missing (L28, L30, M4)', () => {
  expect(cardOn(madeMarking()).signs).toBe(null);
  const card = cardOn(madeMarking(), { level: 3, plusMinus: 1 });
  expect(chosen(card)).toMatchObject([{ name: 'Proficient', spoken: 'Proficient +' }]);
  expect(card.signs).toEqual({
    label: 'Fine-tune Proficient',
    minus: { label: 'Low Proficient', isOn: false, isOff: false },
    plus: { label: 'High Proficient', isOn: true, isOff: false },
  });
  expect(cardOn(madeMarking(), { level: 4, plusMinus: 0 }).signs).toMatchObject({
    minus: { isOff: false },
    plus: { isOff: true },
  });
  expect(cardOn(madeMarking(), { level: 1, plusMinus: 0 }).signs?.minus.isOff).toBe(true);
  expect(cardOn(madeMarking(), { level: 3, plusMinus: 0 }, 3, true).signs).toMatchObject({
    minus: { isOff: true },
    plus: { isOff: true },
  });
});

it('numbers and names a rubric’s own levels, says what each counts as, and gives them no − or + (L15, L16)', () => {
  const card = cardOn(SIX, { level: 3, plusMinus: 1 }, 5);
  expect(card.levels[0]).toMatchObject({
    number: '5',
    name: 'Proficient',
    level: 3,
    isChosen: true,
    tip: '5 Proficient (counts as Proficient +)',
    spoken: '5 Proficient (counts as Proficient +)',
  });
  expect(card).toMatchObject({ barLabel: 'Score', signs: null });
});

it('puts an Advanced rubric’s boxes under their level, and the number ticked on its button (L9, L10)', () => {
  const marking = madeMarking({ kind: 'advanced' });
  const card = (ticked: readonly (typeof BOX)[]) => cardsOf(marking, madeMark(), madeMarked({ ticked }), 'Ben')[0];
  expect(card([])?.checklist).toEqual({ text: 'Checklist', spoken: 'Checklist for Ideas, 0 ticked' });
  expect(card([BOX])?.checklist).toEqual({ text: '1', spoken: 'Checklist for Ideas, 1 ticked' });
  expect(card([BOX])?.levels[2]?.checks).toEqual([{ id: BOX, words: 'Clear', isTicked: true }]);
  expect(cardOn(madeMarking()).checklist).toBe(null);
});

it('shows a single-point rubric’s standard, and a competency’s code and words, Not Scored until a level is picked (L18, L21, L23)', () => {
  const single = madeMarking({ kind: 'singlePoint' });
  expect(cardOn(single)).toMatchObject({ words: 'Words at 3.', codes: ['CRT'], isNotScored: true });
  expect(cardOn(single, { level: 2, plusMinus: 0 }).isNotScored).toBe(false);
  expect(cardOn(madeMarking())).toMatchObject({ words: '', codes: [], isNotScored: false });
  const [row] = madeMarking().rows;
  const rows = row ? [{ ...row, words: 'Think it through.' }] : [];
  expect(cardOn(madeMarking({ kind: 'competencies', rows }))).toMatchObject({
    words: 'Think it through.',
    codes: ['CRT'],
    isNotScored: true,
  });
});

it('names the level alone when one of a single-point rubric is pointed at (L8)', () => {
  expect(cardOn(madeMarking({ kind: 'singlePoint' })).levels[2]?.tip).toBe('Proficient');
});

it('has words to show under the levels on a Standard rubric alone, and none on levels of its own (L33)', () => {
  expect(hasLevelWords(madeMarking())).toBe(true);
  expect(hasLevelWords({ ...madeMarking(), hasOwnLevels: true })).toBe(false);
  expect(hasLevelWords(madeMarking({ kind: 'advanced' }))).toBe(false);
  expect(hasLevelWords(madeMarking({ rows: [] }))).toBe(false);
});

it('has a Comment behind a button on a rubric, and boxes always there on the rest (N1, N2, N5, L18)', () => {
  const comments = { [ROW]: { comment: 'Add dates.', wentBeyond: 'Two sources.', own: 'You led this.' } };
  const on = (kind: Marking['kind'], more: Partial<Marking> = {}) =>
    cardsOf(madeMarking({ kind, ...more }), madeMark(), madeMarked({ comments }), 'Hannah')[0];
  expect(on('standard')).toMatchObject({
    isCommentClosed: true,
    comments: [
      { which: 'comment', label: 'Comment', spoken: 'Comment on Ideas', placeholder: 'Add a comment on Ideas' },
    ],
    ownLine: { label: 'Hannah Only:', text: 'You led this.' },
  });
  expect(on('singlePoint')).toMatchObject({
    isCommentClosed: false,
    comments: [
      { which: 'comment', label: 'Work On', spoken: 'Work On: Ideas', text: 'Add dates.' },
      { which: 'wentBeyond', label: 'Went Beyond', spoken: 'Went Beyond: Ideas', text: 'Two sources.' },
    ],
    ownLine: null,
  });
  expect(on('competencies')).toMatchObject({
    isCommentClosed: false,
    comments: [{ label: 'Comment (Optional)', spoken: 'Comment on Ideas', text: 'Add dates.' }],
  });
  expect(on('competencies', { takesComments: false })?.comments).toEqual([]);
});
