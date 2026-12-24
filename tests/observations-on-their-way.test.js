/**
 * A note changed or deleted through the door before the server has named it, and a note kept as one for several students
 * (E10 J6 H12): what reaches the server, over the real save queue and a stand-in for the server.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { deleteForGood, deleteObservation } from '../data-api/deletedObservation.ts';
import { saveFollowUp } from '../data-api/followUps.ts';
import { addObservation, changeObservation } from '../data-api/observations.ts';
import { makeFakeSupabase, settle } from './helpers/fake-supabase.js';

const [cid, ana, ben, shared] = [1, 2, 3, 4].map(n => `c8000000-0000-4000-8000-00000000000${n}`);
const PLAIN = { type: null, context: null, tagIds: [], assessmentId: null, mapLineId: null, starterId: null };
const was = {};
let fake;
const sent = name => fake.committed.filter(each => each.name === name).map(({ params }) => params);
const kept = sid =>
  (JSON.parse(localStorage.getItem('gb-quick-obs-' + cid))[sid] ?? []).map(({ id, text }) => [id, text]);

beforeEach(() => {
  fake = makeFakeSupabase();
  Object.assign(was, { get: globalThis.getSupabase, use: _useSupabase });
  globalThis.getSupabase = () => fake;
  _useSupabase = true;
  _supabaseDegraded = false;
  _teacherId = 'teacher-uuid';
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  window.v2Queue.clear();
  COURSES[cid] = { id: cid, name: 'On Its Way', timezone: 'America/Vancouver' };
  saveStudents(
    cid,
    [ana, ben].map((id, i) => ({ id, firstName: ['Ana', 'Ben'][i], lastName: 'Ruiz' })),
  );
  _cache.observations[cid] = {};
});
afterEach(() => {
  globalThis.getSupabase = was.get;
  _useSupabase = was.use;
  window.v2Queue.clear();
});

it('changed while on its way, the change is saved under the id the server gives it (E10)', async () => {
  await settle();
  fake.hold();
  expect(addObservation(cid, { ...PLAIN, studentId: ana, text: 'First words' })).toBe('added');
  const [[id]] = kept(ana);
  expect(changeObservation(cid, ana, id, { ...PLAIN, text: 'Better words' })).toBe('changed');
  fake.release();
  await settle();
  const [[now, text]] = kept(ana);
  expect(now).not.toBe(id);
  expect(text).toBe('Better words');
  expect(sent('create_observation')).toHaveLength(1);
  expect(sent('update_observation')).toMatchObject([{ p_id: now, p_patch: { body: 'Better words' } }]);
});

it('that lands while Undo is showing is still deleted, there and here (J6)', async () => {
  await settle();
  fake.hold();
  addObservation(cid, { ...PLAIN, studentId: ana, text: 'Goes' });
  const [[id]] = kept(ana);
  deleteObservation({ classId: cid, studentId: ana, id });
  fake.release();
  await settle();
  const [[now]] = kept(ana);
  expect(now).not.toBe(id);
  expect(sent('delete_observation')).toEqual([]);
  deleteForGood();
  await settle();
  expect(kept(ana)).toEqual([]);
  expect(sent('delete_observation')).toMatchObject([{ p_id: now }]);
});

it('a follow-up to a note kept as one for two students is saved once, and is on both copies (H12)', async () => {
  const note = { id: shared, text: 'Both late', dims: [], created: '2026-11-02T18:00:00Z', date: '2026-11-02' };
  saveQuickObs(cid, { [ana]: [{ ...note }], [ben]: [{ ...note }] });
  expect(saveFollowUp(cid, shared, null, { kind: 'called_home', text: 'Rang both' })).toBe(true);
  await settle();
  const all = JSON.parse(localStorage.getItem('gb-quick-obs-' + cid));
  for (const sid of [ana, ben])
    expect(all[sid][0].followUps).toMatchObject([{ kind: 'called_home', text: 'Rang both' }]);
  expect(sent('create_observation_follow_up')).toMatchObject([{ p_follow_up_of: shared, p_body: 'Rang both' }]);
});
