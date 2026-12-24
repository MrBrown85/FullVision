import { expect, it, vi } from 'vitest';
import type { ReturnState } from '../../../data-api/returns.ts';
import { LABELS } from '../model/labels.ts';
import { returnAgreed, returnChose, returningOf as footOf } from '../model/returning.ts';
import { ana, ben, cell, cy, group, madeDoor, madePlace } from './made.ts';

const state = (more: Partial<ReturnState> = {}): ReturnState => ({
  stands: 'draft',
  day: '',
  isGiven: false,
  isUnassessed: false,
  canTakeBack: false,
  ...more,
});

/** With nothing sent back for another try. */
function returningOf(at: ReturnState, name: string) {
  const foot = footOf({ state: at, revision: null, mayRevise: false }, name);
  if (!foot) throw new Error('There is a foot.');
  return foot;
}

it('says Draft, with Return & Next, and what the student still sees (Q1, Q4, Q7)', () => {
  expect(returningOf(state(), 'Leo')).toEqual({
    mark: 'Draft',
    words: 'Saved. Not returned yet.',
    stillSees: '',
    isReturned: false,
    button: { action: 'returnNext', label: 'Return & Next', tip: LABELS.returnNextTip, isOff: false, isMain: true },
    menu: [{ action: 'return', label: 'Return' }],
  });
  const given = returningOf(state({ isGiven: true, day: 'Nov 3', canTakeBack: true }), 'Leo');
  expect(given.stillSees).toBe('Leo still sees the grade you returned Nov 3.');
  expect(given.menu.map(({ label }) => label)).toEqual(['Return', 'Take Back']);
  expect(returningOf(state({ isGiven: true }), 'Group 1').stillSees).toBe('Group 1 still sees the grade you returned.');
});

it('says Returned with its day, Take Back behind it, and neither for a grade from before (Q5, Q21, Q28)', () => {
  const words = (more: Partial<ReturnState>) => {
    const { words: said, button, menu } = returningOf(state({ stands: 'returned', ...more }), 'Leo');
    return [said, button, menu.map(({ action }) => action)];
  };
  expect(words({ day: 'Nov 3', canTakeBack: true })).toEqual(['Returned Nov 3', null, ['takeBack']]);
  expect(words({})).toEqual(['Returned', null, []]);
});

it('greys Return with nothing graded, and says why (Q2)', () => {
  const said = (stands: ReturnState['stands']) => returningOf(state({ stands }), 'Leo');
  const grey = { label: 'Return', isOff: true };
  expect(said('empty')).toMatchObject({ words: '', button: { ...grey, tip: 'Nothing is graded yet.' } });
  // In words beside it, where a finger finds it too, and so not again as its tip.
  expect(said('revised')).toMatchObject({ words: 'The revision isn’t graded yet.', button: { ...grey, tip: '' } });
  expect(said('revising').button).toBe(null);
});

it('returns the grade on the page without asking, and Return & Next opens the next (Q5, Q6)', () => {
  const returnGrade = vi.fn(() => true);
  const door = madeDoor({ returnGrade, readReturnState: () => state() });
  expect(returnChose(madePlace(), 'return', door)).toEqual({ question: null, opens: null, told: null });
  const next = returnChose(madePlace(), 'returnNext', door);
  expect([next.question, next.opens?.studentId, next.told]).toEqual([null, cy.id, null]);
  expect(returnGrade.mock.calls).toEqual([[cell], [cell]]);
});

it('asks before it returns a quiz with an answer still to assess, and returns nothing until Yes (decision 4)', () => {
  const returnGrade = vi.fn(() => true);
  const door = madeDoor({ returnGrade, readReturnState: () => state({ isUnassessed: true }) });
  expect(returnChose(madePlace(), 'returnNext', door)).toMatchObject({
    question: { title: 'Return This Grade Now?', message: 'Ben has an answer still to assess.', yes: 'Return' },
    opens: null,
  });
  expect(returnGrade).not.toHaveBeenCalled();
  expect(returnAgreed(madePlace(), 'returnNext', door).opens?.studentId).toBe(cy.id);
  expect(returnGrade).toHaveBeenCalledTimes(1);
});

