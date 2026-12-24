// The review Re-link and Import From CSV share: each incoming competency matched to the class, and what the teacher picks.
// Nothing changes until Apply.
import type { ClassCompetency, ClassMap } from '../../../data-api/classMap.ts';
import { readClassMap, readRemoved } from '../../../data-api/classMap.ts';
import type { CrosswalkRow } from '../../../data-api/curriculum.ts';
import { readBankCompetencies, readCrosswalk } from '../../../data-api/curriculum.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { MapChange, NewCompetency } from '../../../data-api/mapChanges.ts';
import { newCompetencyId } from '../../../data-api/mapChanges.ts';

export interface Addition {
  readonly incoming: NewCompetency;
  /** The teacher took it out of the class earlier: it comes back with its scores. */
  readonly removed: ClassCompetency | null;
  readonly isOn: boolean;
}
export interface Difference {
  readonly mine: ClassCompetency;
  readonly incoming: NewCompetency;
  readonly takesTheirs: boolean;
}
/** An older class's competency, and what the Ministry has now. */
export interface Replacement {
  readonly mine: ClassCompetency;
  readonly incoming: readonly NewCompetency[];
  readonly takesTheirs: boolean;
}
export interface OnlyMine {
  readonly mine: ClassCompetency;
  readonly isRemoved: boolean;
}

export interface Review {
  readonly classId: ClassId;
  /** The BC courses picked, or null for a file. */
  readonly courses: readonly string[] | null;
  readonly fileName: string;
  /** The class's map when it was worked out: if that changes, the review starts again. */
  readonly over: ClassMap;
  readonly add: readonly Addition[];
  readonly changed: readonly Difference[];
  readonly replaced: readonly Replacement[];
  /** The same but with no I Can statements yet: they take the incoming ones. */
  readonly filled: readonly { readonly mine: ClassCompetency; readonly incoming: NewCompetency }[];
  readonly onlyMine: readonly OnlyMine[];
  readonly same: readonly ClassCompetency[];
}

export const plain = (text: string): string => text.replaceAll(/\s+/g, ' ').trim().toLowerCase();
/** Without its closing full stop or curly quotes. */
const loose = (text: string): string =>
  plain(text)
    .replaceAll(/[‘’]/g, "'")
    .replaceAll(/[“”]/g, '"')
    .replace(/[.\s]+$/, '');
const areSame = (one: readonly string[], other: readonly string[]): boolean =>
  one.length === other.length && one.every((each, at) => plain(each) === plain(other[at] ?? ''));

/** What an incoming competency is known by, and the same of one of the class's: the bank's id, wording, code, then name. */
interface Key {
  readonly of: (incoming: NewCompetency) => string;
  readonly in: (mine: ClassCompetency) => readonly string[];
}
const BANK_ID: Key = { of: ({ bankId }) => bankId, in: ({ bankId }) => [bankId] };
const OTHER_KEYS: readonly Key[] = [
  { of: ({ source, words }) => plain(source || words), in: ({ source, words }) => [plain(source), plain(words)] },
  { of: ({ code }) => plain(code), in: ({ code }) => [plain(code)] },
  { of: ({ name }) => plain(name), in: ({ name }) => [plain(name)] },
];

type Pairs = ReadonlyMap<NewCompetency, ClassCompetency>;

/** One pass for each key, so a match by wording is never taken by an earlier one by code or name. */
function match(
  incoming: readonly NewCompetency[],
  mine: readonly ClassCompetency[],
  keys: readonly Key[],
  start: Pairs = new Map(),
): Pairs {
  const pairs = new Map(start);
  const used = new Set(start.values());
  for (const key of keys)
    for (const each of incoming) {
      const want = pairs.has(each) ? '' : key.of(each);
      const found = want && mine.find(one => !used.has(one) && key.in(one).includes(want));
      if (!found) continue;
      pairs.set(each, found);
      used.add(found);
    }
  return pairs;
}

interface Crossed {
  readonly pairs: Pairs;
  /** Wording the Ministry kept: it matches already, whatever name the old bank gave it. */
  readonly exact: ReadonlySet<ClassCompetency>;
  readonly replaced: ReadonlyMap<ClassCompetency, readonly NewCompetency[]>;
}

