import { expect, it } from 'vitest';
import type { StudentId } from '../../../data-api/ids.ts';
import type { RowsApart } from '../../../data-api/rowsApart.ts';
import type { GraderCard } from '../model/cards.ts';
import { readGrader } from '../model/grader.ts';
import { keyTarget, rowCard, rowCellNow } from '../model/members.ts';
import {
  ana,
  ben,
  BOX,
  cell,
  cy,
  group,
  madeDoor,
  madeMark,
  madeMarked,
  madeMarking,
  madePlace,
  ROW,
  UNKNOWN_ROWS,
} from './made.ts';

const everyone = [ana, ben, cy];
const UNIT = group('Group 1', ana, ben, cy);
const EACH: RowsApart = { isUnknown: false, each: [ROW], apart: {} };
const apart = (...ids: readonly StudentId[]): RowsApart => ({
  isUnknown: false,
  each: [],
  apart: Object.fromEntries(ids.map(id => [id, [ROW]])),
});
const BENS = madeMarked({ ticked: [BOX] });
const doorWith = (rows: RowsApart, locked: readonly StudentId[] = []) =>
  madeDoor({
    readGradeUnits: () => [UNIT],
    readRowsApart: () => rows,
    readMark: ({ studentId }) => madeMark({ locked: locked.includes(studentId) }),
  });
const cardWith = (rows: RowsApart, locked: readonly StudentId[] = []): GraderCard => {
  const marking = madeMarking();
  const [row] = marking.rows;
  if (!row) throw new Error('It has a row.');
  const at = { cell: { ...cell, studentId: ana.id }, unit: UNIT, rows, marking, students: everyone, shownId: ben.id };
  return rowCard(at, row, doorWith(rows, locked));
};

it('gives a row graded for each student a line each, and nothing of the group’s (P13, P15, P18)', () => {
  const { own } = cardWith(EACH, [cy.id]);
  expect(own).toMatchObject({ savesFor: null, allApart: '', offers: [] });
  expect(own?.lines.map(({ name, isShown, isLocked, back }) => [name, isShown, isLocked, back])).toEqual([
    ['Ana Abe', false, false, ''],
    ['Ben Bo', true, false, ''],
    ['Cy Cole', false, true, ''],
  ]);
  expect(own?.lines[0]?.card.comments).toMatchObject([{ which: 'own', placeholder: 'Only on Ana’s sheet and page' }]);
});

it('counts on the button the ticks of whoever’s pages show, on a row graded for each student (P19)', () => {
  const marking = madeMarking({ kind: 'advanced' });
  const [row] = marking.rows;
  if (!row) throw new Error('It has a row.');
  const ticked = {
    ...doorWith(EACH),
    readMarked: (_: unknown, id: StudentId) => (id === ben.id ? BENS : madeMarked()),
  };
  const counted = (shownId: StudentId) =>
    rowCard({ cell, unit: UNIT, rows: EACH, marking, students: everyone, shownId }, row, ticked).checklist;
  expect(counted(ana.id)).toEqual({ text: 'Checklist', spoken: 'Checklist for Ideas, Ana Abe, 0 ticked' });
  expect(counted(ben.id)).toEqual({ text: '1', spoken: 'Checklist for Ideas, Ben Bo, 1 ticked' });
  // Everyone apart on a group's row: it opens each one's, so it counts nobody's.
  const allApart = apart(ana.id, ben.id, cy.id);
  expect(
    rowCard(
      {
        cell: { ...cell, studentId: ben.id },
        unit: { ...UNIT, studentId: ben.id },
        rows: allApart,
        marking,
        students: everyone,
        shownId: ben.id,
      },
      row,
      ticked,
    ).checklist,
  ).toEqual({ text: 'Checklist', spoken: 'Checklist for Ideas, each student’s' });
});

it('saves a group’s row for one still with the group there, never for one apart on it (P23, P24)', () => {
  expect(cardWith(apart(ben.id)).own).toMatchObject({ savesFor: ana.id, label: '', lines: [{ name: 'Ben Bo' }] });
  // The grade is read from Ana, who is on her own here: it is saved for the next, who isn't Missing or Excused.
  expect(cardWith(apart(ana.id), [ben.id]).own).toMatchObject({ savesFor: cy.id, label: 'Group 1' });
  expect(cardWith(apart(ana.id, ben.id, cy.id)).own).toMatchObject({
    savesFor: null,
    allApart: 'Everyone in Group 1 is graded separately on this row.',
  });
  expect(cardWith(apart(ben.id)).own?.offers.map(({ label }) => label)).toEqual([
    'Grade Ana Abe Separately on Ideas',
    'Grade Cy Cole Separately on Ideas',
  ]);
});

it('gives a key’s level to whose line it is on, and to nobody where the row is nobody’s (T8)', () => {
  const to = (rows: RowsApart, member = '') => keyTarget(cardWith(rows), member, ana.id, ben.id);
  expect([to(EACH, cy.id), to(EACH)]).toEqual([cy.id, ben.id]);
  expect([to(apart(ana.id)), to(apart(ana.id), ana.id)]).toEqual([ben.id, ana.id]);
  expect(to(apart(ana.id, ben.id, cy.id))).toBe(null);
  expect(to(apart(ana.id), cy.id)).toBe(null);
});

it('saves a box left to whoever’s the row is by then, or to nobody', () => {
  const place = madePlace({ studentId: ana.id, opened: UNIT });
  const left = (rows: RowsApart, member: StudentId | null) => rowCellNow(place, ROW, member, doorWith(rows))?.studentId;
  expect([left(EACH, cy.id), left(EACH, null)]).toEqual([cy.id, undefined]);
  // Cy went back to the group as he was written about: it would be copied to all of them.
  expect(left(apart(ben.id), cy.id)).toBe(undefined);
  expect(left(apart(ana.id), null)).toBe(ben.id);
  expect(rowCellNow(place, ROW, null, madeDoor(UNKNOWN_ROWS))).toBe(null);
});

it('shows each student’s own grade in the list, and none at the foot (P17)', () => {
  const page = readGrader(madePlace({ studentId: ana.id, opened: UNIT }), {
    ...doorWith(EACH),
    readGroupOf: () => ({ name: 'Group 1', isPair: false, members: [ana.id, ben.id, cy.id], separate: [] }),
  });
  expect(page?.grade).toBe(null);
  expect(page?.group?.members.map(({ grade, same }) => [grade?.words, same])).toEqual(
    everyone.map(() => ['Not Graded', '']),
  );
});
