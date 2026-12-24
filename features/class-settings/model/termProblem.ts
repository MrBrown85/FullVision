// What is wrong with the terms as typed, marked in the row it belongs to.
import type { TermDates } from '../../../data-api/termDates.ts';
import { LABELS } from './labels.ts';

export type TermField = 'name' | 'starts' | 'ends';
export interface TermProblem {
  /** The row it is in. */
  readonly at: number;
  readonly field: TermField;
  readonly says: string;
}

const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric' });

export const isDay = (text: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(text);

/** "Jan 27". '' for none. */
export function dayShown(text: string): string {
  const at = Date.parse(`${text}T12:00:00Z`);
  return Number.isNaN(at) ? text : day.format(at);
}

/** "Sep 8 – Nov 20" */
export const daysShown = ({ starts, ends }: TermDates): string => `${dayShown(starts)} – ${dayShown(ends)}`;

function wrongWith(term: TermDates, at: number): TermProblem | null {
  const typed = term.name.trim();
  const name = typed || `Term ${at + 1}`;
  if (!typed) return { at, field: 'name', says: LABELS.termNeedsName };
  if (!isDay(term.starts)) return { at, field: 'starts', says: `${name} needs a start date.` };
  if (!isDay(term.ends)) return { at, field: 'ends', says: `${name} needs an end date.` };
  return term.starts > term.ends ? { at, field: 'ends', says: `${name} ends before it starts.` } : null;
}

/** The first problem there is. An overlap marks the end of the earlier term. A gap is none. */
export function termProblem(terms: readonly TermDates[]): TermProblem | null {
  for (const [at, term] of terms.entries()) {
    const problem = wrongWith(term, at);
    if (problem) return problem;
  }
  const inOrder = terms.map((term, at) => ({ term, at }));
  inOrder.sort((one, other) =>
    one.term.starts < other.term.starts ? -1 : Number(one.term.starts > other.term.starts),
  );
  for (const [i, { term, at }] of inOrder.entries()) {
    const next = inOrder[i + 1]?.term;
    if (!next || next.starts > term.ends) continue;
    const [name, nextName] = [term.name.trim(), next.name.trim()];
    const says = `${name} and ${nextName} overlap: ${nextName} starts ${dayShown(next.starts)}.`;
    return { at, field: 'ends', says };
  }
  return null;
}
