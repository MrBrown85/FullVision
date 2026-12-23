import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

it('writes every label in Title Case, and every sentence with its full stop', () => {
  for (const words of Object.values(LABELS))
    expect(words).toMatch(/^([A-Z][a-z]*( ([A-Z][a-z]*|a|the))*|[A-Z][^.]* [^.]*\.)$/);
});
