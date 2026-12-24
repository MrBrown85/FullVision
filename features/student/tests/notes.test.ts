import { beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../../../data-api/changes.ts';
import { readClassObservations } from '../../../data-api/classObservations.ts';
import { toClassId, toObservationId, toStudentId } from '../../../data-api/ids.ts';
import type { NoteFilter } from '../model/notes.ts';
import { ALL_NOTES, readNotesTab, showing } from '../model/notes.ts';
import { noteCalled } from './made.ts';

vi.mock(import('../../../data-api/classObservations.ts'), async load => ({
  ...(await load()),
  readClassObservations: vi.fn(),
  readToday: () => '2026-10-20',
}));

const CLASS = toClassId('eng');
const tab = (type: NoteFilter, search: string, ...uncovered: string[]) => {
  noteChoice();
  return readNotesTab(CLASS, toStudentId('ana'), type, '', search, 'whole', ...uncovered);
};
beforeEach(() => {
  vi.mocked(readClassObservations).mockReturnValue([
    noteCalled('n1', { type: 'concern', text: 'Tired all week' }),
    noteCalled('n2', { type: 'strength', text: 'Never tired of asking', day: '2026-09-04' }),
    noteCalled('bens', { studentId: toStudentId('ben') }),
  ]);
});
const found = ({ months }: ReturnType<typeof tab>) => months.flatMap(({ notes }) => notes.map(({ id }) => id));

it('has this student’s alone, and a search finds no covered words (U4 U6)', () => {
  expect(found(tab('all', ''))).toEqual(['n1', 'n2']);
  expect(found(tab('all', 'tired'))).toEqual(['n2']);
  expect(found(tab('all', 'tired', 'ana|n1'))).toEqual(['n1', 'n2']);
  expect(tab('all', '').types.map(({ count }) => count)).toEqual([2, 1, 0, 1, 0]);
});

it('takes off a filter that hides the note a mark leads to (T11)', () => {
  const asks = { ...ALL_NOTES, type: 'strength' as const };
  expect(showing(CLASS, toObservationId('n1'), asks, tab('strength', ''))).toEqual(ALL_NOTES);
  expect(showing(CLASS, toObservationId('n2'), asks, tab('strength', ''))).toEqual(asks);
});
