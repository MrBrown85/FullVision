import { expect, it } from 'vitest';
import { toPinId } from '../../../data-api/ids.ts';
import type { Pin } from '../../../data-api/pins.ts';
import type { WritingRun } from '../../../data-api/writing.ts';
import { cardTops, draftKept, inOrder, passageOf, piecesOf, pinGone, sentenceAt } from '../model/pins.ts';

const pin = (id: string, start: number, end: number, text = 'Say more.'): Pin => ({
  id: toPinId(id),
  start,
  end,
  text,
});
const run = (text: string, start: number): WritingRun => ({
  text,
  start,
  isBold: false,
  isItalic: false,
  isUnderlined: false,
  raised: 'none',
  highlight: 'none',
  isLink: false,
});

it('pins to the words selected less their spaces, or to the sentence pressed (G1 G2)', () => {
  const words = 'Heat moves 🔥 fast. It melts ice!\nNext line';
  expect(passageOf(words, 4, 13)).toEqual({ start: 5, end: 12 });
  expect(passageOf(words, 4, 5)).toBe(null);
  // An emoji is one character, as the server counts it.
  const [first, second] = [sentenceAt(words, 11), sentenceAt(words, 20)];
  const said = (at: ReturnType<typeof sentenceAt>) => at && Array.from(words).slice(at.start, at.end).join('');
  expect([said(first), said(second)]).toEqual(['Heat moves 🔥 fast.', 'It melts ice!']);
  expect(said(sentenceAt(words, 36))).toBe('Next line');
});

it('numbers comments by where their words are, and cuts a run where they start and end (G3 G4)', () => {
  const pins = inOrder([pin('b', 8, 14), pin('a', 5, 10)]);
  expect(pins.map(({ id, number }) => [id, number])).toEqual([
    ['a', 1],
    ['b', 2],
  ]);
  const pieces = piecesOf(run('0123456789', 5), pins);
  expect(pieces.map(({ text, start, pins: on, numbers }) => [text, start, on, numbers.map(n => n.number)])).toEqual([
    ['012', 5, ['a'], []],
    ['34', 8, ['a', 'b'], [1]],
    ['5678', 10, ['b'], [2]],
    ['9', 14, [], []],
  ]);
  expect(pieces.map(({ isStart, isEnd }) => [isStart, isEnd])).toEqual([
    [true, false],
    [true, true],
    [false, true],
    [false, false],
  ]);
});

it('keeps cards level with their words, 8 px apart (G3)', () => {
  const card = (words: number, height: number) => ({ words, height });
  expect(cardTops([card(10, 50), card(20, 30), card(400, 30)])).toEqual([10, 68, 400]);
});

it('keeps no new comment without words, and one emptied goes (G6)', () => {
  const [mine, made] = [pin('a', 0, 4), toPinId('made')];
  const written = { start: 5, end: 9, text: ' Units? ' };
  expect(draftKept({ ...written, id: null, text: '  ' }, made)).toBe(null);
  expect(draftKept({ ...written, id: null }, made)?.([mine])).toEqual([mine, pin('made', 5, 9, 'Units?')]);
  expect(draftKept({ ...mine, text: 'Why?' }, made)?.([mine])).toEqual([pin('a', 0, 4, 'Why?')]);
  expect(draftKept({ ...mine, text: '' }, made)?.([mine])).toEqual([]);
  expect(pinGone(mine.id)([mine])).toEqual([]);
});
