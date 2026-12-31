// The door's types and calls in Swift, and the page rules' beside them, made from data-api/ and features/*/model
// themselves, so the iPhone app can't ask for something that isn't there, or miss a change to what it gets
// (docs/data-api.md).
//
//   node scripts/door-swift.mjs     writes Door+Made.swift and Rules+Made.swift in ios/TeacherKit/…/Door/
//
// Made, never committed: every page's pull request would collide on them. npm ci makes them, and so do ios/test-kit.sh and
// ios/test.sh before they build.
//
// It reads what each file says, and works nothing out: a read, a save or a rule given to the app names the type of
// everything it takes and gives. It stops, and says where, at a type it has no Swift for.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parseAst } from 'vite';

const ROOT = resolve(import.meta.dirname, '..');
const FOLDER = 'ios/TeacherKit/Sources/TeacherKit/Door';
export const MADE = `${FOLDER}/Door+Made.swift`;
export const MADE_RULES = `${FOLDER}/Rules+Made.swift`;
/** What the pack gives the app's engine by name: the door, and what each page lists for itself (features/<page>/mac/). */
const DOOR = 'scripts/teacher-pack/door.mjs';
const pagesOwn = list =>
  readdirSync(resolve(ROOT, 'features'))
    .sort()
    .map(page => `features/${page}/mac/${list}.ts`)
    .filter(file => existsSync(resolve(ROOT, file)));
/** The engine itself hears these (door.mjs, at its end). A screen in Swift has no use for them. */
const ENGINE_ONLY = new Set(['onChange', 'dataVersion']);
const PLAIN = { TSStringKeyword: 'String', TSNumberKeyword: 'Double', TSBooleanKeyword: 'Bool' };

/** Every file the Swift is made from, a file of types alone too, which no pack holds. */
const madeFrom = new Set();
const read = path => {
  madeFrom.add(path);
  return readFileSync(resolve(ROOT, path), 'utf8');
};
const parse = (path, lang) => parseAst(read(path), { lang }).body;
const capital = word => word[0].toUpperCase() + word.slice(1);
/** 'not a possible mark' as a Swift name. */
const caseName = text => text.replace(/[^A-Za-z0-9]+(.)/g, (_, letter) => letter.toUpperCase());
/** A word Swift keeps for itself is a name in backticks. */
const swiftName = name =>
  ['return', 'default', 'case', 'in', 'is', 'as', 'do', 'for', 'private', 'class', 'switch'].includes(name)
    ? `\`${name}\``
    : name;
/** A door type is `Door.Student` in Swift, and a page rule's `Rules.Sheet`. */
const homeOf = path => (path.startsWith('data-api/') ? 'Door' : 'Rules');

/** Fixed words as constants: a page's (features/<page>/model/labels.ts, `LABELS`) as `Rules.GradebookLabels.newestFirst`, and the shared parts' (ui/labels.ts) as `Rules.SharedLabels.undo`. */
function labelsSwift() {
  const pages = readdirSync(resolve(ROOT, 'features'))
    .filter(page => existsSync(resolve(ROOT, 'features', page, 'model/labels.ts')))
    .sort()
    .map(page => [capital(caseName(page)), `features/${page}/model/labels.ts`, 'LABELS']);
  // A page with many words keeps some in a file of their own: importLabels.ts, `IMPORT_LABELS`.
  const parts = pages.flatMap(([name, file]) =>
    readdirSync(resolve(ROOT, posix.dirname(file)))
      .filter(each => /^[a-z]+Labels\.ts$/.test(each))
      .sort()
      .map(each => {
        const part = each.replace('Labels.ts', '');
        return [name + capital(part), `${posix.dirname(file)}/${each}`, `${part.toUpperCase()}_LABELS`];
      }),
  );
  // Print Reports keeps its hints and messages apart from its labels: `Rules.PrintReportsWordsLabels`.
  const hints = pages
    .map(([name, file]) => [`${name}Words`, file, 'WORDS'])
    .filter(([, file]) => declared(file).words.has('WORDS'));
  return [...pages, ...parts, ...hints, ['Shared', 'ui/labels.ts', 'LABELS']].flatMap(([name, file, words]) => {
    const labels = declared(file).words.get(words) ?? [];
    const lines = labels.map(
      ({ key, value }) => `    public static let ${swiftName(key.name)} = ${JSON.stringify(value.value)}`,
    );
    return ['', `  public enum ${name}Labels {`, ...lines, '  }'];
  });
}

