/**
 * The WebKit projects' spec lists are one small file a spec in e2e/webkit/<project>/ (playwright.config.js,
 * webkitSpecs; docs/decisions/2026-12-01-conflict-proof-shared-files.md). Each file must name a spec that
 * exists, so a renamed or deleted spec cannot leave an entry that quietly matches nothing.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPECS = readdirSync(resolve(ROOT, 'e2e')).filter(f => f.endsWith('.spec.js'));
const PROJECTS = readdirSync(resolve(ROOT, 'e2e/webkit'));

describe('e2e/webkit lists', () => {
  it('has the three projects', () => {
    expect(PROJECTS.sort()).toEqual(['phone', 'student', 'teacher']);
  });

  for (const project of PROJECTS) {
    const dir = resolve(ROOT, 'e2e/webkit', project);
    for (const file of readdirSync(dir)) {
      it(project + '/' + file + ' is a .txt that names a spec', () => {
        expect(file).toMatch(/\.txt$/);
        const lines = readFileSync(resolve(dir, file), 'utf8')
          .split('\n')
          .map(l => l.trim())
          .filter(l => l && !l.startsWith('#'));
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          const re = new RegExp('^(' + line + ')\\.spec\\.js$');
          expect(
            SPECS.some(s => re.test(s)),
            line,
          ).toBe(true);
        }
      });
    }
  }
});