it('asks before Return N Graded, naming who gets one and who doesn’t, but not for the grade on the page (Q17, Q18)', () => {
  const returnGrades = vi.fn(() => true);
  const press = (students: readonly (typeof ana)[], leftOut = '') => {
    const waiting = { students: students.map(({ id }) => id), who: 'Who.', leftOut };
    return returnChose(madePlace(), 'returnAll', madeDoor({ returnGrades, readToReturn: () => waiting })).question;
  };
  expect(press([ana, ben], 'Not returned: Cy.')).toEqual({
    title: 'Return 2 Grades Now?',
    message: 'Who. Not returned: Cy.',
    yes: 'Return 2 Graded',
    isDanger: false,
  });
  expect(press([ben], 'Not returned: Cy.')).toMatchObject({ yes: 'Return 1 Graded' });
  expect(returnGrades).not.toHaveBeenCalled();
  expect(press([ben])).toBe(null);
  expect(returnGrades).toHaveBeenCalledWith(cell.classId, cell.assessmentId, [ana.id, ben.id, cy.id]);
});

it('returns only the students the page it was opened from shows, never one it leaves out (Q17)', () => {
  const returnGrades = vi.fn(() => true);
  returnAgreed({ ...madePlace(), order: [cy.id, ana.id] }, 'returnAll', madeDoor({ returnGrades }));
  expect(returnGrades).toHaveBeenCalledExactlyOnceWith(cell.classId, cell.assessmentId, [cy.id, ana.id]);
});

it('takes one student’s grade back with an Undo, and asks first for a group’s, naming them (Q22, Q23)', () => {
  const [takeBackSoon, takeBackGrades] = [vi.fn(), vi.fn()];
  const readReturned = (_class: unknown, _work: unknown, ids: readonly string[]) => {
    const students = [ana, ben].filter(({ id }) => ids.includes(id));
    return { students: students.map(({ id }) => id), names: students.map(({ shortName }) => shortName) };
  };
  const one = madeDoor({ takeBackSoon, takeBackGrades, readReturned });
  expect(returnChose(madePlace(), 'takeBack', one)).toMatchObject({
    question: null,
    told: { words: 'Taking back from Ben', lasts: 6000, change: 'change-1' },
  });
  expect(takeBackSoon).toHaveBeenCalledWith(cell.classId, cell.assessmentId, ben.id);

  const both = { ...one, readGradeUnits: () => [group('Group 1', ana, ben)] };
  expect(returnChose(madePlace(), 'takeBack', both).question).toMatchObject({
    title: 'Take Back 2 Grades?',
    message: 'Ana, Ben. They won’t see these grades or feedback until you return them again.',
    yes: 'Take Back 2',
    isDanger: true,
  });
  expect(takeBackGrades).not.toHaveBeenCalled();
  returnAgreed(madePlace(), 'takeBack', both);
  expect(takeBackGrades).toHaveBeenCalledWith(cell.classId, cell.assessmentId, [ana.id, ben.id]);
});

it('offers Return for Revision, and while one is out says so, with its own Take Back in place of the grade’s (Q27, R1, R7)', () => {
  const foot = (more: Partial<ReturnState> | null, stands: 'open' | 'returned' | null, mayRevise = false) => {
    const revision = stands && {
      stands,
      reviseBy: 'Tue, Nov 10',
      asked: '',
      note: '',
      day: '',
      daysEarly: null,
      firstDay: '',
      rows: [],
      result: null,
    };
    return footOf({ state: more && state(more), revision, mayRevise }, 'Leo');
  };
  const actions = (...given: Parameters<typeof foot>) => foot(...given)?.menu.map(({ action }) => action);
  expect(actions({}, null, true)).toEqual(['return', 'revise']);
  // Once returned it has the button, and Take Back is on the green mark.
  expect(foot({ stands: 'returned', canTakeBack: true }, 'returned', true)).toMatchObject({
    isReturned: true,
    button: { action: 'revise', isMain: false },
    menu: [{ action: 'takeBack' }],
  });
  expect(foot({ stands: 'revising' }, 'open')).toMatchObject({
    words: 'Returned for Revision · Revise by Tue, Nov 10',
    button: null,
    menu: [{ action: 'takeBackRevision', label: 'Take Back' }],
  });
  // A class that returns each save has only this.
  expect(foot(null, null, true)?.button).toMatchObject({ action: 'revise', isMain: false });
  expect(foot(null, null)).toBe(null);
  // Neither is a Return.
  const returnGrade = vi.fn(() => true);
  returnAgreed(madePlace(), 'revise', madeDoor({ returnGrade }));
  expect(returnGrade).not.toHaveBeenCalled();
});