/** What a file declares by name: its types, its lists (`const ORDERS = [...] as const`), its labels (`const LABELS = {...} as const`) and its functions, and where
    each name it imports comes from. */
function declared(path) {
  const found = {
    path,
    types: new Map(),
    lists: new Map(),
    functions: new Map(),
    imports: new Map(),
    words: new Map(),
  };
  for (const statement of parse(path, 'ts')) {
    if (statement.type === 'ImportDeclaration' && statement.source.value.startsWith('.')) {
      const from = posix.join(posix.dirname(path), statement.source.value);
      for (const { local, imported } of statement.specifiers)
        found.imports.set(local.name, { path: from, name: imported?.name ?? local.name });
    }
    // What it hands on from another file (`export { settled } from './markShapes.ts'`) is found there.
    if (statement.type === 'ExportNamedDeclaration' && statement.source?.value.startsWith('.')) {
      const from = posix.join(posix.dirname(path), statement.source.value);
      for (const { local, exported } of statement.specifiers)
        if (!found.imports.has(exported.name)) found.imports.set(exported.name, { path: from, name: local.name });
    }
    const node = statement.declaration ?? statement;
    if (/^TS(Interface|TypeAlias)Declaration$/.test(node.type)) found.types.set(node.id.name, node);
    if (node.type === 'FunctionDeclaration') found.functions.set(node.id.name, node);
    for (const { id, init } of node.type === 'VariableDeclaration' ? node.declarations : []) {
      const value = init?.type === 'TSAsExpression' ? init.expression : init;
      if (value?.type === 'ArrayExpression') found.lists.set(id.name, value.elements);
      if (value?.type === 'ObjectExpression') found.words.set(id.name, value.properties);
      // `kept(read)` is the read, and so is `keptForStudent(read)`.
      const isKept = value?.type === 'CallExpression' && ['kept', 'keptForStudent'].includes(value.callee.name);
      const made = isKept ? value.arguments[0] : value;
      if (made?.type === 'ArrowFunctionExpression') found.functions.set(id.name, made);
    }
  }
  return found;
}

/** What a list hands the app, each with the file it is from: the pack's (`globalThis.FullVisionDoor = {...}`) or a page's
 * (`export { readSheet } from '../model/sheet.ts';`). Swift calls it by its name there, and is given the arguments of the
 * function of that name, so the two have to be one. */
export function given(text, file) {
  const { body } = parseAst(text, { lang: file.endsWith('.ts') ? 'ts' : 'js' });
  return (file.endsWith('.ts') ? pageGives(body, file) : packGives(body, file)).map(({ name, path }) => ({
    name,
    path: posix.join(posix.dirname(file), path),
  }));
}

function pageGives(body, file) {
  return body.flatMap(({ type, source, specifiers }) => {
    if (type !== 'ExportNamedDeclaration' || !source)
      throw new Error(`${file} is a list: each line of it is export { name } from '…'`);
    return specifiers.map(({ local, exported }) => {
      if (local.name !== exported.name)
        throw new Error(`${file} gives ${exported.name}: it has to be the function of that name`);
      return { name: exported.name, path: source.value };
    });
  });
}

function packGives(body, pack) {
  const from = new Map(
    body
      .filter(s => s.type === 'ImportDeclaration')
      .flatMap(s => s.specifiers.map(p => [p.local.name, { name: p.imported?.name, path: s.source.value }])),
  );
  const { properties } = body.map(s => s.expression?.right).find(value => value?.type === 'ObjectExpression');
  return properties.map(({ key, value }) => {
    const source = from.get(value?.name);
    if (!key || source?.name !== key.name)
      throw new Error(`${pack} gives ${key?.name ?? 'a list'}: it has to be the imported function of that name`);
    return { name: key.name, path: source.path };
  });
}

/** The types a Swift type names: `[String: ClassDates]?` names two. */
const namesIn = type => type.match(/\w+/g) ?? [];

export class Swift {
  constructor() {
    this.files = new Map();
    this.made = new Map();
    this.taken = new Set();
    /** The door's types a page rule names: Rules gives each its own name for it. */
    this.borrowed = new Set();
    this.isRules = false;
  }

  stop(why) {
    throw new Error(`${why} (scripts/door-swift.mjs)`);
  }

  file(path) {
    if (!this.files.has(path)) this.files.set(path, declared(path));
    return this.files.get(path);
  }

  /** The file that declares `name`, as `from` sees it: its own, or the one it imports it from. */
  where(kind, name, from) {
    if (from[kind].has(name)) return from;
    const source = from.imports.get(name);
    return source ? this.where(kind, source.name, this.file(source.path)) : null;
  }

