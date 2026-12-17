import { describe, it, expect } from 'vitest';
import { APP_CODE, isCodeFile, codeOf } from '../scripts/source-code.mjs';
import * as acorn from 'acorn';

describe('source-code', () => {
  it('accepts .js and .ts, rejects declaration files', () => {
    expect(isCodeFile('shared/calc.js')).toBe(true);
    expect(isCodeFile('shared/calc.ts')).toBe(true);
    expect(isCodeFile('types/globals/calc.d.ts')).toBe(false);
    expect(isCodeFile('shared/calc.json')).toBe(false);
    expect(APP_CODE.test('a.ts')).toBe(true);
  });
  it('leaves .js text alone', () => {
    const text = 'const a: number = 1;\n';
    expect(codeOf('x.js', text)).toBe(text);
    expect(codeOf('x.d.ts', text)).toBe(text);
  });
  it('blanks types in .ts, keeping every line and column', () => {
    const text =
      'interface P { a: number }\nexport function f(x: P, y?: string): number {\n  return x.a as number;\n}\n';
    const out = codeOf('x.ts', text);
    expect(out.split('\n').map(l => l.length)).toEqual(text.split('\n').map(l => l.length));
    const ast = acorn.parse(out, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
    expect(ast.body.at(-1).loc.start.line).toBe(2);
  });
});
