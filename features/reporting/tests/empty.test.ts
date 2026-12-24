import { expect, it } from 'vitest';
import { emptyOf, NO_COMMENT } from '../model/empty.ts';

it('says none only of a class that is all here, or with no internet of this device’s copy', () => {
  const said = (['coming', 'unchecked', 'failed', 'here', 'offline'] as const).map(state => emptyOf(state, NO_COMMENT));
  expect(said.map(({ title }) => title)).toEqual([
    'Loading the Comment',
    'Loading the Comment',
    'This Class Didn’t Load',
    'No comment yet',
    'No comment yet',
  ]);
  expect(said.map(({ canTryAgain }) => canTryAgain)).toEqual([false, false, true, false, false]);
});
