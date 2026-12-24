import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import type { SavedSetup } from '../../../data-api/reportSetup.ts';
import type { ClassKind } from '../model/partList.ts';
import { openSetup } from '../model/oldSetup.ts';
import {
  changeCount,
  choose,
  partsOff,
  partsOn,
  rename,
  rowsOff,
  setRowsOff,
  setupName,
  startFrom,
  switchPart,
} from '../model/setup.ts';

const [AVA, BEN] = [toStudentId('ava'), toStudentId('ben')];
const BOTH: ClassKind = { gradingStyle: 'both', hasStudentPage: false };
const nothing = openSetup({ saved: null, old: { quick: null, form: null } });
const reportCard = startFrom(nothing, 'report-card');

it('a part switched off for one student stays on everyone else’s report (R9 R11)', () => {
  const setup = switchPart(reportCard, 'proficiency', false, AVA);
  expect(partsOn(setup, BOTH, AVA)).not.toContain('proficiency');
  expect(partsOn(setup, BOTH, BEN)).toEqual(partsOn(reportCard, BOTH, null));
  expect(changeCount(setup, AVA)).toBe(1);
  expect(setupName(setup)).toBe('Report Card');
  expect(switchPart(setup, 'proficiency', true, AVA).perStudent).toEqual({});
});

it('a part the class can’t print stays saved, and is neither on the report nor offered (R28 U20)', () => {
  const letter: ClassKind = { gradingStyle: 'letter', hasStudentPage: false };
  expect(reportCard.parts).toContain('legend');
  expect(partsOn(reportCard, letter, null)).not.toContain('legend');
  expect(partsOff(reportCard, letter, null)).not.toEqual(expect.arrayContaining(['legend']));
  expect(partsOff(reportCard, BOTH, null)).not.toContain('student-page');
});

it('another setup changes the parts and their choices, and nothing else (R7)', () => {
  const rows = [{ id: 'c1', name: 'Planning' }];
  const mine = [
    (setup: SavedSetup) => choose(setup, 'proficiency', 'change', false),
    (setup: SavedSetup) => choose(setup, 'text-block', 'text', 'See you in May.'),
    (setup: SavedSetup) => rename(setup, 'teacher-narrative', 'A Note From Me'),
    (setup: SavedSetup) => setRowsOff(setup, 'proficiency', rows, null),
    (setup: SavedSetup) => switchPart(setup, 'legend', false, AVA),
  ].reduce((setup, change) => change(setup), reportCard);
  const now = startFrom(mine, 'interim-update');
  expect(now.options).toEqual({ 'text-block': { text: 'See you in May.' } });
  expect([now.titles, now.removedIds, now.perStudent]).toEqual([mine.titles, mine.removedIds, mine.perStudent]);
});

it('a row left off stays off when it is renamed, and today’s app’s newer list by name is followed', () => {
  const off = setRowsOff(reportCard, 'proficiency', [{ id: 'c1', name: 'Planning' }], null);
  const renamed = [
    { id: 'c1', name: 'Planning Tests' },
    { id: 'c2', name: 'Planning' },
  ];
  expect(rowsOff(off, 'proficiency', renamed, AVA).byClass).toEqual([renamed[0]]);
  const byToday = { ...off, removedIds: {}, removed: { proficiency: ['Planning'] } };
  expect(rowsOff(byToday, 'proficiency', renamed, AVA).byClass).toEqual([renamed[1]]);
});
