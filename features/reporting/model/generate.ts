// Generate: today's comment engine writes the comment, and what the teacher put in stays. Nothing here chooses a word.
import type { Draft, Facts, Spoken } from '../../../data-api/commentEngine.ts';
import { commentBank } from '../../../data-api/commentEngine.ts';
import { asOfReport } from '../../../data-api/commentFacts.ts';
import { isBestSaid } from './bestSaid.ts';
import type { Desk } from './desk.ts';
import { classmatesOf, lastSentences, usesOf } from './desk.ts';
import { keepingChoice, mayRedraw } from './habits.ts';
import { insertAt, isBestPiece, placeFor } from './parts.ts';
import type { Row } from './rows.ts';
import { bankRow, classRow, earlierRow, isTheirs, isTyped, sentenceNamed } from './rows.ts';
import { sentenceFor } from './say.ts';

/** Nothing marked, so nothing true to draft from. An IE comment is about just that, while it has a problem to name: with
    nothing marked in the class and nothing missing, all it could say is "let's talk about this plan", of no plan. */
export const hasNoMarks = (facts: Facts): boolean =>
  !(facts.grade.marked.mine > 0) && (facts.grade.basis !== 'ie' || commentBank().ieProblemOf(facts) === '');

const ASKS_TO_MEET =
  /\b(contact me|call me|e-?mail me|reach (out to )?me|get in touch|(like|want|hope) to meet|meet with (me|you)|set up a (meeting|time)|book a (meeting|time)|a (short )?meeting)\b/i;

/** A sentence of the teacher's own that asks the family to meet, which is then an IE comment's Meeting part. */
export function meetingRow(rows: readonly Row[], path: string | null): Row | null {
  if (path !== 'ie' || rows.some(({ step }) => step === 'ieMeeting')) return null;
  return rows.find(row => isTyped(row) && ASKS_TO_MEET.test(row.text)) ?? null;
}

/** A quoted answer and "close to a B" stand beside the part they are in, and don't fill it. */
const isBeside = (row: Row): boolean => row.words !== '' || row.id.startsWith('close:');

/** The teacher's sentences by the part each fills, as the engine takes them: under its own name one of the bank's counts
    as having said its facts. */
function keptParts({ rows, path }: Desk): Record<string, string> {
  const filled = new Map<string, readonly [string, string]>();
  for (const row of rows) {
    if (!row.step || !isTheirs(row) || isBeside(row) || filled.has(row.step)) continue;
    const isAsBank = row.sentence && !row.isEdited && commentBank().stepOf(row.sentence) === row.step;
    filled.set(row.step, [isAsBank ? row.id : row.step, row.text]);
  }
  const meeting = meetingRow(rows, path);
  if (meeting) filled.set('ieMeeting', ['ieMeeting', meeting.text]);
  return Object.fromEntries(filled.values());
}

function rowOf(spoken: Spoken, rests: Row['rests'], old: readonly Row[], desk: Desk): Row {
  const { id, step = null, text } = spoken;
  const own = spoken.kept ? old.find(row => row.text === text) : undefined;
  if (own) return own;
  if (spoken.classLine) return { ...classRow(step ?? '', text), spoken, rests };
  const sentence = sentenceNamed(id, desk.context);
  if (!sentence) return earlierRow(text);
  return { ...bankRow(sentence, desk.context, step ?? ''), text, drafted: text, spoken, rests };
}

/** What the engine wrote, with each of the teacher's sentences it was given as it was. */
const rowsOf = ({ sentences, provenance }: Draft, desk: Desk): readonly Row[] =>
  sentences.map((spoken, i) => rowOf(spoken, provenance[i] ?? null, desk.rows, desk));

/** The teacher's sentences the engine has no part for, back where they were: after the one they followed, else before
    the one that followed them. */
export function keepingTheirs(old: readonly Row[], fresh: readonly Row[]): readonly Row[] {
  let rows = fresh;
  const placeOf = (row: Row | undefined): number => {
    if (!row) return -1;
    const same = rows.findIndex(({ text }) => text === row.text);
    return same >= 0 || !row.step ? same : rows.map(({ step }) => step).lastIndexOf(row.step);
  };
  old.forEach((row, i) => {
    if (!isTheirs(row) || rows.some(({ text }) => text === row.text)) return;
    const before = placeOf(old[i - 1]);
    const after = old
      .slice(i + 1)
      .map(placeOf)
      .find(at => at >= 0);
    // The grade leads, unless the teacher moved it.
    const start = rows[0]?.step === 'grade' ? 1 : 0;
    const at = before >= 0 ? before + 1 : (after ?? Math.max(start, Math.min(i, rows.length)));
    rows = insertAt(rows, at, row);
  });
  return rows;
}

