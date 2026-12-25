import { expect, it } from 'vitest';
import { emptyOf, NO_STUDENTS } from '../model/empty.ts';

it('says none only of a class that is all here, or with no internet of this device’s copy', () => {
  const said = (['coming', 'unchecked', 'failed', 'here', 'offline'] as const).map(state =>
    emptyOf(state, NO_STUDENTS),
  );
  expect(said.map(({ title }) => title)).toEqual([
    'Loading this class…',
    'Loading this class…',
    'This Class Didn’t Load',
    'No students',
    'No students',
  ]);
  expect(said.map(({ canTryAgain }) => canTryAgain)).toEqual([false, false, true, false, false]);
});
