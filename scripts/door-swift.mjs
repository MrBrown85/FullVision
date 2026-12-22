// The door's types and calls in Swift, made from data-api/ itself, so the Mac and iPad app can't ask for something the
// door doesn't have, or miss a change to what it gives (docs/data-api.md, "On the Mac"). tests/made-swift.test.js fails
// when the file is out of date.
//
//   node scripts/door-swift.mjs     writes ios/TeacherKit/Sources/TeacherKit/Door/Door+Made.swift
//
// It reads what each file says, and works nothing out: a read or a save the door gives the Mac names the type of
// everything it takes and gives. It stops, and says where, at a type it has no Swift for.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'vite';

const ROOT = resolve(import.meta.dirname, '..');
export const MADE = 'ios/TeacherKit/Sources/TeacherKit/Door/Door+Made.swift';
const DOOR = 'scripts/teacher-pack/door.mjs';
/** The engine itself hears these (door.mjs, at its end). A screen in Swift has no use for them. */
const ENGINE_ONLY = new Set(['onChange', 'dataVersion']);
const PLAIN = { TSStringKeyword: 'String', TSNumberKeyword: 'Double', TSBooleanKeyword: 'Bool' };

const parse = (path, lang) => parseAst(readFileSync(resolve(ROOT, path), 'utf8'), { lang }).body;
const capital = word => word[0].toUpperCase() + word.slice(1);
/** 'not a possible mark' as a Swift name. */
const caseName = text => text.replace(/[^A-Za-z0-9]+(.)/g, (_, letter) => letter.toUpperCase());

/** What a file declares by name: its types, its lists (`const ORDERS = [...] as const`) and its functions. */
function declared(path) {
  const found = { types: new Map(), lists: new Map(), functions: new Map() };
  for (const statement of parse(path, 'ts')) {
    const node = statement.declaration ?? statement;
    if (/^TS(Interface|TypeAlias)Declaration$/.test(node.type)) found.types.set(node.id.name, node);
    if (node.type === 'FunctionDeclaration') found.functions.set(node.id.name, node);
    for (const { id, init } of node.type === 'VariableDeclaration' ? node.declarations : []) {
      const value = init?.type === 'TSAsExpression' ? init.expression : init;
      if (value?.type === 'ArrayExpression') found.lists.set(id.name, value.elements);
      // `kept(read)` is the read.
      const made = value?.type === 'CallExpression' && value.callee.name === 'kept' ? value.arguments[0] : value;
      if (made?.type === 'ArrowFunctionExpression') found.functions.set(id.name, made);
    }
  }
  return found;
}

class Swift {
  constructor(files) {
    this.files = files;
    this.made = new Map();
    this.taken = new Set();
  }

  stop(why) {
    throw new Error(`${why} (scripts/door-swift.mjs)`);
  }

  /** The words of `'a' | 'b'` or `(typeof LIST)[number]`, or null. */
  words(type) {
    if (type.type === 'TSUnionType') {
      const words = type.types.map(t => (t.type === 'TSLiteralType' ? t.literal.value : null));
      return words.every(w => typeof w === 'string') ? words : null;
    }
    const list = type.type === 'TSIndexedAccessType' && type.objectType.exprName?.name;
    if (!list) return null;
    for (const { lists } of this.files) if (lists.has(list)) return lists.get(list).map(e => e.value);
    return this.stop(`No list called ${list}`);
  }

  /** The Swift for a type. `place` names it when it has no name of its own: a field's own list of words. */
  type(node, place) {
    const plain = PLAIN[node.type];
    if (plain) return plain;
    if (node.type === 'TSParenthesizedType') return this.type(node.typeAnnotation, place);
    if (node.type === 'TSTypeOperator') return this.type(node.typeAnnotation, place);
    if (node.type === 'TSArrayType') return `[${this.type(node.elementType, place)}]`;
    if (node.type === 'TSLiteralType') return this.literal(node.literal.value, place);
    if (node.type === 'TSTypeReference') return this.reference(node, place);
    if (node.type === 'TSUnionType') {
      const some = node.types.filter(t => t.type !== 'TSNullKeyword');
      if (some.length < node.types.length) {
        return this.type(some.length === 1 ? some[0] : { ...node, types: some }, place) + '?';
      }
      const kinds = new Set(
        some.map(t => (t.type === 'TSLiteralType' || t.type === 'TSUnaryExpression' ? this.type(t, place) : '')),
      );
      if (kinds.size === 1 && !kinds.has('')) return [...kinds][0];
    }
    return this.stop(`No Swift for a ${node.type} at ${place}`);
  }

  literal(value, place) {
    if (typeof value === 'boolean') return 'Bool';
    // -1 is a sign and a number, with no value of its own.
    if (typeof value === 'number' || value === undefined) return 'Int';
    return this.stop(`Name the words at ${place}`);
  }

  reference({ typeName, typeArguments }, place) {
    const inside = typeArguments?.params ?? [];
    if (typeName.name === 'Readonly') return this.type(inside[0], place);
    if (typeName.name === 'Promise') return this.type(inside[0], place);
    if (typeName.name === 'Record') return `[${this.type(inside[0], place)}: ${this.type(inside[1], place)}]`;
    return this.named(typeName.name);
  }

  named(name) {
    if (this.made.has(name)) return this.made.get(name).swift;
    const node = this.files.map(f => f.types.get(name)).find(Boolean);
    if (!node) this.stop(`No type called ${name}`);
    const shape = node.typeAnnotation;
    if (shape?.type === 'TSTypeReference' && shape.typeName.name === 'Id') return this.keep(name, { kind: 'id' });
    const words = shape && this.words(shape);
    if (words) return this.keep(name, { kind: 'words', words });
    const parts = shape?.type === 'TSUnionType' ? shape.types : [];
    if (!shape || parts.some(t => t.type === 'TSTypeLiteral')) {
      this.keep(name, { kind: 'fields', fields: [] });
      this.made.get(name).fields = shape ? this.either(parts, name) : this.fields(node, name);
      return name;
    }
    // Another name for a plain value.
    this.made.set(name, { swift: this.type(shape, name) });
    return this.made.get(name).swift;
  }