  /** The words of `'a' | 'b'`, `'all' | keyof Waiting` or `(typeof LIST)[number]`, or null. */
  words(type, from) {
    if (type.type === 'TSUnionType') {
      const words = type.types.flatMap(t => {
        if (t.type === 'TSLiteralType') return [t.literal.value];
        return t.type === 'TSTypeOperator' && t.operator === 'keyof' ? this.keys(t.typeAnnotation, from) : [null];
      });
      return words.every(w => typeof w === 'string') ? words : null;
    }
    const list = type.type === 'TSIndexedAccessType' && type.objectType.exprName?.name;
    if (!list) return null;
    const file = this.where('lists', list, from);
    if (!file) return this.stop(`No list called ${list}`);
    // `[...OWN, 'more']` has another list's words in it.
    const values = each =>
      each.type === 'SpreadElement' ? file.lists.get(each.argument.name).flatMap(values) : each.value;
    return file.lists.get(list).flatMap(values);
  }

  /** The names of an interface's fields. */
  keys(type, from) {
    const name = type.typeName?.name;
    const file = name && this.where('types', name, from);
    const fields = file?.types.get(name).body?.body;
    return fields ? fields.map(field => field.key.name) : this.stop(`No fields to name in keyof ${name}`);
  }

  /** The Swift for a type. `place` names it when it has no name of its own: a field's own list of words. */
  type(node, place, from) {
    const plain = PLAIN[node.type];
    if (plain) return plain;
    if (node.type === 'TSParenthesizedType') return this.type(node.typeAnnotation, place, from);
    if (node.type === 'TSTypeOperator') return this.type(node.typeAnnotation, place, from);
    if (node.type === 'TSArrayType') return `[${this.type(node.elementType, place, from)}]`;
    if (node.type === 'TSLiteralType') return this.literal(node.literal.value, place);
    if (node.type === 'TSTypeReference') return this.reference(node, place, from);
    if (node.type === 'TSUnionType') {
      const some = node.types.filter(t => t.type !== 'TSNullKeyword');
      if (some.length < node.types.length) {
        return this.type(some.length === 1 ? some[0] : { ...node, types: some }, place, from) + '?';
      }
      const kinds = new Set(
        some.map(t => (t.type === 'TSLiteralType' || t.type === 'TSUnaryExpression' ? this.type(t, place, from) : '')),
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

  reference({ typeName, typeArguments }, place, from) {
    const inside = typeArguments?.params ?? [];
    if (typeName.name === 'Readonly') return this.type(inside[0], place, from);
    if (typeName.name === 'Promise') return this.type(inside[0], place, from);
    if (typeName.name === 'Record')
      return `[${this.type(inside[0], place, from)}: ${this.type(inside[1], place, from)}]`;
    return this.named(typeName.name, from);
  }

  named(given, from) {
    const file = this.where('types', given, from);
    if (!file) this.stop(`No type called ${given} in ${from.path}`);
    // A name a file gave it as it imported it is not its name.
    const name = file.types.has(given) ? given : [...from.imports].find(([local]) => local === given)[1].name;
    const node = file.types.get(name) ?? this.where('types', name, file).types.get(name);
    const had = this.made.get(name);
    // A page can't import another's type, so two may write the same one: Swift has it once.
    if (had && had.path !== file.path && !this.isSame(had, node, name, file))
      this.stop(`Two types are called ${name}, in ${had.path} and ${file.path}: Swift needs one name each`);
    if (this.isRules && homeOf(file.path) === 'Door') this.borrowed.add(name);
    if (had) return had.swift;
    const shape = node.typeAnnotation;
    if (shape?.type === 'TSTypeReference' && shape.typeName.name === 'Id') return this.keep(name, file, { kind: 'id' });
    const words = shape && this.words(shape, file);
    if (words) return this.keep(name, file, { kind: 'words', words });
    const parts = shape?.type === 'TSUnionType' ? shape.types : [];
    if (!shape || parts.some(t => t.type === 'TSTypeLiteral')) {
      this.keep(name, file, { kind: 'fields', fields: [] });
      this.made.get(name).fields = shape ? this.either(parts, name, file) : this.fields(node, name, file);
      return name;
    }
    // Another name for a plain value.
    this.made.set(name, { path: file.path, swift: this.type(shape, name, file) });
    return this.made.get(name).swift;
  }

  isSame(had, node, name, file) {
    return node.type === 'TSInterfaceDeclaration' && isDeepStrictEqual(had.fields, this.fields(node, name, file));
  }

  borrow(name) {
    if (this.made.get(name)?.home === 'Door') this.borrowed.add(name);
  }

  keep(name, file, what) {
    this.made.set(name, { swift: name, path: file.path, home: homeOf(file.path), ...what });
    return name;
  }

  fields(node, name, from) {
    const above = node.extends.flatMap(({ expression }) => {
      this.named(expression.name, from);
      const { fields } = this.made.get(expression.name);
      // What a rule's type has from a door's names the door's types, as its own fields do.
      if (this.isRules) for (const { type } of fields) for (const each of namesIn(type)) this.borrow(each);
      return fields;
    });
    return [...above, ...node.body.body.map(field => this.field(field, name, from))];
  }

  field({ key, typeAnnotation, optional }, name, from) {
    const words = this.words(typeAnnotation.typeAnnotation, from);
    const field = words
      ? { name: key.name, type: capital(key.name), words }
      : { name: key.name, type: this.type(typeAnnotation.typeAnnotation, `${name}.${key.name}`, from) };
    // `isDanger?: true` may not be there. Asked for all the same, it would lose Swift the whole answer it is in.
    // One that may be null as well is handed over as null.
    return optional && !field.type.endsWith('?') ? { ...field, type: `${field.type}?`, isLeftOut: true } : field;
  }

  /** `{ saved: true } | { saved: false; why }`: one shape, and what only some have may be missing. Handed over, it is left
   * out when nil: a rule asks `'why' in answer`. */
  either(parts, name, from) {
    const all = new Map();
    for (const field of parts.flatMap(p => p.members.map(m => this.field(m, name, from)))) {
      all.set(field.name, { ...field, times: (all.get(field.name)?.times ?? 0) + 1 });
    }
    return [...all.values()].map(f =>
      f.times < parts.length && !f.isLeftOut ? { ...f, type: `${f.type}?`, isLeftOut: true } : f,
    );
  }

  /** What a call takes has to be written as JSON, and made by a screen. */
  markTaken(type) {
    for (const name of namesIn(type)) {
      const what = this.made.get(name);
      if (!what || this.taken.has(name)) continue;
      this.taken.add(name);
      for (const field of what.fields ?? []) this.markTaken(field.type);
    }
  }

  call(name, path) {
    const from = this.file(path);
    const node = from.functions.get(name);
    if (!node) this.stop(`The pack gives ${name}, which is not a function in ${path}`);
    if (!node.returnType) this.stop(`${name} does not say what it gives`);
    if (node.params.some(p => p.type !== 'Identifier' && p.type !== 'AssignmentPattern'))
      this.stop(`Give each argument of ${name} a name: Swift calls it by that`);
    // One that may be left out is for the browser (openFullVision's sign-in check), or for a test (readSheet's door).
    // Swift hands over the rest by their places, so it has to be last.
    const isLeftOut = p => p.optional || p.type === 'AssignmentPattern';
    const taken = node.params.filter(p => !isLeftOut(p));
    if (node.params.slice(0, taken.length).some(isLeftOut))
      this.stop(`Put what ${name} can do without after what it needs: Swift hands over its arguments by place`);
    const takes = taken.map(p => ({
      name: p.name.replace(/^_/, ''), // one the web hands over and the door has no use for
      type: this.type(p.typeAnnotation.typeAnnotation, `${name}(${p.name})`, from),
    }));
    takes.forEach(t => this.markTaken(t.type));
    const back = node.returnType.typeAnnotation;
    const isNothing = /"TSVoidKeyword"/.test(JSON.stringify(back));
    const gives = isNothing ? '' : ` -> ${this.type(back, name, from)}`;
    const list = takes.map((t, i) => `${i === 0 ? '_ ' : ''}${t.name}: ${t.type}`).join(', ');
    const asked = [`"${name}"`, ...takes.map(t => t.name)].join(', ');
    return `  public func ${name}(${list}) async throws${gives} { try await ${isNothing ? 'tell' : 'ask'}(${asked}) }`;
  }

  /** Every call these lists give, in order of name. Two pages may list one function; a name is only ever one function. */
  calls(files) {
    const paths = new Map();
    for (const file of files)
      for (const { name, path } of given(read(file), file)) {
        const had = paths.get(name) ?? path;
        if (had !== path)
          this.stop(`${name} is in ${had} and in ${path}: the Mac calls it by name, so give one another`);
        paths.set(name, path);
      }
    return [...paths]
      .filter(([name]) => !ENGINE_ONLY.has(name))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, path]) => this.call(name, path));
  }

