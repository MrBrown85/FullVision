import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toCompetencyId } from '../../../data-api/ids.ts';
import {
  answeredOf,
  isHeldChanged,
  isTypedOn,
  NO_QUIZ,
  placedOn,
  READING,
  settledHeld,
  startedQuiz,
  triedHeld,
} from '../model/held.ts';
import { added, changeQuestion, copied, undone } from '../model/making.ts';
import type { Making } from '../model/making.ts';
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

const [plan, talk] = [toCompetencyId('plan'), toCompetencyId('talk')];
/** What each question counts toward, with these competencies on the form. */
const onForm = (now: Making, ...competencyIds: readonly (typeof plan)[]) => {
  const { held } = placedOn({ held: { ...NO_QUIZ, making: now }, started: null }, { competencyIds });
  if (!held.making) throw new Error('no quiz');
  return { now: held.making, ids: held.making.quiz.questions.map(({ competencyId }) => competencyId) };
};

it('counts a question started before any competency was chosen toward the one chosen since', () => {
  expect(onForm(making).ids).toEqual([null]);
  const first = onForm(making, plan);
  expect(first.ids).toEqual([plan]);
  // It stays there as another is chosen, and goes to that one when its own is taken off.
  const both = onForm(first.now, talk, plan);
  expect(both.ids).toEqual([plan]);
  expect(onForm(both.now, talk).ids).toEqual([talk]);
  // Two started so are spread, as new questions are, and Undo leaves neither out.
  const two = copied(making, making.quiz.questions[0]?.key ?? '');
  expect(onForm(two, plan, talk).ids).toEqual([plan, talk]);
  expect(onForm(undone(two), plan).ids).toEqual([plan]);
});

it('leaves what the teacher chose, and every question of a quiz already made', () => {
  const { now } = onForm(making, plan);
  const question = now.quiz.questions[0];
  if (!question) throw new Error('no question');
  const off = changeQuestion(now, { ...question, competencyId: null });
  expect(onForm(off, plan, talk).ids).toEqual([null]);
  const kept = { ...making, unplaced: [] };
  expect(onForm(kept, plan).ids).toEqual([null]);
  expect(onForm(added(kept, 'text', on), plan).ids).toEqual([null, plan]);
});

it('says nothing was typed on a new quiz when only a competency was chosen', () => {
  const now = placedOn({ held: started, started: making.quiz }, { competencyIds: [plan] });
  expect([now.held.making?.quiz.questions[0]?.competencyId, isTypedOn(now)]).toEqual([plan, false]);
});