const presses = new Map<string, number>();

/** The comment written again, null when nothing can be. Each press writes another version. */
export function generated(desk: Desk): { readonly rows: readonly Row[]; readonly seed: number } | null {
  const { place, context, rows, words, isOrdered } = desk;
  const key = `${place.studentId}|term-${place.report}`;
  const press = (presses.get(key) ?? 0) + 1;
  presses.set(key, press);
  return drafted(desk, {
    seed: commentBank().seedFor(key) + press,
    previous: words,
    kept: keptParts(desk),
    ...(isOrdered && { order: rows.flatMap(({ step }) => step ?? []) }),
    context,
  });
}

function drafted(desk: Desk, asks: CbOpts & { readonly context: Desk['context'] }) {
  const { place, rows } = desk;
  const { context, ...options } = asks;
  const draft = asOfReport(place.classId, place.report, () =>
    commentBank().draft(context, {
      ...options,
      comments: classmatesOf(place).map(({ sid, text }) => ({ sid, text })),
      exclude: [...lastSentences(place)],
    }),
  );
  if (!draft.text) return null;
  const uses = usesOf(desk);
  const isSaid = isBestSaid(desk);
  const written = rowsOf(draft, desk).filter(row => !isSaid || isTheirs(row) || !isBestPiece(row));
  const fresh = { ...desk, rows: keepingTheirs(rows, written) };
  const chosen = { ...fresh, rows: keepingChoice(fresh, uses) };
  return { rows: isSaid ? chosen.rows : withNamedPiece(chosen, uses), seed: draft.seed ?? asks.seed ?? 1 };
}

/** The piece the teacher named stays named, though the engine takes only a top mark. */
function withNamedPiece(desk: Desk, uses: Readonly<Record<string, number>>): readonly Row[] {
  const { saved, facts, path, rows } = desk;
  const isThere = facts.work.some(({ id }) => id === saved.piece);
  if (!saved.piece || !isThere || path || rows.some(isBestPiece)) return rows;
  const named = sentenceFor(desk, { box: 'best', fact: `work:${saved.piece}` }, uses);
  return named ? insertAt(rows, placeFor(rows, 'best'), named) : rows;
}

/** The draft again with the same choices, so only what changed in the class's lines or the facts differs. */
export function draftedAgain(desk: Desk): readonly Row[] | null {
  const { rows, seed, context, isOrdered } = desk;
  if (seed === null) return null;
  const order = isOrdered ? { order: rows.flatMap(({ step }) => step ?? []) } : {};
  return drafted(desk, { seed, kept: keptParts(desk), ...order, context })?.rows ?? null;
}

/** The comment with only these steps' sentences written again, after a rating or a total changed. Null when they may not
    be. */
export function redrawn(desk: Desk, steps: Readonly<Record<string, boolean>>): readonly Row[] | null {
  const { place, context, rows, seed, words } = desk;
  if (!mayRedraw(desk, steps) || seed === null) return null;
  const sentences = rows.map((row): Spoken => {
    const { id, step, text, spoken } = row;
    return { ...(spoken ?? { id }), id, step, text };
  });
  const none = { part: null, claims: [], factKeys: [], values: {} };
  const provenance = rows.map(row => row.rests ?? { ...none, sentenceId: row.id, kept: true });
  const draft = asOfReport(place.classId, place.report, () =>
    commentBank().redrawHabits(
      context,
      { text: words, sentences, provenance, seed },
      {
        comments: classmatesOf(place).map(({ sid, text }) => ({ sid, text })),
        exclude: [...lastSentences(place)],
        steps: { ...steps },
      },
    ),
  );
  if (!draft) return null;
  return draft.sentences.flatMap((spoken, i) => {
    const same = rows.find(row => row.text === spoken.text && row.step === (spoken.step ?? null));
    return same ?? rowOf(spoken, draft.provenance[i] ?? null, rows, desk);
  });
}

/** One part's sentence as Generate would write it now, without writing it. */
export function previewOf(desk: Desk): Readonly<Record<string, string>> {
  const { place, context } = desk;
  const key = `${place.studentId}|term-${place.report}`;
  const draft = asOfReport(place.classId, place.report, () =>
    commentBank().draft(context, {
      seed: commentBank().seedFor(key) + (presses.get(key) ?? 0) + 1,
      comments: classmatesOf(place).map(({ sid, text }) => ({ sid, text })),
      exclude: [...lastSentences(place)],
      quiet: true,
    }),
  );
  const first: Record<string, string> = {};
  for (const { step, text } of draft.sentences) if (step) first[step] ??= text;
  return first;
}
