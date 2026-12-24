// A student's typed writing, read as blocks of words: a link in it is never one to follow.
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { HandInId } from './ids.ts';
import './layer.ts';
import { WritingModel } from '../shared/writing-model.ts';
import { WritingWork } from '../shared/writing-work.ts';
import type { Cell } from './marks.ts';
import { handInsOf, hasWriting } from './studentWork.ts';

/** Words that look the same all through. */
export interface WritingRun {
  readonly text: string;
  /** How far into the writing's words it starts. */
  readonly start: number;
  readonly isBold: boolean;
  readonly isItalic: boolean;
  readonly isUnderlined: boolean;
  /** Superscript or subscript. */
  readonly raised: 'sup' | 'sub' | 'none';
  readonly highlight: 'y' | 'g' | 'b' | 'p' | 'none';
  /** It was a link. It is never one to follow. */
  readonly isLink: boolean;
}

export interface WritingLine {
  /** How far in it is, in a list: 0 for the outside. */
  readonly depth: number;
  readonly runs: readonly WritingRun[];
}

export interface WritingBlock {
  readonly kind: 'p' | 'h1' | 'h2' | 'ul' | 'ol' | 'table';
  /** One for a paragraph or a heading, and each item of a list. */
  readonly lines: readonly WritingLine[];
  /** A table's rows, each a list of cells. */
  readonly rows: readonly (readonly WritingLine[])[];
}

/** How far into the writing's plain text each thing is, counted as the server counts it: a character is one however it is
    kept, with one between two lines and between two cells (WritingModel.plainText). */
function blocksOf(blocks: unknown): readonly WritingBlock[] {
  let at = 0;
  const runOf = (value: unknown): WritingRun => {
    const run = fieldsOf(value);
    const [text, start] = [textOf(run['x']), at];
    at += WritingModel.cpLength(text);
    return {
      text,
      start,
      isBold: Boolean(run['b']),
      isItalic: Boolean(run['i']),
      isUnderlined: Boolean(run['u']),
      raised: run['sup'] ? 'sup' : run['sub'] ? 'sub' : 'none',
      highlight: oneOf(run['h'], ['y', 'g', 'b', 'p']) ?? 'none',
      isLink: Boolean(run['a']),
    };
  };
  const lineOf = (value: unknown): WritingLine => {
    const line = fieldsOf(value);
    const runs = listOf(line['c']).map(runOf);
    at += 1;
    return { depth: numberOf(line['lvl']) ?? 0, runs };
  };
  return listOf(blocks).map(value => {
    const block = fieldsOf(value);
    const kind = oneOf(block['t'], ['h1', 'h2', 'ul', 'ol', 'table']) ?? 'p';
    const isList = kind === 'ul' || kind === 'ol';
    return {
      kind,
      lines: kind === 'table' ? [] : (isList ? listOf(block['items']) : [block]).map(lineOf),
      rows: kind === 'table' ? listOf(block['rows']).map(row => listOf(row).map(lineOf)) : [],
    };
  });
}

/** A student's writing, whole. */
export interface OpenedWriting {
  readonly blocks: readonly WritingBlock[];
  /** Its words alone, which a comment's place is counted in. */
  readonly words: string;
}

export const writingFor = (cell: Cell, id: HandInId): Fields | null =>
  [...handInsOf(cell), ...handInsOf(cell, true)].find(one => one['id'] === id && hasWriting(one)) ?? null;

/** The one kind there is so far (shared/writing-model.ts). */
const isWriting = (body: unknown): body is Parameters<typeof WritingModel.isEmpty>[0] =>
  fieldsOf(body)['v'] === 1 && Array.isArray(fieldsOf(body)['blocks']);

/** A student's whole writing. Null when it can't be had, or when by the time it comes it is no longer this student's. */
export async function openWriting(cell: Cell, id: HandInId): Promise<OpenedWriting | null> {
  const one = writingFor(cell, id);
  const opened: unknown = one && (await WritingWork.load(cell.classId, one));
  const body = fieldsOf(opened)['body'];
  // The list says it has words: with none it hasn't come whole.
  if (!isWriting(body) || WritingModel.isEmpty(body) || !writingFor(cell, id)) return null;
  return { blocks: blocksOf(body.blocks), words: WritingModel.plainText(body) };
}
