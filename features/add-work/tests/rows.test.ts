import { beforeEach, expect, it, vi } from 'vitest';
import { fileReadFor, NO_FILES, paperPressed } from '../model/pile.ts';
import type { Pile } from '../model/pile.ts';
import { rowOf } from '../model/rows.ts';
import { NOT_RUN } from '../model/run.ts';
import { noticed, studentsOn } from '../model/where.ts';
import { inNow } from './adding.ts';
import { CLASS, file, maple, PLACES, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => (await import('./adding.ts')).door());
vi.mock('../../../data-api/sendWork.ts', () => ({ readUpload: vi.fn() }));
vi.mock('../../../data-api/sameAssessment.ts', () => ({ readTakers: () => [] }));
vi.mock('../../../data-api/assessments.ts', () => ({ readAssessment: () => null }));
beforeEach(() => inNow.clear());

const row = (pile: Pile) => {
  const student = studentsOn(PLACES).find(({ studentId }) => studentId === maple);
  if (!student) throw new Error('No such student.');
  const adding = { pile: noticed(PLACES, pile), run: NOT_RUN };
  return rowOf(student, undefined, { adding, beingRead: new Set(), known: new Set([CLASS]) });
};

it('offers On Paper only with nothing in and nothing placed (C13)', () => {
  expect(row(NO_FILES).paper).toBe('offered');
  expect(row(paperPressed(NO_FILES, maple)).paper).toBe('set');
  expect(row(fileReadFor(NO_FILES, file('a'), maple)).paper).toBeNull();
  inNow.set(maple, work());
  expect(row(NO_FILES).paper).toBeNull();
});

it('shows the choices once a file is placed, and warns before photos are deleted (D3 D4)', () => {
  inNow.set(maple, work());
  expect(row(NO_FILES).own.choices).toEqual([]);
  const pile = noticed(PLACES, fileReadFor(NO_FILES, file('a'), maple));
  expect(row(pile).own.choices.map(({ name }) => name)).toEqual(['Add as More Pages', 'Replace Them', 'Skip Maple']);
  const replace = { ...pile, picks: pile.picks.map(pick => ({ ...pick, choice: 'replace' as const })) };
  expect(row(replace).own.warning).toBe('Deleted photos can’t come back.');
  inNow.set(maple, work({ seen: 'newer' }));
  expect(row(replace).own).toMatchObject({
    chosen: null,
    said: 'Work came in for this student meanwhile. It is shown now.',
  });
});
