import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

it('ends each sentence, and writes each label in Title Case', () => {
  for (const words of Object.values(LABELS))
    expect(words).toMatch(/^[A-Z].*[.?]$|^([A-Z][\w]*|to)(,? ([A-Z][\w]*|to))*$|^not /);
});
