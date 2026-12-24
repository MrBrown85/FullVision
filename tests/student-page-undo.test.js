/**
 * Undo on the rebuilt Student page (data-api/heldSave.ts), on a signed-in class with a fake server. The server
 * dates what it is sent, so what is put back keeps its day only if nothing was sent.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readGoals, setGoal } from '../data-api/goals.ts';
import { sendHeld } from '../data-api/heldSave.ts';
import { readGoalsShown, saveGoal } from '../features/student/model/goals.ts';
import { CID, ENR, openClass, signIn } from './helpers/signed-in-class.js';

const SET = '2026-10-04T18:00:00Z';
let server;
let section;
const goal = () => readGoals(CID, ENR).find(({ id }) => id === section).goal;
beforeEach(async () => {
  server = signIn();
  await openClass(server.fake);
  section = getSections(CID)[0].id;
  saveGoals(CID, { [ENR]: { [section]: 'Use evidence' } });
  setGoalDate(CID, ENR, section, SET);
});
afterEach(() => {
  sendHeld();
  server.signOut();
});

it('a goal taken off and brought back is as it was, and nothing was sent (W7)', async () => {
  const { undo } = saveGoal(CID, ENR, section, '');
  expect(goal()).toBe(null);
  expect(readGoalsShown(CID, ENR).set).toEqual([]);
  undo();
  sendHeld();
  await server.sendAll();
  expect(goal()).toEqual({ text: 'Use evidence', at: SET });
  expect(server.callsTo('upsert_goal')).toEqual([]);
});

it('a goal taken off is saved as blank once its message goes, or another is taken off (W7)', async () => {
  saveGoal(CID, ENR, section, '');
  sendHeld();
  await server.sendAll();
  expect(goal()).toBe(null);
  expect(getGoals(CID)[ENR][section]).toBe('');
  expect(server.callsTo('upsert_goal').map(({ p_body }) => p_body)).toEqual(['']);
});

it('a goal set since the last was taken off stays, whatever becomes of the message (W7)', async () => {
  const { undo } = saveGoal(CID, ENR, section, '');
  setGoal(CID, ENR, section, { text: 'Cite two sources', at: '' });
  undo();
  sendHeld();
  await server.sendAll();
  expect(goal().text).toBe('Cite two sources');
  expect(server.callsTo('upsert_goal').map(({ p_body }) => p_body)).toEqual(['Cite two sources']);
});

it('a goal set while the message is up is not wiped when the message goes with no Undo pressed (W7)', async () => {
  saveGoal(CID, ENR, section, '');
  setGoal(CID, ENR, section, { text: 'Cite two sources', at: '' });
  sendHeld();
  await server.sendAll();
  expect(goal().text).toBe('Cite two sources');
  expect(getGoals(CID)[ENR][section]).toBe('Cite two sources');
  expect(server.callsTo('upsert_goal').map(({ p_body }) => p_body)).toEqual(['Cite two sources']);
});
