/** Tests of the old computer app (teacher/), from tests/boot-saved-list-first.test.js. They go with it. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(resolve(root, file), 'utf-8');

describe('teacher/router.ts', () => {
  it('hands the re-check to initAllCourses instead of waiting for it', () => {
    const src = read('teacher/router.ts');
    expect(src).not.toMatch(/await\s+requireAuth\(\)/);
    expect(src).toMatch(/await initAllCourses\(\{\s*signInCheck: requireAuth\(\),/);
  });
});
