import { beforeAll, expect, it, vi } from 'vitest';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { toObservationId, toStudentId } from '../../../data-api/ids.ts';
import { countTypes, notesOf, notesPanel, skillsPanel } from '../model/panels.ts';
import { madeDesk } from './made.ts';

const note = (id: string, day: string, type: ClassObservation['type'], who = 'noor'): ClassObservation => ({
  id: toObservationId(id),
  studentId: toStudentId(who),
  text: `Words of ${id}`,
  type,
  isOpenConcern: false,
  isFromReflection: false,
  context: null,
  tags: [],
  work: null,
  mapLineId: null,
  written: `${day}T20:00:00Z`,
  day,
  time: '',
  quotedIn: null,
  followUps: [],
});
vi.mock(import('../../../data-api/classObservations.ts'), async load => ({
  ...(await load()),
  readClassObservations: () => [
    note('d', '2026-12-08', 'strength'),
    note('c', '2026-12-01', null),
    note('x', '2026-11-20', 'concern', 'ben'),
    note('b', '2026-11-10', 'concern'),
    note('a', '2026-11-03', 'strength'),
  ],
}));
beforeAll(loadCommentEngine);

it('shows only this student’s observations, by month, with a line where the last report ended (I14 I15 I22)', () => {
  const desk = madeDesk({ facts: { lastReport: { label: 'Term 1', endsOn: '2026-11-27' } } });
  expect(countTypes(notesOf(desk)).map(({ id, count }) => [id, count])).toEqual([
    ['strength', 2],
    ['growth', 0],
    ['concern', 1],
    ['note', 0],
    ['all', 4],
  ]);
  const all = notesPanel(desk, 'all', '');
  expect(all.months.map(({ name, count }) => [name, count])).toEqual([
    ['December 2026', '2 Observations'],
    ['November 2026', '2 Observations'],
  ]);
  expect(all.reportLine).toEqual({ before: 'b', words: 'Term 1 report · Nov 27' });
  expect(notesPanel(desk, 'strength', 'of A')).toMatchObject({ all: 4, shown: 1, months: [{ name: 'November 2026' }] });
});

it('lists every skill with a mark, in one group when the class has no folders (G15 G23)', () => {
  expect(skillsPanel(madeDesk())).toMatchObject({
    about: '2 Skills · so far this year',
    groups: [{ name: 'All Skills', skills: [{ name: 'Significance' }, { name: 'Evidence' }] }],
  });
});
