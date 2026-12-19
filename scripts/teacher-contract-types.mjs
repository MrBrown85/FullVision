// Reads types/database.d.ts and turns a database call's argument and answer types into JSON Schema,
// for scripts/build-teacher-contract.mjs and tests/teacher-app-contract.test.js.
//
// It reads only the kinds of type the file uses: string, number, boolean, Json, undefined, null, string
// literals, arrays, objects, unions, Record<PropertyKey, never> (no arguments) and a named composite type
// (Database["public"]["CompositeTypes"][name]). Anything else stops with the call's name; it never guesses.

function tokenize(text) {
  const out = [];
  const re = /[ \t\r]*(\n|"[^"]*"|[A-Za-z_][A-Za-z_0-9]*|\d+|[{}[\]<>|:;,?()])/y;
  let m;
  const body = text.replace(/\/\/[^\n]*/g, '');
  while (re.lastIndex < body.length && (m = re.exec(body))) out.push(m[1]);
  return out;
}

/** A tiny reader over the tokens of one type. */
function reader(tokens) {
  let i = 0;
  const fail = why => {
    throw new Error(`${why} (near "${tokens.slice(i, i + 6).join(' ')}")`);
  };
  const skipNl = () => {
    while (tokens[i] === '\n') i++;
  };
  const peek = () => {
    skipNl();
    return tokens[i];
  };
  const take = want => {
    skipNl();
    if (want && tokens[i] !== want) fail(`expected ${want}`);
    return tokens[i++];
  };
  return { fail, peek, take, raw: () => tokens[i], step: () => i++ };
}

const SIMPLE = { string: { type: 'string' }, number: { type: 'number' }, boolean: { type: 'boolean' }, Json: {} };

function parseObject(r, composites) {
  r.take('{');
  const properties = {};
  const required = [];
  for (;;) {
    while (['\n', ';', ','].includes(r.peek())) r.take();
    if (r.peek() === '}') break;
    let name = r.take();
    if (name.startsWith('"')) name = name.slice(1, -1);
    const optional = r.peek() === '?' && r.take('?');
    r.take(':');
    properties[name] = parseUnion(r, composites);
    if (!optional) required.push(name);
  }
  r.take('}');
  return { type: 'object', properties, ...(required.length ? { required: required.sort() } : {}) };
}

function parseName(r, composites) {
  const name = r.take();
  if (SIMPLE[name]) return structuredClone(SIMPLE[name]);
  if (name === 'undefined') return { 'x-void': true };
  if (name === 'null') return { type: 'null' };
  if (name === 'Record') {
    const rest = [r.take('<'), r.take(), r.take(','), r.take(), r.take('>')];
    if (rest[1] === 'PropertyKey' && rest[3] === 'never') return { type: 'object', properties: {} };
    r.fail('Record other than Record<PropertyKey, never>');
  }
  if (name === 'Database') {
    const parts = [];
    while (r.peek() === '[') parts.push((r.take('['), r.take()), r.take(']'));
    const key = parts.filter(p => p !== ']').map(p => p.replace(/"/g, ''));
    if (key[0] === 'public' && key[1] === 'CompositeTypes' && composites[key[2]])
      return structuredClone(composites[key[2]]);
    r.fail(`the type Database[${key.join('][')}]`);
  }
  return r.fail(`the type ${name}`);
}

function parsePrimary(r, composites) {
  const t = r.peek();
  let s;
  if (t === '{') s = parseObject(r, composites);
  else if (t === '(') (r.take(), (s = parseUnion(r, composites)), r.take(')'));
  else if (t.startsWith('"')) s = { type: 'string', enum: [r.take().slice(1, -1)] };
  else s = parseName(r, composites);
  while (r.peek() === '[') (r.take('['), r.take(']'), (s = { type: 'array', items: s }));
  return s;
}

/** Joins what a union holds: the same simple type twice is one; null makes it nullable. */
function joinUnion(parts) {
  const nullable = parts.some(p => p.type === 'null');
  let rest = parts.filter(p => p.type !== 'null' && !p['x-void']);
  const optional = rest.length !== parts.length - (nullable ? 1 : 0);
  if (rest.length > 1 && rest.every(p => p.type === 'string' && p.enum))
    rest = [{ type: 'string', enum: rest.flatMap(p => p.enum).sort() }];
  let s = rest.length === 1 ? rest[0] : rest.length === 0 ? { 'x-void': true } : { anyOf: rest };
  if (nullable && !s['x-void']) {
    if (typeof s.type === 'string') s = { ...s, type: [s.type, 'null'] };
    else if (Object.keys(s).length) s = { anyOf: [...(s.anyOf || [s]), { type: 'null' }] };
  }
  return optional && !s['x-void'] ? { ...s, 'x-undefined-ok': true } : s;
}

function parseUnion(r, composites) {
  if (r.peek() === '|') r.take();
  const parts = [parsePrimary(r, composites)];
  while (r.peek() === '|') (r.take(), parts.push(parsePrimary(r, composites)));
  return parts.length === 1 ? parts[0] : joinUnion(parts);
}

/** The text between the braces that open at `from` (an index of "{"). */
function blockAt(text, from) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(from, i + 1);
  }
  throw new Error('teacher contract: types/database.d.ts has an unclosed brace');
}