/** The older bank's row for one of the class's: by its wording, else by a code only one of each has. */
function oldRowOf(
  mine: ClassCompetency,
  all: readonly ClassCompetency[],
  rows: readonly CrosswalkRow[],
): CrosswalkRow | undefined {
  const words = (one: ClassCompetency) => [plain(one.source), plain(one.words)].filter(Boolean);
  const byWords = (one: ClassCompetency) => rows.find(row => words(one).includes(plain(row.words)));
  const found = byWords(mine);
  if (found) return found;
  const code = plain(mine.code);
  const [only, ...more] = rows.filter(row => code && plain(row.code) === code);
  const isAlone = all.filter(one => plain(one.code) === code).length === 1;
  return only && !more.length && isAlone && !all.some(one => byWords(one) === only) ? only : undefined;
}

/** What became of an older class's competencies, for those no bank id has matched. */
function cross(
  incoming: readonly NewCompetency[],
  mine: readonly ClassCompetency[],
  live: Pairs,
  rows: readonly CrosswalkRow[],
): Crossed {
  const pairs = new Map(live);
  const [exact, replaced] = [new Set<ClassCompetency>(), new Map<ClassCompetency, readonly NewCompetency[]>()];
  const free = new Map(incoming.filter(each => !live.has(each) && each.bankId).map(each => [each.bankId, each]));
  const used = new Set(live.values());
  for (const one of mine) {
    const row = used.has(one) ? undefined : oldRowOf(one, mine, rows);
    const now = row?.to.flatMap(id => free.get(id) ?? []) ?? [];
    if (!row || !now.length) continue;
    const kept = now.find(each => [one.source, one.words].some(words => words && loose(words) === loose(each.words)));
    if (kept && (row.isExact || row.to.length === 1)) {
      exact.add(one);
      pairs.set(kept, one);
      free.delete(kept.bankId);
    } else {
      replaced.set(one, now);
      for (const { bankId } of now) free.delete(bankId);
    }
  }
  return { pairs, exact, replaced };
}

function compare(mine: ClassCompetency, incoming: NewCompetency, isExact: boolean): 'same' | 'fill' | 'changed' {
  const isNamedSame = plain(mine.name) === plain(incoming.name);
  const isWordedSame = !mine.words.trim() || plain(mine.words) === plain(incoming.words);
  if (!(isNamedSame && isWordedSame) && !(isExact && loose(mine.words) === loose(incoming.words))) return 'changed';
  if (areSame(mine.iCan, incoming.iCan) || (isExact && mine.iCan.length)) return 'same';
  return !mine.iCan.length && incoming.iCan.length ? 'fill' : 'changed';
}

function reviewOf(
  classId: ClassId,
  incoming: readonly NewCompetency[],
  about: Pick<Review, 'courses' | 'fileName'>,
): Review {
  const over = readClassMap(classId);
  const mine = over.competencies;
  const byBank = match(incoming, mine, [BANK_ID]);
  const rows = about.courses ? readCrosswalk([...over.courses, ...about.courses]) : [];
  const { pairs: crossed, exact, replaced } = cross(incoming, mine, byBank, rows);
  const taken = new Set([...replaced.values()].flat());
  const [open, left] = [incoming.filter(each => !taken.has(each)), mine.filter(one => !replaced.has(one))];
  const pairs = match(open, left, OTHER_KEYS, crossed);
  const fresh = open.filter(each => !pairs.has(each));
  const back = match(fresh, readRemoved(classId), [BANK_ID, ...OTHER_KEYS]);
  // A class built from today's bank left out what it doesn't have on purpose.
  const isFromBank = mine.some(({ bankId }) => bankId);
  const compared = [...pairs].map(([each, one]) => ({
    mine: one,
    incoming: each,
    how: compare(one, each, exact.has(one)),
  }));
  const matched = new Set(pairs.values());
  return {
    ...about,
    classId,
    over,
    add: fresh.map(each => {
      const removed = back.get(each) ?? null;
      return { incoming: each, removed, isOn: removed !== null || !isFromBank };
    }),
    changed: compared
      .filter(({ how }) => how === 'changed')
      .map(({ mine: one, incoming: each }) => ({ mine: one, incoming: each, takesTheirs: false })),
    replaced: [...replaced].map(([one, now]) => ({ mine: one, incoming: now, takesTheirs: false })),
    filled: compared.filter(({ how }) => how === 'fill'),
    onlyMine: left.filter(one => !matched.has(one)).map(one => ({ mine: one, isRemoved: false })),
    same: compared.filter(({ how }) => how === 'same').map(({ mine: one }) => one),
  };
}

