import { expect, it } from 'vitest';
import { contextName, typeName } from '../model/kinds.ts';

it('names a type and a context', () => {
  expect(typeName('concern')).toBe('Concern');
  expect(contextName('small-group')).toBe('Small group');
});
