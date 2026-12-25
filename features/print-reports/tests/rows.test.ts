import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { leaveOff, workToChoose } from '../model/rows.ts';
import { madeCard, madeSetup, madeWork } from './made.ts';

const [AVA, BEN] = [toStudentId('ava'), toStudentId('ben')];
const card = madeCard({ work: [madeWork('Lab'), madeWork('Quiz')] });
const known = card.work.map(({ id, title }) => ({ id, name: title }));
const [lab] = known;

it('a piece left off for one student is on everyone else’s list, and is put back where it was taken off (T20)', () => {
  if (!lab) throw new Error('no lab');
  const setup = leaveOff(madeSetup('grades'), 'assessments', known, lab, true, { shown: AVA, scope: AVA });
  const isListed = (id: typeof AVA) => workToChoose(card, setup, id, null).map(work => work.isListed);
  expect(isListed(AVA)).toEqual([false, true]);
  expect(isListed(BEN)).toEqual([true, true]);
  expect(workToChoose(card, setup, AVA, null)[0]?.heldOff).toBe('student');
  const back = leaveOff(setup, 'assessments', known, lab, false, { shown: AVA, scope: AVA });
  expect(back.perStudent).toEqual({});
});

it('a piece another student has stays left off for the class when this one’s list is changed', () => {
  if (!lab) throw new Error('no lab');
  const other = { id: 'gone', name: 'gone' };
  const at = { shown: AVA, scope: null };
  const first = leaveOff(madeSetup('grades'), 'assessments', [other], other, true, at);
  expect(leaveOff(first, 'assessments', known, lab, true, at).removedIds['assessments']).toEqual(['gone', lab.id]);
});
