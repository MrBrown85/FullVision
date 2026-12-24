// One sentence of the comment as its box shows it: whose it is, what may be done to it, and where it may move.
import { commentBank } from '../../../data-api/commentEngine.ts';
import { isOwnKept } from '../../../data-api/ownSentences.ts';
import { requiredRows } from './basis.ts';
import type { Change } from './checks.ts';
import { readChecked } from './checks.ts';
import type { ClassLineKind } from './classLines.ts';
import { LINE_STEPS } from './classLines.ts';
import type { Desk } from './desk.ts';
import { lastSentences, usesOf } from './desk.ts';
import type { BoxKey } from './parts.ts';
import { boxOf } from './parts.ts';
import type { Row } from './rows.ts';
import { isTyped } from './rows.ts';
import { isPronounNoted } from './who.ts';

export interface Line {
  /** Its place in the comment. */
  readonly at: number;
  /** The same while the sentence is, wherever it moves. */
  readonly key: string;
  readonly text: string;
  readonly box: BoxKey;
  /** The teacher wrote it, or changed it. */
  readonly isYours: boolean;
  readonly isInMyBank: boolean;
  readonly isEarlier: boolean;
  /** The student's last approved report has it too. */
  readonly isInLastReport: boolean;
  /** Changed for the class, and not here. */
  readonly classLine: 'support' | 'closing' | 'late' | null;
  readonly hasOtherWays: boolean;
  /** What is true now, in a comment not yet approved. */
  readonly change: Change | null;
  readonly hasOldPronouns: boolean;
  /** The sentences it may pass, by their place: to go in front of `up`, or after `down`. */
  readonly up: number | null;
  readonly down: number | null;
}

/** What all the boxes are made from, worked out once. */
export interface Sheet {
  readonly desk: Desk;
  readonly lines: readonly Line[];
  /** Shown as a part the comment must have, not in a list. */
  readonly required: ReadonlySet<number>;
  readonly uses: Readonly<Record<string, number>>;
}

const CLASS_LINES: readonly ClassLineKind[] = ['support', 'closing', 'late'];

function classLineOf(row: Row): Line['classLine'] {
  const kind = CLASS_LINES.find(each => row.isClassLine && LINE_STEPS[each] === row.step);
  return kind === 'language' ? null : (kind ?? null);
}

/** A key for each row: two that are the same sentence are told apart by which comes first. */
function keysOf(rows: readonly Row[]): readonly string[] {
  const seen = new Map<string, number>();
  return rows.map(({ id }) => {
    const count = seen.get(id) ?? 0;
    seen.set(id, count + 1);
    return `${id}#${count}`;
  });
}

function lineOf(
  desk: Desk,
  row: Row,
  at: number,
  key: string,
  last: readonly string[],
  changes: readonly Change[],
): Line {
  const { place, context, facts, saved } = desk;
  const isOwnBank = row.id.startsWith('mine:');
  const isYours = !row.isEarlier && !row.isClassLine && !row.words && (isOwnBank || row.isEdited || isTyped(row));
  const step = commentBank().DRAFT_STEPS.find(each => each.key === row.step);
  return {
    at,
    key,
    text: row.text,
    box: boxOf(row),
    isYours,
    isInMyBank: isYours && ((isOwnBank && !row.isEdited) || isOwnKept(row.text, { place, context, facts })),
    isEarlier: row.isEarlier,
    isInLastReport: !row.isClassLine && last.includes(row.id),
    classLine: classLineOf(row),
    hasOtherWays: !row.isEarlier && (row.words !== '' || (row.sentence !== null && step !== undefined && !step.line)),
    change: changes.find(({ before }) => before === row.text) ?? null,
    hasOldPronouns: isPronounNoted(row, facts, saved.record),
    up: null,
    down: null,
  };
}

export function sheetOf(desk: Desk): Sheet {
  const last = lastSentences(desk.place);
  const changes = desk.isApproved ? [] : readChecked(desk.place).changes;
  const keys = keysOf(desk.rows);
  return {
    desk,
    lines: desk.rows.map((row, at) => lineOf(desk, row, at, keys[at] ?? '', last, changes)),
    required: new Set(requiredRows(desk)),
    uses: usesOf(desk),
  };
}

/** The lines of one list, each able to pass the next. */
export const inList = (lines: readonly Line[]): readonly Line[] =>
  lines.map((line, i) => ({ ...line, up: lines[i - 1]?.at ?? null, down: lines[i + 1]?.at ?? null }));

/** Lists that move past each other whole: a line alone in its own passes all of the next one's. */
export function inGroups(groups: readonly (readonly Line[])[]): readonly (readonly Line[])[] {
  const held = groups.filter(({ length }) => length > 0);
  return groups.map(lines => {
    const [only, second] = lines;
    if (!only || second) return inList(lines);
    const at = held.indexOf(lines);
    return [{ ...only, up: held[at - 1]?.[0]?.at ?? null, down: held[at + 1]?.at(-1)?.at ?? null }];
  });
}

/** Where the text ends in the words, read from this place on with spaces left aside. -1 where it isn't what comes next. */
function endOf(text: string, words: string, from: number): number {
  let at = from;
  for (const letter of text.replace(/\s+/g, '')) {
    while (/\s/.test(words.charAt(at))) at += 1;
    if (!words.startsWith(letter, at)) return -1;
    at += letter.length;
  }
  return at;
}

/** What stands before each sentence in the comment: a space, or the break between two paragraphs. A sentence is matched
    without its spaces, as the teacher may have typed two, and none of the comment's words is ever in the answer. */
export function gapsIn(words: string, lines: readonly Pick<Line, 'text'>[]): readonly string[] {
  let from = 0;
  return lines.map(({ text }, i) => {
    const end = endOf(text, words, from);
    const [space = ''] = /^\s*/.exec(words.slice(from)) ?? [];
    if (end >= 0) from = end;
    if (!i) return '';
    return end >= 0 && space.includes('\n') ? space : ' ';
  });
}
