import { expect, it } from 'vitest';
import { toAssessmentId, toClassId } from '../../../data-api/ids.ts';
import { answeredOf, isHeldChanged, NO_QUIZ, READING, settledHeld, startedQuiz, triedHeld } from '../model/held.ts';
import type { MadeOn } from '../model/problems.ts';

const [classId, id] = [toClassId('c1'), toAssessmentId('a1')];
const on: MadeOn = { classId, scoring: 'points', competencyIds: [], isAlone: true, due: '', answered: [] };
const making = startedQuiz(on);
const started = { ...NO_QUIZ, making };

it('holds the save while a quiz is being read or isn’t finished, and lets work with no quiz through', () => {
  expect(triedHeld(READING, on, id).mayBeSaved).toBe(false);
  expect(triedHeld(NO_QUIZ, on, id).mayBeSaved).toBe(true);
  const stopped = triedHeld(started, on, null);
  expect([stopped.mayBeSaved, stopped.held.making?.isTried]).toEqual([false, true]);
});

it('saves nothing over a quiz changed elsewhere until the teacher picks one', () => {
  if (!NO_QUIZ.opened) throw new Error('no quiz');
  const [mine, theirs] = [making.quiz, startedQuiz(on).quiz];
  const opened = { ...NO_QUIZ.opened, isSaved: true, savedAt: 'then', isStale: true, theirs, theirsAt: 'now' };
  const held = { opened, making, base: mine };
  expect(triedHeld(held, on, id).mayBeSaved).toBe(false);
  const kept = settledHeld(classId, id, held, true);
  expect([kept.making?.quiz, kept.opened?.savedAt, kept.opened?.isStale]).toEqual([mine, 'now', false]);
  const taken = settledHeld(classId, id, held, false);
  expect([taken.making?.quiz, isHeldChanged(taken), answeredOf(taken)]).toEqual([theirs, false, []]);
});
