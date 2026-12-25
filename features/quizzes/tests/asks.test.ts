import { expect, it } from 'vitest';
import { toCompetencyId, toStudentId } from '../../../data-api/ids.ts';
import type { QuizMove } from '../../../data-api/quizConfirm.ts';
import {
  confirmedWords,
  ownUpdateWords,
  reopenAsk,
  updateAsk,
  updatedWords,
  updateWords,
  waitWords,
} from '../model/asks.ts';
import { made, madePlan } from './made.ts';

const move = (first: string, more: Partial<QuizMove> = {}): QuizMove => ({
  studentId: toStudentId(first),
  first,
  competencyId: toCompetencyId('PA1'),
  competency: 'Data Patterns',
  from: 'Developing',
  to: 'Proficient',
  toFigure: '',
  ...more,
});

it('lists what an update moves, then who it is returned to (U3 U4 U5 U6 U16)', () => {
  const moves = ['Kim', 'Lee', 'Max', 'Noor', 'Omar'].map(first => move(first));
  const changed = moves.map(({ studentId }) => studentId);
  const plan = madePlan({ moves, changed, returning: 6 });
  expect(updateWords(plan, 'levels')).toBe('Update and Return 6');
  const { message } = updateAsk(plan, 'levels', 'Cells');
  expect(message).toMatch(/^Kim, Data Patterns: Developing to Proficient\. .*Noor.* And 1 more\./);
  expect(message).toMatch(/Then return Cells to 6 students\? Levels you picked yourself stay as they are\.$/);
  const open = madePlan({ moves, changed, holds: false });
  expect(updateWords(open, 'levels')).toBe('Update 5 Levels');
  expect(updateAsk(open, 'levels', 'Cells').message).toContain('Students see the update at once.');
  expect(updateWords(madePlan(), 'levels')).toBe('');
});

it('says when only marks change, and when students see them (U7 U8)', () => {
  const plan = madePlan({ changed: [toStudentId('Kim')] });
  expect(updateWords(plan, 'points')).toBe('Update 1 Student');
  expect(updateAsk(plan, 'points', 'Cells').message).toMatch(/^Scores stay as they are.*next time you return/);
  expect(updatedWords({ students: 3, returned: 3, hasMoved: true }, 'levels')).toBe(
    'Levels updated for 3 students, and 3 students returned.',
  );
  expect(confirmedWords({ deed: 'marks', count: 1 }, 'levels')).toBe('Marks updated for 1 student.');
  expect(confirmedWords({ deed: 'confirmed', count: 3 }, 'points')).toBe('3 scores confirmed.');
});

it('offers one student’s update where Use It isn’t enough, and names who the answers wait for (U3 P6)', () => {
  const kim = made('Kim');
  expect(ownUpdateWords(madePlan({ moves: [move('Kim')] }), kim, 'levels')).toBe('');
  expect(ownUpdateWords(madePlan({ moves: [move('Kim'), move('Kim')] }), kim, 'levels')).toBe('Update 2 Levels');
  const score = move('Kim', { to: '8', toFigure: '8 / 10' });
  expect(ownUpdateWords(madePlan({ moves: [score] }), kim, 'points')).toBe('Update to 8 / 10');
  expect(waitWords(['Kim', 'Lee', 'Max'])).toBe('Answers Wait for Kim, Lee and Max');
});

it('warns before a reopen that the student has seen which were right (P10 P13)', () => {
  const kim = made('Kim');
  const plain = 'Kim Lee gets one more try, even after the quiz closes. It stays open until they send it.';
  expect(reopenAsk(kim).message).toBe(plain);
  expect(reopenAsk({ ...kim, hasSeenMarks: true }).message).toBe(
    `${plain} Their work was returned showing which were right, so they have seen that.`,
  );
});
