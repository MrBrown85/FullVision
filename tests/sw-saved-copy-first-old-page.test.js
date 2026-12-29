/** Tests of the old computer app (teacher/), from tests/sw-saved-copy-first.test.js. They go with it. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { cacheName, releaseIn, releasePages } from '../scripts/sw-release-pages.mjs';
import { pageFiles } from './helpers/entry-files.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = rel => readFileSync(resolve(root, rel), 'utf-8');

describe('the release name in the old app’s page', () => {
  it('is carried by it, as every page that loads the updater must, and the build checks it', () => {
    const sw = read('sw.js');
    expect(releasePages(sw)).toEqual(['login.html', 'launch.html', 'teacher/app.html', 'teacher-mobile/index.html']);
    expect(releaseIn(read('teacher/app.html'))).toBe(cacheName(sw));
    expect(pageFiles('teacher/app.html', read)).toContain('shared/auto-update.ts');
    expect(read('scripts/build-vite.sh')).toMatch(/for page in [^;]*teacher\/app\.html[^;]*; do/);
  });
});
