/**
 * @vitest-environment node
 *
 * What a live build does only because a file is in it (scripts/live-acts.mjs). Refused photos were erased from a phone
 * because the file that keeps them was cut out with an import nothing seemed to need: no type and no build says so.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { actsNow, lost, readActs } from '../scripts/live-acts.mjs';

const without = (file, line) => {
  const text = readFileSync(file, 'utf8');
  expect(text).toContain(line);
  return lost(readActs(), actsNow({ [file]: text.replace(line, '') })).join('\n');
};

describe('what a live build does only by loading a file', () => {
  // Every live file is parsed once, about 2,400.
  beforeAll(() => void actsNow(), 120_000);

  it('is all still there', () => {
    expect(lost(readActs(), actsNow())).toEqual([]);
  });

  it('is missed when the last import of it goes', () => {
    const said = without('data-api/layer.ts', "import '../shared/app-level.ts';\nimport '../shared/supabase.ts';\n");
    expect(said).toContain('computer: shared/supabase.ts no longer loads');
    expect(said).not.toContain('phone: shared/supabase.ts'); // its own entry asks for it
  });
});
