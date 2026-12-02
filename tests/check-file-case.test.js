import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { caseMismatch, caseProblems, referencesIn } from '../scripts/check-file-case.mjs';

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fv-case-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

describe('file name case check', () => {
  it('reads src, href and relative imports, and skips outside addresses', () => {
    const html =
      '<script src="/shared/a.js?v=2"></script><link href="https://x.y/z.css"><a href="#top"><img src="../b.png">';
    expect(referencesIn(html, 'teacher/app.html', true)).toEqual(['shared/a.js', 'b.png']);
    const js = "import x from './Calc.js'; const m = await import('../shared/m.js'); import y from 'vitest';";
    expect(referencesIn(js, 'shared/q.js', false)).toEqual(['shared/Calc.js', 'shared/m.js']);
  });

  it('finds the folder or file whose case differs', () => {
    const root = tree({ 'shared/calc.js': '' });
    expect(caseMismatch(root, 'shared/calc.js')).toBe('');
    expect(caseMismatch(root, 'shared/Calc.js')).toContain('the file is calc.js');
    expect(caseMismatch(root, 'Shared/calc.js')).toContain('the file is shared');
    expect(caseMismatch(root, 'shared/missing.js')).toBe('');
  });

  it('reports a page tag and an import with the wrong case, and passes a right one', () => {
    const bad = tree({
      'shared/calc.js': '',
      'teacher/app.html': '<script src="/shared/Calc.js"></script>',
      'shared/use.js': "import a from './Calc.js';",
    });
    expect(caseProblems(bad)).toHaveLength(2);
    const good = tree({ 'shared/calc.js': '', 'teacher/app.html': '<script src="/shared/calc.js"></script>' });
    expect(caseProblems(good)).toEqual([]);
  });

  it('holds for this repository', () => {
    expect(caseProblems(path.resolve(import.meta.dirname, '..'))).toEqual([]);
  });
});
