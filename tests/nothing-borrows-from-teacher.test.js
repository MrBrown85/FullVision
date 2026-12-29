/**
 * teacher/ is the computer app the new one replaced, and it is to be deleted whole (docs/ARCHITECTURE.md). So nothing
 * outside it may load a file from it, or take a type from one. What both need is in shared/.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { referencesIn } from '../scripts/check-file-case.mjs';

/** What is served, packed into the apps or run on the server. Tests, tools and types/ still speak of teacher/ until it goes. */
const LIVE =
  /^((app|data-api|door|features|help|layer|netlify|s|shared|supabase|teacher-mobile|ui|scripts\/teacher-pack)\/|[^/]+\.(html|js|css)$)/;
const BY_ADDRESS = /["'`(](\/?teacher\/[\w-]+\.(?:ts|js|css))["'`)?]/g;
/** An address in quotes or in a style's url(), but not a file named in a sentence: `(teacher/ui.ts)`. */
const addresses = text => [...text.matchAll(BY_ADDRESS)].filter(([all]) => !/^\(teacher/.test(all)).map(m => m[1]);

export function borrowed(file, text) {
  const asked = [...referencesIn(text, file, file.endsWith('.html')), ...addresses(text)];
  return [...new Set(asked.map(ref => ref.replace(/^\//, '')).filter(ref => /^teacher\/.*\.(ts|js|css)$/.test(ref)))];
}

describe('teacher/ can be deleted whole', () => {
  it('nothing live loads a file from it', () => {
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
    })
      .split('\n')
      .filter(file => LIVE.test(file) && /\.(ts|tsx|js|mjs|css|html)$/.test(file) && fs.existsSync(file));
    expect(files.length).toBeGreaterThan(1000);
    const found = files.flatMap(file =>
      borrowed(file, fs.readFileSync(file, 'utf8')).map(ref => `${file} loads ${ref}`),
    );
    expect(found, 'Move it to shared/, and import it from there.').toEqual([]);
  });

  it.each([
    ['shared/a.ts', "import { Ui } from '../teacher/ui.ts';"],
    ['shared/a.ts', "import type { Page } from '../teacher/ui.ts';"],
    ['shared/a.ts', "let page: import('../teacher/ui.ts').Page;"],
    ['s/a.ts', "void import('../teacher/ui.ts');"],
    ['teacher-mobile/entry.js', "import '../teacher/ui.ts';"],
    ['teacher-mobile/index.html', '<link rel="stylesheet" href="../teacher/ui.css?v=3" />'],
    ['login.html', '<script src="/teacher/ui.js"></script>'],
    ['shared/a.css', "@import '../teacher/ui.css';"],
    ['shared/a.css', 'a { background: url(/teacher/ui.css); }'],
    ['shared/a.ts', "void fetch('/teacher/ui.css');"],
  ])('sees it in %s: %s', (file, text) => {
    expect(borrowed(file, text)).toHaveLength(1);
  });
});
