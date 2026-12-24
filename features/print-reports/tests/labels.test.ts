import { expect, it } from 'vitest';
import { LABELS } from '../model/labels.ts';

it('writes every label in Title Case', () => {
  for (const words of Object.values(LABELS))
    expect(words).toMatch(/^[A-Z][\w’-]+( (a|an|as|in|of|the|to|[A-Z][\w’-]+))*$/);
});