  write(name, { kind, words, fields }) {
    const isTaken = this.taken.has(name);
    if (kind === 'id') {
      return [
        `  public struct ${name}: DoorId {`,
        ...stored([{ name: 'rawValue', type: 'String' }], true, 'let'),
        '  }',
      ];
    }
    if (kind === 'words') return enumOf(name, words, '  ');
    const isListed = fields.some(f => f.name === 'id');
    const traits = [isTaken ? 'Codable' : 'Decodable', 'Hashable', 'Sendable', ...(isListed ? ['Identifiable'] : [])];
    const own = fields.filter(f => f.words).flatMap(f => enumOf(f.type.replace('?', ''), f.words, '    '));
    return [
      `  public struct ${name}: ${traits.join(', ')} {`,
      ...own,
      ...stored(fields, isTaken),
      ...(isTaken ? handedOver(fields) : []),
      '  }',
    ];
  }

  /** The types that live in `home`, each written out, in order of name. */
  types(home) {
    return [...this.made]
      .filter(([, what]) => what.kind && what.home === home)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, what]) => this.write(name, what).join('\n'))
      .join('\n\n');
  }
}

const enumOf = (name, words, space) => [
  `${space}public enum ${name}: String, Codable, CaseIterable, Sendable {`,
  ...words.map(w => `${space}  case ${swiftName(caseName(w))}${caseName(w) === w ? '' : ` = "${w}"`}`),
  `${space}}`,
];

