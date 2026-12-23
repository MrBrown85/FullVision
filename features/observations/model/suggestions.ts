// What is offered under the note while shorthand is typed.
import type { ObservationType, Starter, Tag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Token } from './shorthand.ts';
import { studentsLike, tagsLike, typesLike } from './shorthand.ts';
import { typeName } from './kinds.ts';
import { LABELS } from './labels.ts';
import { startersLike } from './starters.ts';

export type Suggestion =
  | { readonly does: 'student'; readonly student: Student }
  | { readonly does: 'tag'; readonly tag: Tag }
  /** Makes a tag of that name. */
  | { readonly does: 'newTag'; readonly name: string }
  | { readonly does: 'type'; readonly type: ObservationType }
  | { readonly does: 'starter'; readonly starter: Starter }
  /** Goes to where starters are edited. */
  | { readonly does: 'edit' };

/** What a line is picked by, and its words. */
export function lineOf(line: Suggestion): { readonly id: string; readonly name: string } {
  switch (line.does) {
    case 'student':
      return line.student;
    case 'tag':
      return line.tag;
    case 'newTag':
      return { id: 'new', name: `+ New Tag “${line.name}”` };
    case 'type':
      return { id: line.type, name: typeName(line.type) };
    case 'starter':
      return { id: line.starter.id, name: line.starter.text };
    case 'edit':
      return { id: 'edit', name: LABELS.editStarters };
  }
}

interface Suggested {
  readonly heading: string | null;
  /** Said when nothing matches. */
  readonly note: string | null;
  readonly lines: readonly Suggestion[];
  /** Whether Return picks the first line. If not, it adds the observation. */
  readonly isReady: boolean;
}

const MOST = 8;

function starterLines(sought: string, starters: readonly Starter[]): Suggested {
  const likely = startersLike(sought, starters).slice(0, MOST);
  const none = starters.length ? `No starter matches “${sought}”.` : 'You have no sentence starters yet.';
  return {
    heading: likely.length && !sought ? 'Most Used' : null,
    note: likely.length ? null : none,
    lines: [...likely.map(starter => ({ does: 'starter', starter }) as const), { does: 'edit' }],
    isReady: likely.length > 0,
  };
}

function tagLines(sought: string, tags: readonly Tag[]): Suggested | null {
  const likely = tagsLike(sought, tags).slice(0, MOST);
  if (likely.length)
    return { heading: null, note: null, lines: likely.map(tag => ({ does: 'tag', tag })), isReady: true };
  if (!sought) return null;
  const note = `No tag called “${sought}” yet.`;
  return { heading: null, note, lines: [{ does: 'newTag', name: sought }], isReady: false };
}

function studentLines(sought: string, students: readonly Student[]): Suggested | null {
  const likely = studentsLike(sought, students).slice(0, MOST);
  if (!likely.length) return null;
  return { heading: null, note: null, lines: likely.map(student => ({ does: 'student', student })), isReady: true };
}

export function suggestedFor(
  token: Token,
  tags: readonly Tag[],
  starters: readonly Starter[],
  students: readonly Student[] = [],
): Suggested | null {
  if (token.sign === '@') return studentLines(token.sought, students);
  if (token.sign === '/') return starterLines(token.sought, starters);
  if (token.sign === '#') return tagLines(token.sought, tags);
  const types = typesLike(token.sought);
  if (!types.length) return null;
  return { heading: null, note: null, lines: types.map(type => ({ does: 'type', type })), isReady: true };
}
