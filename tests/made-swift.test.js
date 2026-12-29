/**
 * The Swift that is made from the web's own files, for the Mac and iPad app: the door's types and calls
 * and the page rules it asks for (scripts/door-swift.mjs), and the house look (scripts/tokens-swift.mjs). The door's is made
 * with each build and never committed, so here it only has to come out whole; the look's is as its source now says.
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { given, madeSwift, Swift } from '../scripts/door-swift.mjs';
import { lookSwift, MADE as LOOK } from '../scripts/tokens-swift.mjs';

describe('the Swift made from the web', () => {
  it('has every read, save and page rule the Mac is given, and only those', () => {
    const { door, rules } = madeSwift();
    const calls = text => [...text.matchAll(/^ {2}public func (\w+)\(/gm)].map(m => m[1]).sort();
    const listed = (list, own = []) => {
      const files = readdirSync('features').map(page => `features/${page}/mac/${list}.ts`);
      const lists = [...own, ...files.filter(existsSync)];
      return [...new Set(lists.flatMap(file => given(readFileSync(file, 'utf8'), file).map(({ name }) => name)))];
    };
    const heard = ['onChange', 'dataVersion']; // the engine's own
    const doors = listed('door', ['scripts/teacher-pack/door.mjs']).filter(name => !heard.includes(name));
    expect(doors.length).toBeGreaterThan(100);
    expect(calls(door)).toEqual(doors.sort());
    expect(calls(rules)).toEqual(listed('rules').sort());
    expect(calls(rules)).toContain('readSheet');
  });

  it('calls each function by its own name: a swap in what the pack gives stops it, and one taken out is not made', () => {
    const page = 'features/gradebook/mac/rules.ts';
    const rules = readFileSync(page, 'utf8');
    const named = (text, file = page) => given(text, file).map(({ name }) => name);
    expect(named(rules)).toContain('titleChose');
    expect(named(rules.replace('  titleChose,', ''))).not.toContain('titleChose');
    const swapped = rules.replace('{ boxDone, boxLeft,', '{ boxDone as boxLeft, boxLeft as boxDone,');
    expect(() => named(swapped)).toThrow('gives boxLeft: it has to be the function of that name');
    expect(() => named(`${rules}export const more = 1;\n`)).toThrow('each line of it is export { name }');
    // The same in the door's own list.
    const pack = 'scripts/teacher-pack/door.mjs';
    const door = readFileSync(pack, 'utf8');
    expect(named(door, pack)).toContain('undoLast');
    const crossed = door.replace(
      '  undoChange,\n  undoLast,\n  unmark',
      '  undoChange: undoLast,\n  undoLast: undoChange,\n  unmark',
    );
    expect(() => named(crossed, pack)).toThrow('gives undoChange: it has to be the imported function of that name');
  });

  it('lets two pages list one function, and stops at one name for two', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'fv-made-swift-'));
    const list = (page, from) => {
      writeFileSync(path.join(folder, `${page}.ts`), `export { planted } from './${from}.ts';\n`);
      return path.join(folder, `${page}.ts`);
    };
    for (const from of ['one', 'two'])
      writeFileSync(path.join(folder, `${from}.ts`), 'export function planted(): number {\n  return 1;\n}\n');
    try {
      expect(new Swift().calls([list('a', 'one'), list('b', 'one')])).toHaveLength(1);
      expect(() => new Swift().calls([list('a', 'one'), list('b', 'two')])).toThrow('so give one another');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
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

  it('hands over a nil as null where the type says so, and leaves out what only some shapes have', () => {
    const { door, rules } = madeSwift();
    const struct = (text, name) => text.match(new RegExp(`  public struct ${name}: [^]*?\\n  }`))?.[0] ?? '';
    const cell = struct(door, 'RowCell');
    expect(cell).toContain('try values.encode(rowId, forKey: .rowId)');
    expect(cell).toContain('try values.encode(classId, forKey: .classId)');
    // `{ change } | { takingBack }`: a rule asks `'change' in undoes`, so Swift's own way is right.
    expect(struct(rules, 'Undoes')).toContain('public var change: ChangeId?');
    expect(struct(rules, 'Undoes')).not.toContain('func encode');
    // Only read, never handed over.
    expect(struct(door, 'Waiting')).not.toContain('func encode');
  });

  it('borrows from the door only what it has, and every type a draft holds can be handed over', () => {
    const { door, rules } = madeSwift();
    const borrowed = [...rules.matchAll(/typealias (\w+) = Door/g)].map(m => m[1]);
    expect(borrowed.filter(name => !new RegExp(`^  public (struct|enum) ${name}\\b`, 'm').test(door))).toEqual([]);
    // The Mac's form keeps its draft in the engine, so no page hands one over: asked of a rule that takes one.
    const swift = new Swift();
    swift.call('createAssessment', 'data-api/newAssessment.ts');
    swift.isRules = true;
    swift.call('needsCategory', 'features/new-assessment/model/draft.ts');
    expect([...swift.borrowed]).toContain('WorkTogether'); // only named by what AssessmentDraft has from WorkChoices
    expect(swift.types('Rules')).toContain('public struct ClassDates: Codable'); // inside a [String: ClassDates]
  });

  it('writes both kinds in one struct', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'fv-made-swift-'));
    const file = path.join(folder, 'planted.ts');
    const shape = '{ day: string | null; from: string } | { day: string | null; to: string }';
    writeFileSync(
      file,
      `export type Asked = ${shape};\nexport function planted(asked: Asked): number {\n  return 1;\n}\n`,
    );
    try {
      const swift = new Swift();
      swift.call('planted', file);
      const made = swift.write('Asked', swift.made.get('Asked')).join('\n');
      expect(made).toContain('try values.encode(day, forKey: .day)');
      expect(made).toContain('try values.encodeIfPresent(from, forKey: .from)');
      expect(made).toContain('try values.encodeIfPresent(to, forKey: .to)');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it('may be without a field that may not be there: asked for all the same, it loses the whole answer', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'fv-made-swift-'));
    const file = path.join(folder, 'planted.ts');
    writeFileSync(
      file,
      `export interface Line { name: string; isDanger?: true; look?: 'red' | 'blue'; day?: string | null }
export function planted(): Line {\n  return { name: '' };\n}\n`,
    );
    try {
      const swift = new Swift();
      swift.call('planted', file);
      const made = swift.write('Line', swift.made.get('Line')).join('\n');
      for (const field of ['name: String', 'isDanger: Bool?', 'look: Look?', 'day: String?'])
        expect(made).toMatch(new RegExp(`let ${field.replace('?', '\\?')}$`, 'm'));
      expect(made).toContain('public enum Look: String');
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
    const lines = lookSwift(css, '')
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