function publicBlock(text, key) {
  const pub = text.indexOf('\n  public: {');
  const at = text.indexOf(`\n    ${key}: {`, pub);
  if (pub < 0 || at < 0) throw new Error(`teacher contract: no public.${key} in types/database.d.ts`);
  return blockAt(text, text.indexOf('{', at));
}

/** Walks `{ name: <anything>; … }`, calling `each(name, reader)` with the reader set at the member's type. */
function eachMember(block, each) {
  const r = reader(tokenize(block));
  r.take('{');
  for (;;) {
    while (['\n', ';', ','].includes(r.peek())) r.take();
    if (r.peek() === '}') return;
    const name = r.take();
    r.take(':');
    each(name, r);
  }
}

/** Steps over one member's type without reading it (the parts of a call that are not its arguments or answer). */
function skipType(r) {
  let depth = 0;
  for (;;) {
    const t = r.raw();
    if (t === undefined) return;
    if (depth === 0 && t === '\n') {
      if (r.peek() !== '|') return;
      continue;
    }
    if (depth === 0 && (t === ';' || t === ',' || t === '}')) return;
    if (t === '{' || t === '[' || t === '(') depth++;
    if (t === '}' || t === ']' || t === ')') depth--;
    r.step();
  }
}

/**
 * Every call in `need` that is in the d.ts: name -> { args: JSON Schema of the arguments object, returns: JSON
 * Schema, or { "x-void": true } for a call that answers nothing }. It stops with a call's name if it cannot read
 * that call's types; the others in the file are not read at all.
 */
export function readCalls(dts, need) {
  const composites = {};
  eachMember(publicBlock(dts, 'CompositeTypes'), (name, r) => {
    try {
      composites[name] = parseObject(r, {});
    } catch {
      skipType(r); // not needed unless a call names it, and then that call stops with its own name
    }
  });
  const out = {};
  const wanted = new Set(need);
  eachMember(publicBlock(dts, 'Functions'), (name, r) => {
    if (!wanted.has(name)) return skipType(r);
    const call = {};
    eachMember2(r, name, (key, rr) => {
      if (key === 'Args') call.args = parseUnion(rr, composites);
      else if (key === 'Returns') call.returns = parseUnion(rr, composites);
      else skipType(rr);
    });
    if (!call.args || !call.returns) throw new Error(`teacher contract: cannot find Args and Returns of ${name}`);
    out[name] = call;
  });
  return out;
}

/** Like eachMember, on a reader already at the opening brace. */
function eachMember2(r, label, each) {
  try {
    r.take('{');
    for (;;) {
      while (['\n', ';', ','].includes(r.peek())) r.take();
      if (r.peek() === '}') return void r.take('}');
      const name = r.take();
      r.take(':');
      each(name, r);
    }
  } catch (e) {
    throw new Error(`teacher contract: cannot read the types of ${label}: ${e.message}`);
  }
}
