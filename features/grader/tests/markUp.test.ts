import { expect, it } from 'vitest';
import { toMarkId, toPageId } from '../../../data-api/ids.ts';
import type { PageMark } from '../../../data-api/pageMarks.ts';
import {
  afterSave,
  lineFrom,
  lineTo,
  marked,
  markKeyDoes,
  markUnder,
  markUpOf,
  noteAt,
  noteLeft,
  NOTHING_MARKED,
  notesIn,
  sidesOf,
  placeOn,
  signAt,
  stepped,
  without,
} from '../model/markUp.ts';

const [ONE, TWO] = [toPageId('page-1'), toPageId('page-2')];
const id = (name: string) => toMarkId(name);
const tick = (name: string, x: number, y: number): PageMark => signAt('tick', 'green', id(name), { x, y });

it('finds the place on the page under the pointer however it is turned (H18)', () => {
  // A page 200 by 400, its middle at 500, 500. A place a quarter across and an eighth down.
  const at = { x: 0.25, y: 0.125 };
  const [across, down] = [-50, -150];
  const seen = { 0: [across, down], 90: [-down, across], 180: [-across, -down], 270: [down, -across] };
  for (const [turn, [x = 0, y = 0]] of Object.entries(seen))
    expect(
      placeOn({ middle: { x: 500, y: 500 }, width: 200, height: 400 }, { x: 500 + x, y: 500 + y }, Number(turn)),
      turn,
    ).toEqual(at);
});

it('rubs out the last made of the marks under it, a line anywhere along it (H6)', () => {
  const line = lineTo(lineFrom('pen', 'red', id('line'), { x: 0.1, y: 0.1 }), { x: 0.5, y: 0.1 });
  const marks = [line, tick('tick', 0.3, 0.1)];
  expect(markUnder(marks, { x: 0.3, y: 0.1 }, 1.3)).toBe('tick');
  expect(markUnder(marks, { x: 0.45, y: 0.105 }, 1.3)).toBe('line');
  expect(markUnder(marks, { x: 0.45, y: 0.3 }, 1.3)).toBe(null);
  expect(without(marks, [id('tick')])).toEqual([line]);
  expect(lineTo(line, { x: 0.501, y: 0.1 })).toBe(line);
});

it('keeps no empty note, and numbers the rest (H7 H8 H9)', () => {
  expect(noteAt(id('a'), { x: 0.2, y: 0.2 }, '  ')).toBe(null);
  const note = noteAt(id('a'), { x: 0.2, y: 0.2 }, ' Label the axes. ');
  expect(note).toMatchObject({ type: 'note', text: 'Label the axes.' });
  const notes = note ? notesIn([tick('t', 0, 0), note, { ...note, id: id('b') }]) : [];
  expect(notes.map(({ number, removes }) => [number, removes])).toEqual([
    [1, 'Remove Note 1'],
    [2, 'Remove Note 2'],
  ]);
  const right = { at: { x: 0.9, y: 0.5 } };
  expect([sidesOf(right, 0), sidesOf(right, 180)]).toEqual([{ 'data-left': true }, {}]);
  const foot = { at: { x: 0.1, y: 0.95 } };
  expect([0, 90, 180, 270].map(turn => sidesOf(foot, turn))).toEqual([
    { 'data-up': true },
    {},
    { 'data-left': true },
    { 'data-left': true, 'data-up': true },
  ]);
});

it('keeps a note left half typed, once however often it is left, and none with no words (H8 H8a)', () => {
  const marks = [tick('a', 0.1, 0.1)];
  const begun = { id: id('note'), page: ONE, at: { x: 0.5, y: 0.5 } };
  const once = noteLeft(marks, begun, ' Label both ');
  expect(once).toEqual([...marks, { id: id('note'), type: 'note', text: 'Label both', at: { x: 0.5, y: 0.5 } }]);
  expect(noteLeft(once ?? [], begun, 'Label both axes')).toMatchObject([{ id: 'a' }, { text: 'Label both axes' }]);
  expect(noteLeft(marks, begun, '  ')).toBe(null);
});

it('undoes and does again on the page last marked, and no further back than the tools (H10)', () => {
  const [old, a, b] = [tick('old', 0, 0), tick('a', 0.2, 0.2), tick('b', 0.4, 0.4)];
  const first = marked(NOTHING_MARKED, ONE, [old], [old, a]);
  const second = marked(first, TWO, [], [b]);
  const undone = stepped(second, 'undo');
  expect(undone?.pages[TWO]?.now).toEqual([]);
  expect(undone?.pages[ONE]?.now).toEqual([old, a]);
  expect(undone && stepped(undone, 'undo')).toBe(null);
  expect(undone && stepped(undone, 'redo')?.pages[TWO]?.now).toEqual([b]);
  expect(stepped(NOTHING_MARKED, 'undo')).toBe(null);
});

it('takes another device’s marks when it saved first, and says why others weren’t kept (H13 H14)', () => {
  const mine = marked(NOTHING_MARKED, ONE, [], [tick('mine', 0, 0)]);
  const theirs = [tick('theirs', 0.5, 0.5)];
  const after = afterSave(mine, ONE, { result: 'changed', marks: theirs });
  expect(after.pages[ONE]?.now).toEqual(theirs);
  expect(after.said).toBe('These marks were changed somewhere else. The newest are shown.');
  expect(stepped(after, 'undo')).toBe(null);
  expect(afterSave(mine, ONE, { result: 'saved', marks: [] })).toBe(mine);
  expect(afterSave(mine, ONE, { result: 'gone', marks: [] }).said).toMatch(/no longer handed in/);
  const refused = (['off', 'failed'] as const).map(result => afterSave(mine, ONE, { result, marks: [] }));
  expect(refused.map(({ pages }) => pages)).toEqual([mine.pages, mine.pages]);
  expect(new Set(refused.map(({ said }) => said)).size).toBe(2);
  expect(refused.every(({ said }) => said)).toBe(true);
});

it('says who sees the marks (H11)', () => {
  expect(markUpOf('onReturn', 'Mia')).toEqual({
    chip: 'Shown on Return',
    tip: 'Mia sees these marks and notes when you return the work.',
  });
  expect(markUpOf('never', 'Mia').chip).toBe('Not Shown');
});

it('has M, H, Escape and Undo only where nothing is being typed (T9 T15)', () => {
  const key = (name: string, at = {}, held = {}) =>
    markKeyDoes(
      name,
      { focus: 'card', isTyping: false, isDown: true, ...at },
      { hasShift: false, hasCommand: false, ...held },
    );
  expect([key('m'), key('h'), key('Escape')]).toEqual(['toggle', 'hand', 'close']);
  expect([key('z', {}, { hasCommand: true }), key('y', {}, { hasCommand: true })]).toEqual(['undo', 'redo']);
  expect(key('m', { isDown: false })).toBe('toggle');
  expect(['h', 'Escape'].map(each => key(each, { isDown: false }))).toEqual([null, null]);
  expect(['m', 'Escape'].map(each => key(each, { isTyping: true }))).toEqual([null, null]);
  expect(key('Escape', { focus: 'question' })).toBe(null);
});
