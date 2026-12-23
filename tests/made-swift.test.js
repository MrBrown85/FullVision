/**
 * The Swift that is made from the web's own files, for the Mac and iPad app: the door's types and calls
 * and the page rules it asks for (scripts/door-swift.mjs), and the house look (scripts/tokens-swift.mjs). Each is as its source now says.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { madeSwift, MADE as DOOR, MADE_RULES as RULES } from '../scripts/door-swift.mjs';
import { lookSwift, MADE as LOOK } from '../scripts/tokens-swift.mjs';

describe('the Swift made from the web', () => {
  it('has the door and the page rules as they are: if not, run node scripts/door-swift.mjs', () => {
    const { door, rules } = madeSwift();
    expect(readFileSync(DOOR, 'utf8')).toBe(door);
    expect(readFileSync(RULES, 'utf8')).toBe(rules);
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
