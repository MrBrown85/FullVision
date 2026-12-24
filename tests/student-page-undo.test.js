/**
 * Undo on the rebuilt Student page (data-api/heldSave.ts), on a signed-in class with a fake server. The server
 * dates what it is sent, so what is put back keeps its day only if nothing was sent.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readGoals, setGoal } from '../data-api/goals.ts';
import { sendHeld } from '../data-api/heldSave.ts';
import { readGoalsShown, saveGoal } from '../features/student/model/goals.ts';
import { clearLevel, saveLevel } from '../features/student/model/setLevel.ts';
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

const REPORT = { ordinal: 1, label: 'Report 1', starts_on: '2026-09-02', ends_on: '2026-10-31' };
/** The level in the report that ended in October, and in the year so far. */
const levels = () => {
  vi.stubGlobal('getReportingTerms', () => [REPORT]);
  expect(setActiveTerm(CID, 1).endsOn).toBe('2026-10-31');
  const inReport = getSectionProficiency(CID, ENR, section);
  setActiveTerm(CID, null);
  vi.unstubAllGlobals();
  return [inReport, getSectionProficiency(CID, ENR, section)];
};
const byHand = () => getSectionOverride(CID, ENR, section);

it('a level set by hand keeps its day, and so its reports, until the level changes (P14)', () => {
  const [inReport] = levels();
  expect(inReport).toBeGreaterThan(2);
  saveOverrides(CID, { [ENR]: { [section]: { level: 2, reason: 'Seen in class', date: '2026-10-05' } } });
  expect(levels()).toEqual([2, 2]);
  expect(saveLevel(CID, ENR, section, { level: 2, reason: 'Conference, Oct 5' })).toBe(null);
  expect(byHand()).toMatchObject({ level: 2, reason: 'Conference, Oct 5', date: '2026-10-05' });
  expect(levels()).toEqual([2, 2]);
  saveLevel(CID, ENR, section, { level: 1, reason: 'Conference' });
  expect(byHand().date).toBe(courseToday(CID));
  expect(levels()).toEqual([inReport, 1]);
});

it('a level cleared and brought back is as it was, its day too; it is cleared for good once its message goes (P11 P14)', async () => {
  const [, now] = levels();
  const set = { level: 1, reason: 'Seen in class', date: '2026-10-05', calculated: 2 };
  saveOverrides(CID, { [ENR]: { [section]: set } });
  expect(levels()[1]).toBe(1);
  const undo = clearLevel(CID, ENR, section);
  expect(levels()[1]).toBe(now);
  undo();
  sendHeld();
  await server.sendAll();
  expect(byHand()).toEqual(set);
  expect(server.callsTo('clear_section_override')).toEqual([]);

  const late = clearLevel(CID, ENR, section);
  saveLevel(CID, ENR, section, { level: 2, reason: 'Second look' });
  late();
  expect(byHand().level).toBe(2);
  clearLevel(CID, ENR, section);
  sendHeld();
  await server.sendAll();
  expect(byHand()).toBe(null);
  const sent = server.fake.calls.map(({ name }) => name).filter(name => name.endsWith('_section_override'));
  expect(sent.at(-1)).toBe('clear_section_override');
});

it('a level set while the message is up is not cleared when the message goes with no Undo pressed (P11)', async () => {
  setSectionOverride(CID, ENR, section, 4, 'Seen in class');
  clearLevel(CID, ENR, section);
  saveLevel(CID, ENR, section, { level: 2, reason: 'Second look' });
  sendHeld();
  await server.sendAll();
  expect(byHand()).toMatchObject({ level: 2, reason: 'Second look' });
  expect(server.callsTo('clear_section_override')).toEqual([]);
});
