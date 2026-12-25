/**
 * Changing and deleting an observation through the door (data-api/observations.ts, deletedObservation.ts, followUps.ts):
 * one student's copy only, nothing deleted while Undo is offered, and a reflection's words kept out of reports.
 */
import './setup.js';
import { beforeEach, expect, it, vi } from 'vitest';
import { readClassObservations } from '../data-api/classObservations.ts';
import {
  deleteForGood,
  deleteObservation,
  readDeletedObservation,
  undoDelete,
} from '../data-api/deletedObservation.ts';
import { deleteFollowUp, saveFollowUp } from '../data-api/followUps.ts';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { changeObservation } from '../data-api/observations.ts';

const cid = 'changed';
const made = (id, more) => ({
  id,
  text: 'Shared the kit',
  created: '2026-10-16T19:00:00.000Z',
  date: '2026-10-16',
  ...more,
});
const kept = () => Object.fromEntries(Object.entries(getQuickObs(cid)).map(([sid, all]) => [sid, all.map(o => o.id)]));
const shown = () => readClassObservations(cid).map(({ studentId, id }) => `${studentId}|${id}`);
const words = { text: 'Led the lab', type: 'strength', context: 'discussion', tagIds: ['respect'] };

beforeEach(() => {
  undoDelete();
  COURSES[cid] = { id: cid, name: 'Changed', timezone: 'America/Vancouver' };
  const students = ['ana', 'ben'].map(id => ({ id, firstName: id, lastName: 'Ruiz' }));
  saveStudents(cid, students);
  saveQuickObs(cid, { ana: [made('one')], ben: [made('two')] });
});

it('changes only the copy that was opened (G13)', () => {
  expect(changeObservation(cid, 'ana', 'one', words)).toBe('changed');
  const [one, two] = ['one', 'two'].map(id => readClassObservations(cid).find(note => note.id === id));
  expect(one).toMatchObject({ text: 'Led the lab', type: 'strength', context: 'discussion' });
  expect(two).toMatchObject({ text: 'Shared the kit', type: null });
  expect(changeObservation(cid, 'ana', 'one', { ...words, text: ' ' })).toBe('no words');
  expect(changeObservation(cid, 'ana', 'gone', words)).toBe('not found');
});

it('keeps one from a reflection private, whatever else changes (G7)', () => {
  saveQuickObs(cid, { ana: [made('one', { context: 'reflection' })] });
  changeObservation(cid, 'ana', 'one', words);
  expect(readClassObservations(cid)[0]).toMatchObject({ isFromReflection: true, type: 'strength' });
});

it('hides a deleted one at once, and deletes it only when its message goes (J1 J2 J3)', () => {
  deleteObservation({ classId: cid, studentId: 'ana', id: 'one' });
  expect(shown()).toEqual(['ben|two']);
  expect(kept().ana).toEqual(['one']);
  undoDelete();
  expect(shown()).toHaveLength(2);

  deleteObservation({ classId: cid, studentId: 'ana', id: 'one' });
  deleteObservation({ classId: cid, studentId: 'ben', id: 'two' }); // takes the first one's message away
  expect(kept()).toEqual({ ana: [], ben: ['two'] });
  deleteForGood();
  expect(kept().ben).toEqual([]);
  expect(readDeletedObservation()).toBeNull();
});

it('takes one student off a note the server keeps as one, and leaves the other’s (J5)', () => {
  const [id, ana, ben] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  saveQuickObs(cid, { [ana]: [made(id)], [ben]: [made(id)] });
  const rpc = vi.spyOn(window, '_writeRpc');
  deleteObservation({ classId: cid, studentId: ana, id });
  deleteForGood();
  expect(kept()).toEqual({ [ana]: [], [ben]: [id] });
  expect(rpc.mock.calls.map(([name]) => name)).not.toContain('delete_observation');
});

it('leaves a shared note alone in a class with a withdrawn student, who may be on it unseen', () => {
  saveQuickObs(cid, { ana: [made('one')], ben: [made('one')] });
  _saveWithdrawn(cid, [{ student: { id: 'cy' } }]);
  deleteObservation({ classId: cid, studentId: 'ana', id: 'one' });
  _saveWithdrawn(cid, []);
  expect(readDeletedObservation()).toBeNull();
  expect(shown()).toHaveLength(2);
});

it('adds, changes and deletes a follow-up, and Resolved closes a Concern (H3 H7 H10)', () => {
  saveQuickObs(cid, { ana: [made('one', { sentiment: 'concern' })] });
  const now = () => readClassObservations(cid)[0];
  expect(saveFollowUp(cid, 'one', null, { kind: null, text: ' ' })).toBe(false);
  expect(saveFollowUp(cid, 'one', null, { kind: 'called_home', text: '' })).toBe(true);
  expect(now()).toMatchObject({ isOpenConcern: true, followUps: [{ kind: 'called_home', text: '' }] });
  const { id } = now().followUps[0];
  saveFollowUp(cid, 'one', id, { kind: 'resolved', text: 'Settled' });
  expect(now()).toMatchObject({ isOpenConcern: false, followUps: [{ kind: 'resolved', text: 'Settled' }] });
  deleteFollowUp(cid, 'one', id);
  expect(now()).toMatchObject({ isOpenConcern: true, followUps: [] });
});

it('puts a note on a report without its follow-ups (H13)', () => {
  const followUps = [{ id: 'f', kind: 'called_home', text: 'Rang home', created: '2026-10-17T19:00:00.000Z' }];
  saveQuickObs(cid, { ana: [made('one', { sentiment: 'strength', followUps })] });
  const { observations } = readReportFeedback(cid, 'ana', 1);
  expect(observations).toHaveLength(1);
  expect(JSON.stringify(observations)).toContain('Shared the kit');
  expect(JSON.stringify(observations)).not.toContain('Rang home');
});
