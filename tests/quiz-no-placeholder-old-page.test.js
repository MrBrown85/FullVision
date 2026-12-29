/** Tests of the old computer app (teacher/), from tests/quiz-no-placeholder.test.js. They go with it. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('a quiz has no placeholder words in a box', () => {
  it('no file that draws the Quiz Creator writes a placeholder', () => {
    const files = readdirSync('teacher')
      .filter(f => /^quiz-creator.*\.(js|ts)$/.test(f))
      .map(f => 'teacher/' + f);
    expect(files.length).toBeGreaterThan(10);
    expect(files.filter(f => /placeholder/i.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
});