/** A struct's values, and how a screen makes one it hands over, or changes its own copy of it. */
function stored(fields, isMade, word = isMade ? 'var' : 'let') {
  const values = fields.map(f => `    public ${word} ${f.name}: ${f.type}`);
  if (!isMade) return values;
  const takes = fields.map(f => `${f.name}: ${f.type}`).join(', ');
  return [...values, `    public init(${takes}) {`, ...fields.map(f => `      self.${f.name} = ${f.name}`), '    }'];
}

/** Swift leaves out what is nil, and a rule that asks `date === null` would hear undefined. So a struct a screen hands over
 * with a `| null` in it says null. */
function handedOver(fields) {
  if (!fields.some(f => f.type.endsWith('?') && !f.isLeftOut)) return [];
  const lines = fields.map(
    f => `      try values.${f.isLeftOut ? 'encodeIfPresent' : 'encode'}(${f.name}, forKey: .${f.name})`,
  );
  return [
    '    public func encode(to encoder: any Encoder) throws {',
    '      var values = encoder.container(keyedBy: CodingKeys.self)',
    ...lines,
    '    }',
  ];
}

/** Both files, each whole, and what they are made from. The door is read first, so a type a rule borrows from it is written there. */
export function madeSwift() {
  const swift = new Swift();
  const doorCalls = swift.calls([DOOR, ...pagesOwn('door')]);
  swift.isRules = true;
  const ruleCalls = swift.calls(pagesOwn('rules'));
  const borrowed = [...swift.borrowed]
    .filter(name => swift.made.get(name)?.kind) // one that is only another name for a number has no type of its own
    .sort()
    .map(name => `  public typealias ${name} = Door.${name}`);
  const door = [
    '// Made from data-api/ by scripts/door-swift.mjs. Never edit it: change the door, then run the script.',
    '// swift-format-ignore-file',
    '',
    'extension Door {',
    swift.types('Door'),
    '}',
    '',
    '/// Every read and save, by the door’s own name. What each does is said there.',
    'extension Door {',
    ...doorCalls,
    '}',
    '',
  ];
  const rules = [
    '// Made from features/*/model by scripts/door-swift.mjs. Never edit it: change the rule, then run the script.',
    '// swift-format-ignore-file',
    '',
    '/// What the door gives, by the name a rule knows it by.',
    'extension Rules {',
    ...borrowed,
    '}',
    '',
    'extension Rules {',
    swift.types('Rules'),
    ...labelsSwift(),
    '}',
    '',
    '/// Every rule a screen asks for, by its own name. What each does is said there.',
    'extension Rules {',
    ...ruleCalls,
    '}',
    '',
  ];
  return { door: door.join('\n'), rules: rules.join('\n'), from: [...madeFrom] };
}

/** Writes both. One that says the same is left alone, so Xcode doesn't build it again. */
export function writeMadeSwift() {
  const { door, rules } = madeSwift();
  for (const [file, text] of [
    [resolve(ROOT, MADE), door],
    [resolve(ROOT, MADE_RULES), rules],
  ])
    if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeMadeSwift();
