import { expect, it } from 'vitest';
import { toClassId } from '../../../data-api/ids.ts';
import { readSetup } from '../model/shown.ts';

it('a class with nothing saved has the first setup', () => {
  expect(readSetup(toClassId('nobody')).setup).toBe('grades');
});
