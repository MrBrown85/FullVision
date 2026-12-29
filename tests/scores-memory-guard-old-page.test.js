/** Tests of the old computer app (teacher/), from tests/scores-memory-guard.test.js. They go with it. */
import { expect, it } from 'vitest';
import { ALLOWED, codeIn, problems } from './helpers/scores-guard.js';

it('the old computer app changes the scores in memory in one place, which saves the list', () => {
  const undo = 'teacher/page-gradebook.ts: _restoreUndo';
  const allowed = { ...ALLOWED, [undo]: { how: 'saves', why: 'Cmd+Z of a cell: Grader.undoCell saves the list' } };
  const { sites, extra, stale, bad, classIdMisuse } = problems(
    codeIn(['shared', 'teacher', 'teacher-mobile', 's']),
    allowed,
  );
  expect(Object.keys(sites)).toContain(undo);
  expect({ extra, stale, bad, classIdMisuse }).toEqual({ extra: [], stale: [], bad: [], classIdMisuse: [] });
});