  keep(name, what) {
    this.made.set(name, { swift: name, ...what });
    return name;
  }

  fields(node, name) {
    const above = node.extends.flatMap(({ expression }) => {
      this.named(expression.name);
      return this.made.get(expression.name).fields;
    });
    return [...above, ...node.body.body.map(field => this.field(field, name))];
  }

  field({ key, typeAnnotation }, name) {
    const words = this.words(typeAnnotation.typeAnnotation);
    if (words) return { name: key.name, type: capital(key.name), words };
    return { name: key.name, type: this.type(typeAnnotation.typeAnnotation, `${name}.${key.name}`) };
  }

  /** `{ saved: true } | { saved: false; why }`: one shape, and what only some have may be missing. */
  either(parts, name) {
    const all = new Map();
    for (const field of parts.flatMap(p => p.members.map(m => this.field(m, name)))) {
      all.set(field.name, { ...field, times: (all.get(field.name)?.times ?? 0) + 1 });
    }
    return [...all.values()].map(f => (f.times < parts.length ? { ...f, type: `${f.type}?` } : f));
  }

  /** What a call takes has to be written as JSON, and made by a screen. */
  markTaken(type) {
    const name = type.replace(/[^A-Za-z]/g, '');
    const what = this.made.get(name);
    if (!what || this.taken.has(name)) return;
    this.taken.add(name);
    for (const field of what.fields ?? []) this.markTaken(field.type);
  }

  call(name) {
    const node = this.files.map(f => f.functions.get(name)).find(Boolean);
    if (!node) this.stop(`The door gives ${name}, which is not a function in data-api/`);
    if (!node.returnType) this.stop(`${name} does not say what it gives`);
    // One that may be left out is for the browser (openFullVision's sign-in check).
    if (node.params.some(p => p.type === 'ObjectPattern'))
      this.stop(`Give each argument of ${name} a name: Swift calls it by that`);
    const takes = node.params
      .filter(p => !p.optional)
      .map(p => ({ name: p.name, type: this.type(p.typeAnnotation.typeAnnotation, `${name}(${p.name})`) }));
    takes.forEach(t => this.markTaken(t.type));
    const back = node.returnType.typeAnnotation;
    const isNothing = /"TSVoidKeyword"/.test(JSON.stringify(back));
    const gives = isNothing ? '' : ` -> ${this.type(back, name)}`;
    const list = takes.map((t, i) => `${i === 0 ? '_ ' : ''}${t.name}: ${t.type}`).join(', ');
    const asked = [`"${name}"`, ...takes.map(t => t.name)].join(', ');
    return `  public func ${name}(${list}) async throws${gives} { try await ${isNothing ? 'tell' : 'ask'}(${asked}) }`;
  }

  write(name, { kind, words, fields }) {
    const isTaken = this.taken.has(name);
    if (kind === 'id') {
      return [`  public struct ${name}: DoorId {`, ...stored([{ name: 'rawValue', type: 'String' }], true), '  }'];
    }
    if (kind === 'words') return enumOf(name, words, '  ');
    const isListed = fields.some(f => f.name === 'id');
    const traits = [isTaken ? 'Codable' : 'Decodable', 'Hashable', 'Sendable', ...(isListed ? ['Identifiable'] : [])];
    const own = fields.filter(f => f.words).flatMap(f => enumOf(f.type, f.words, '    '));
    return [`  public struct ${name}: ${traits.join(', ')} {`, ...own, ...stored(fields, isTaken), '  }'];
  }
}

const enumOf = (name, words, space) => [
  `${space}public enum ${name}: String, Codable, CaseIterable, Sendable {`,
  ...words.map(w => `${space}  case ${caseName(w)}${caseName(w) === w ? '' : ` = "${w}"`}`),
  `${space}}`,
];

/** A struct's values, and how a screen makes one it hands over. */
function stored(fields, isMade) {
  const values = fields.map(f => `    public let ${f.name}: ${f.type}`);
  if (!isMade) return values;
  const takes = fields.map(f => `${f.name}: ${f.type}`).join(', ');
  return [...values, `    public init(${takes}) {`, ...fields.map(f => `      self.${f.name} = ${f.name}`), '    }'];
}

/** The whole file. */
export function doorSwift() {
  const door = parse(DOOR, 'js');
  const from = door.filter(s => s.type === 'ImportDeclaration' && s.source.value.includes('/data-api/'));
  const names = from.flatMap(s => s.specifiers.map(p => p.imported.name)).filter(n => !ENGINE_ONLY.has(n));
  const paths = new Set(from.map(s => s.source.value.replace('../../', '')));
  const swift = new Swift([...paths, 'data-api/ids.ts'].map(declared));
  const calls = names.sort().map(name => swift.call(name));
  const types = [...swift.made].filter(([, what]) => what.kind).sort(([a], [b]) => (a < b ? -1 : 1));
  return [
    '// Made from data-api/ by scripts/door-swift.mjs. Never edit it: change the door, then run the script.',
    '// swift-format-ignore-file',
    '',
    'extension Door {',
    types.map(([name, what]) => swift.write(name, what).join('\n')).join('\n\n'),
    '}',
    '',
    '/// Every read and save, by the door’s own name. What each does is said there.',
    'extension Door {',
    ...calls,
    '}',
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(resolve(ROOT, MADE), doorSwift());
