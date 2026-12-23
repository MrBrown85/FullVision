/**
 * The Swift that is made from the web's own files, for the Mac and iPad app: the door's types and calls
 * and the page rules it asks for (scripts/door-swift.mjs), and the house look (scripts/tokens-swift.mjs). Each is as its source now says.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { given, madeSwift, Swift, MADE as DOOR, MADE_RULES as RULES } from '../scripts/door-swift.mjs';
import { lookSwift, MADE as LOOK } from '../scripts/tokens-swift.mjs';

describe('the Swift made from the web', () => {
  it('has the door and the page rules as they are: if not, run node scripts/door-swift.mjs', () => {
    const { door, rules } = madeSwift();
    expect(readFileSync(DOOR, 'utf8')).toBe(door);
    expect(readFileSync(RULES, 'utf8')).toBe(rules);
  });

  it('calls each function by its own name: a swap in what the pack gives stops it, and one taken out is not made', () => {
    const pack = 'scripts/teacher-pack/rules.mjs';
    const [imports, object] = readFileSync(pack, 'utf8').split('globalThis.');
    const named = text => given(`${imports}globalThis.${text}`, pack).map(({ name }) => name);
    expect(named(object)).toContain('titleChose');
    expect(named(object.replace('  titleChose,', ''))).not.toContain('titleChose');
    const swapped = object.replace('  boxDone,\n  boxLeft,', '  boxDone: boxLeft,\n  boxLeft: boxDone,');
    expect(() => named(swapped)).toThrow('gives boxDone: it has to be the imported function of that name');
  });

  it('stops at an argument Swift would hand over in the wrong place', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'fv-made-swift-'));
    const made = takes => {
      const file = path.join(folder, 'planted.ts');
      writeFileSync(file, `export function planted(${takes}): number {\n  return 1;\n}\n`);
      return new Swift().call('planted', file);
    };
    try {
      expect(made('a: string, b = 2')).toContain('planted(_ a: String) async');
      expect(() => made('a: string, b: number | undefined = 2, c: string')).toThrow(
        'Put what planted can do without after',
      );
      expect(() => made('...all: string[]')).toThrow('Give each argument of planted a name');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('has the look as it is: if not, run node scripts/tokens-swift.mjs', () => {
    expect(readFileSync(LOOK, 'utf8')).toBe(lookSwift());
  });

  it('reads each kind of token, and its dark value where it has one', () => {
    const css = `:root { --a-1: #abc; /* --no: #000; */ --b: rgba(0, 10, 255, 0.5); --size: 0.875rem; --t: 150ms; --f: Inter; }
      @media print { } @media (prefers-color-scheme: dark) { :root { --a-1: #010203; } }`;
    const lines = lookSwift(css)
      .split('\n')
      .filter(line => line.includes('static let'));
    expect(lines).toEqual([
      '  static let a1 = colour(0xAABBCC, 1, dark: 0x010203, 1)',
      '  static let b = colour(0x000AFF, 0.5, dark: 0x000AFF, 0.5)',
      '  static let size: CGFloat = 14',
      '  static let t: Double = 0.15',
    ]);
  });
});
