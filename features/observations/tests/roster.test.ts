// The days beside each name on Observations (B1 B2 B3).
import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { lastObserved } from '../model/roster.ts';
import { ana, ben, cy, madeNote } from './made.ts';

type Door = NonNullable<Parameters<typeof lastObserved>[1]>;
const read = (more: Partial<Door>) =>
  lastObserved(toClassId('sci'), {
    readClassObservations: () => [],
    readClassState: () => 'here',
    readMayHaveOlder: () => false,
    readStudents: () => [ana, ben, cy],
    readToday: () => '2026-11-17',
    ...more,
  }).map(({ text, tip, isOverdue }) => [text, tip, isOverdue]);
const on = (day: string, studentId = ana.id) => madeNote({ day, studentId });

it('counts from the latest note, and is overdue from 21 days', () => {
  const notes = [on('2026-10-28'), on('2026-11-17'), on('2026-10-27', ben.id), on('2026-11-16', cy.id)];
  expect(read({ readClassObservations: () => notes })).toEqual([
    ['Today', 'Last observed today', false],
    ['21d', 'Last observed 21 days ago', true],
    ['1d', 'Last observed yesterday', false],
  ]);
});

it('says None only in a class with some notes, once they are all here', () => {
  const readClassObservations = () => [on('2026-11-16')];
  const none = ['None', 'Not observed yet', true];
  expect(read({ readClassObservations }).slice(1)).toEqual([none, none]);
  expect(read({ readClassObservations, readMayHaveOlder: () => true })[1]).toEqual(['', '', false]);
  expect(read({})[0]).toEqual(['', '', false]);
});
