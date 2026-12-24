// A value in the wrong shape shows as a blank (check.ts), so nobody would know it had come. The first time a field comes
// wrong it goes to the error reports: the field's name and what kind of thing came, never the thing itself, which can be a
// student's name or work.

/** What check.ts has just looked in, the latest first. The value it is handed next came out of one of these. */
const HELD = 8;
const things: object[] = [];
const lists: (readonly unknown[])[] = [];
let latest: object | null = null;

export function lookedIn(at: object): void {
  if (at === latest) return;
  latest = at;
  const held: object[] = Array.isArray(at) ? lists : things;
  held.unshift(at);
  if (held.length > HELD) held.pop();
}

/** A name from the code, not one that somebody typed. */
const isFieldName = (key: string): boolean => /^[a-z_]\w{0,39}$/.test(key);

function namesIn(thing: unknown, value: unknown): string {
  if (typeof thing !== 'object' || thing === null) return '';
  const names = Object.entries(thing).flatMap(([key, held]) =>
    held === value && isFieldName(key) ? [`"${key}"`] : [],
  );
  return names.slice(0, 3).join(' or ');
}

/** The field a value came from, or the few it could be. */
function placeOf(value: unknown): string {
  const list = lists[0];
  const inLast = list === latest && list?.includes(value);
  const names = firstName([...things, ...lists.flatMap(held => held.slice(0, 500))], inLast ? list : value);
  if (inLast) return names ? `An item of ${names}` : 'An item of a list';
  return names ? `The field ${names}` : 'A field';
}

function firstName(among: readonly unknown[], value: unknown): string {
  for (const thing of among) {
    const names = namesIn(thing, value);
    if (names) return names;
  }
  return '';
}

const KINDS: Readonly<Record<string, string>> = { string: 'words', boolean: 'a yes or no', object: 'a set of fields' };
const kindOf = (value: unknown): string =>
  Array.isArray(value) ? 'a list' : (KINDS[typeof value] ?? `a ${typeof value}`);

/** Looking for a name takes a moment, and a whole class can come wrong on every draw. */
let looksLeft = 1000;
/** On one visit. Past these, something bigger is wrong, and it has been told. */
const MOST = 20;
const told = new Set<string>();

/** `value` came where `wanted` belongs. */
export function tellMalformed(value: unknown, wanted: string): void {
  if (looksLeft === 0 || told.size === MOST) return;
  looksLeft -= 1;
  const what = `${placeOf(value)} came as ${kindOf(value)}, not ${wanted}.`;
  if (told.has(what)) return;
  told.add(what);
  if (typeof reportError === 'function') reportError(new Error(what));
}
