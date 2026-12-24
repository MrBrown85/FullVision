import { expect, it } from 'vitest';
import { toAssessmentId, toBulletinId, toStudentId } from '../../../data-api/ids.ts';
import type { ToGradeView } from '../model/inbox.ts';
import type { InboxOn } from '../model/middleRow.ts';
import { bulletinsShape, dropWords, fitNotes, fitTiles, linesIn, openNow, stacksLeftOut } from '../model/middleRow.ts';

const room = { windowHeight: 900, top: 250, across: 760, isStacked: false };
const on: InboxOn = { hasInbox: true, mode: 'stacks', isOpen: false, isAdding: false, isOver: false };
const QUIET: ToGradeView = {
  groups: [],
  stacks: [],
  piles: [],
  upcoming: [],
  questions: [],
  button: 'none',
  returnAll: '',
  unsure: '',
  isQuiet: true,
};
const stack = (id: string, isQuiz = false): ToGradeView['stacks'][number] => ({
  assessmentId: toAssessmentId(id),
  title: id,
  count: 1,
  behind: 0,
  isLate: false,
  isNew: false,
  isQuiz,
  sheet: { kind: 'none', studentId: toStudentId('ana'), pageId: null },
  name: '',
  under: '',
  spoken: '',
});

it('is one line with nothing waiting, but not in Roll Call, or under files, or in a class with no Inbox (M1 P3)', () => {
  const isLine = (change: Partial<InboxOn>) => fitTiles(room, 'strip', QUIET, { ...on, ...change }).isLine;
  expect(isLine({})).toBe(true);
  expect([isLine({ mode: 'rollcall' }), isLine({ isOver: true }), isLine({ hasInbox: false })]).toEqual([
    false,
    false,
    false,
  ]);
});

it('counts the stacks there is no room for, and keeps only a stack with work open (D6 G8)', () => {
  const view = { ...QUIET, isQuiet: false, stacks: Array.from({ length: 40 }, (_, i) => stack(`w${i}`)) };
  const { stacks } = fitTiles({ ...room, windowHeight: 700 }, 'strip', view, on);
  expect(stacksLeftOut(view, stacks, false)).toBe(40 - (stacks?.places ?? 0));
  expect([stacksLeftOut(view, stacks, true), linesIn(view, stacks, 300)]).toEqual([0, 0]);
  expect([openNow(view, toAssessmentId('w3')), openNow(view, toAssessmentId('gone'))]).toEqual(['w3', null]);
  expect(openNow({ ...view, stacks: [stack('quiz', true)] }, toAssessmentId('quiz'))).toBe(null);
  expect(dropWords('Light Lab')).toBe('Drop to Add to Light Lab');
});

it('shows bulletins as notes from 580 px across, and as many as fit (W1 W4)', () => {
  const words = { kind: '', until: '', words: '', time: '', seen: '', spoken: '' };
  const note = { id: toBulletinId('b1'), isReminder: false, isPhoto: false, isNew: false, isPosted: true, ...words };
  const notes = Array.from({ length: 5 }, () => note);
  const tile = { state: 'notes', notes, reach: '', needsLook: false } as const;
  expect([bulletinsShape(tile, 579), bulletinsShape(tile, 580)]).toEqual(['rows', 'notes']);
  expect(fitNotes(tile, 'notes', room, 240)).toEqual({ columns: 3, shown: 3, more: 2 });
  expect(fitNotes(tile, 'rows', room, 200)).toEqual({ columns: 1, shown: 3, more: 0 });
});
