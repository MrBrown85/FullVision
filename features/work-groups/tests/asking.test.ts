import { expect, it } from 'vitest';
import type { GroupAsking } from '../../../data-api/groupsAsking.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { askingTitle, noteOf, okAllName } from '../model/asking.ts';

const group = (size: number, more: Partial<GroupAsking> = {}): GroupAsking => ({
  team: 't',
  studentIds: Array.from({ length: size }, (_, at) => toStudentId(`s${at}`)),
  askedAt: '2026-10-06T14:05:00', // with no zone: the computer's own
  photos: 0,
  hasWriting: false,
  parts: 0,
  ...more,
});

it('says when a group asked and what it has added', () => {
  expect(noteOf(group(2, { photos: 1, hasWriting: true, parts: 2 }))).toBe(
    'Asked Tue 2:05 · 1 photo, writing, 2 recorded parts added so far',
  );
  expect(noteOf(group(2))).toMatch(/Nothing added yet$/);
  expect(noteOf(group(5, { askedAt: '' }))).toBe('Asked · 5 in the group');
  expect([askingTitle(1), askingTitle(3), okAllName(1), okAllName(3)]).toEqual([
    '1 Group Asking to Work Together',
    '3 Groups Asking to Work Together',
    'OK',
    'OK All 3',
  ]);
});
