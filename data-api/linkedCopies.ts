// A change to work that is in other classes too: which classes have it, what the same change would be there, and making
// it. A field the other copy has changed for itself is left alone. The rules are today's (teacher/assessment-copy.ts);
// that it says what moves grades there, with Undo, is Colin's (docs/decisions/2026-12-23-how-the-other-pages-work.md,
// Assignments 5).
import { may } from './access.ts';
import { writeEdited } from './assessmentEdit.ts';
import { storedPiece } from './assessmentFields.ts';
import type { Fields } from './check.ts';
import { textOf } from './check.ts';
import { readClass } from './classes.ts';
import type { Move } from './gradeMoves.ts';
import { movesOf, undoneBy } from './gradeMoves.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import type { Part } from './linkedParts.ts';
import { PARTS, whereIs } from './linkedParts.ts';
import { plain, tagsOf } from './matching.ts';

/** A copy in another class, which is loaded. */
export interface LinkedCopy {
  readonly classId: ClassId;
  readonly id: AssessmentId;
  readonly className: string;
}

/** None for work that was never copied, or when the server can't be reached. */
export async function findLinked(classId: ClassId, id: AssessmentId): Promise<readonly LinkedCopy[]> {
  const group = textOf(storedPiece(classId, id)?.['copyGroup']);
  if (!group) return [];
  const copies = await whereIs(classId, group).catch(() => []);
  return copies.flatMap(copy => {
    const own = copy.classId === classId ? null : readClass(copy.classId);
    return own && may(copy.classId, 'edit') ? [{ ...copy, className: own.name }] : [];
  });
}

/** The same change, for one class. */
export interface LinkedChange {
  readonly copy: LinkedCopy;
  readonly says: readonly string[];
  /** What the copy keeps as its own. */
  readonly keeps: readonly string[];
  /** What it would do to grades there. */
  readonly moves: readonly Move[];
}

interface Planned {
  readonly change: LinkedChange;
  readonly before: Fields;
  readonly after: Fields;
}

/** Without competencies the other class doesn't have, which were left off its copy. */
function onlyThere(words: string, to: ClassId): string {
  const there = tagsOf(to).map(({ label }) => plain(label));
  return words
    .split('|')
    .filter(word => there.includes(word))
    .join('|');
}

function planFor(from: ClassId, before: Fields, after: Fields, copy: LinkedCopy): Planned | null {
  const to = copy.classId;
  const piece = storedPiece(to, copy.id);
  if (!piece) return null;
  const inWords = (part: Part, classId: ClassId, one: Fields) => {
    const words = part.inWords(classId, one, after);
    return part.name === 'competencies' ? onlyThere(words, to) : words;
  };
  const changed = PARTS.filter(part => inWords(part, from, before) !== inWords(part, from, after));
  const own = changed.filter(part => inWords(part, to, piece) !== inWords(part, from, before));
  const found = changed
    .filter(part => !own.includes(part))
    .map(part => ({ part, fields: part.there(from, after, to) }));
  const patch = found.reduce<Fields>((all, { fields }) => ({ ...all, ...fields }), {});
  const next = Object.fromEntries(Object.entries({ ...piece, ...patch }).filter(([, value]) => value !== undefined));
  return {
    before: structuredClone(piece),
    after: next,
    change: {
      copy,
      says: found.flatMap(({ part, fields }) => (fields ? part.says(to, next) : [])),
      keeps: [...own, ...found.flatMap(({ part, fields }) => (fields ? [] : part))].map(({ name }) => name),
      moves: movesOf(to, piece, next),
    },
  };
}

/** The same change in each class that has the work. Only those it would change. `before` and `after` are the work here,
    either side of the save. */
export async function readLinkedChanges(
  classId: ClassId,
  before: Fields,
  after: Fields,
): Promise<readonly LinkedChange[]> {
  if (!before['copyGroup']) return [];
  const copies = await findLinked(classId, toAssessmentId(after['id']));
  return copies.flatMap(copy => {
    const planned = planFor(classId, before, after, copy);
    return planned?.change.says.length ? planned.change : [];
  });
}

/** Makes them. Answers with what takes back the ones that moved grades, or null when none did. */
export function makeLinkedChanges(
  classId: ClassId,
  before: Fields,
  after: Fields,
  copies: readonly LinkedCopy[],
): (() => void) | null {
  const undos = copies.flatMap(copy => {
    const planned = planFor(classId, before, after, copy); // again, as the class is now
    if (!planned?.change.says.length || !may(copy.classId, 'edit')) return [];
    writeEdited(copy.classId, copy.id, planned.before, planned.after);
    return undoneBy(copy.classId, planned.before, planned.after) ?? [];
  });
  return undos.length ? () => undos.forEach(undo => undo()) : null;
}