export const reviewCourses = (classId: ClassId, courses: readonly string[]): Review =>
  reviewOf(classId, readBankCompetencies(courses), { courses, fileName: '' });
export const reviewFile = (classId: ClassId, fileName: string, incoming: readonly NewCompetency[]): Review =>
  reviewOf(classId, incoming, { courses: null, fileName });

export const hasNewLink = ({ courses, over }: Review): boolean =>
  courses !== null && [...courses].sort().join('|') !== [...over.courses].sort().join('|');

/** The folder most of a merged competency's parts go to. '' for none. */
export function homeOf({ incoming }: Replacement): string {
  const folders = incoming.map(({ folder }) => folder).filter(Boolean);
  const countOf = (folder: string) => folders.filter(each => each === folder).length;
  return folders.reduce((best, folder) => (best && countOf(best) >= countOf(folder) ? best : folder), '');
}

/** One for one, it takes the new name, code, wording and course, and keeps its scores. One for several, they are added in
    their folders, and it moves beside them, unchanged. */
function replacing(review: Review, replacement: Replacement): readonly MapChange[] {
  const { mine, incoming } = replacement;
  const [first, ...more] = incoming;
  if (!first) return [];
  if (!more.length) {
    const { name, code, words, source, iCan, bankId, course } = first;
    const own = review.over.subjects.find(
      ({ id, name: called }) => id === course?.key || plain(called) === plain(course?.name ?? ''),
    );
    const to = {
      name,
      code,
      words,
      source,
      iCan,
      bankId,
      ...(own && own.id !== mine.subject && { subject: own.id, colour: own.colour }),
    };
    return [{ kind: 'edit', id: mine.id, to }];
  }
  const home = homeOf(replacement);
  return [
    ...incoming.map(each => ({
      kind: 'add' as const,
      id: newCompetencyId(),
      competency: { ...each, makesFolder: true },
    })),
    ...(home ? [{ kind: 'into' as const, id: mine.id, folder: home }] : []),
  ];
}

/** Everything Apply does, together. */
export function changesOf(review: Review): readonly MapChange[] {
  const { add, changed, replaced, filled, onlyMine, courses } = review;
  const back = add.flatMap(({ removed, isOn }) => (removed && isOn ? removed.id : []));
  const gone = onlyMine.flatMap(({ mine, isRemoved }) => (isRemoved ? mine.id : []));
  return [
    ...(back.length ? [{ kind: 'put back' as const, ids: back }] : []),
    ...replaced.filter(({ takesTheirs }) => takesTheirs).flatMap(each => replacing(review, each)),
    ...add
      .filter(({ removed, isOn }) => !removed && isOn)
      .map(({ incoming }) => ({ kind: 'add' as const, id: newCompetencyId(), competency: incoming })),
    ...filled.map(({ mine, incoming }) => ({ kind: 'edit' as const, id: mine.id, to: { iCan: incoming.iCan } })),
    ...changed
      .filter(({ takesTheirs }) => takesTheirs)
      .map(({ mine, incoming: { name, words, source, iCan } }) => ({
        kind: 'edit' as const,
        id: mine.id,
        to: { ...(name && { name }), words, iCan, ...(source && { source }) },
      })),
    ...(gone.length ? [{ kind: 'remove' as const, ids: gone }] : []),
    ...(courses && hasNewLink(review) ? [{ kind: 'courses' as const, courses }] : []),
  ];
}

const flipped = <T>(rows: readonly T[], one: T, to: Partial<T>): readonly T[] =>
  rows.map(row => (row === one ? { ...row, ...to } : row));
export const tickAdd = (review: Review, one: Addition): Review => ({
  ...review,
  add: flipped(review.add, one, { isOn: !one.isOn }),
});
export const pickChanged = (review: Review, one: Difference, takesTheirs: boolean): Review => ({
  ...review,
  changed: flipped(review.changed, one, { takesTheirs }),
});
export const pickReplaced = (review: Review, one: Replacement, takesTheirs: boolean): Review => ({
  ...review,
  replaced: flipped(review.replaced, one, { takesTheirs }),
});
export const pickMine = (review: Review, one: OnlyMine, isRemoved: boolean): Review => ({
  ...review,
  onlyMine: flipped(review.onlyMine, one, { isRemoved }),
});
