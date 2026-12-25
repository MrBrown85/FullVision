// The Comment Bank: every sentence of a part, under the case each is for, as it would read for this student. One that
// doesn't fit can still be used: it goes in as written, as the teacher's own.
import type { BankSentence, Context } from '../../../data-api/commentEngine.ts';
import { commentBank, engine, slotOf } from '../../../data-api/commentEngine.ts';
import type { Told } from './act.ts';
import { removeSentence } from './act.ts';
import type { ClassLineKind } from './classLines.ts';
import { lineOfClass, LINE_STEPS, putClosing, supportMenu } from './classLines.ts';
import type { Desk } from './desk.ts';
import { commit, usesOf } from './desk.ts';
import type { BoxKey } from './parts.ts';
import { insertAt } from './parts.ts';
import type { Row } from './rows.ts';
import { bankRow, sentenceNamed, sentencesFor, stepAt, typedRow } from './rows.ts';

export const PARTS = [
  { id: 'grade', name: 'Grade', steps: ['grade'] },
  { id: 'bestPiece', name: 'Best Piece', steps: ['example'] },
  { id: 'strengths', name: 'Strength', steps: ['opening', 'overall', 'growth'] },
  {
    id: 'habits',
    name: 'Work Habits',
    steps: ['habits', 'habitsMore', 'habitsBuild', 'attendance', 'strongHabits'],
  },
  { id: 'notHandedIn', name: 'Missing Work', steps: ['notHandedIn', 'lateWork'] },
  { id: 'nextStep', name: 'Next Step', steps: ['nextStep', 'goWords', 'home'] },
  { id: 'support', name: 'Support', steps: ['support'] },
  { id: 'closing', name: 'Closing', steps: ['closer'] },
] as const;
export type BankPart =
  'grade' | 'bestPiece' | 'strengths' | 'habits' | 'notHandedIn' | 'nextStep' | 'support' | 'closing';

const OPENED_BY: Readonly<Partial<Record<BoxKey, BankPart>>> = {
  grade: 'grade',
  best: 'bestPiece',
  strength: 'strengths',
  habits: 'habits',
  attendance: 'habits',
  missing: 'notHandedIn',
  next: 'nextStep',
  class: 'support',
};
export const partOfBox = (box: BoxKey): BankPart | null => OPENED_BY[box] ?? null;
export const partOfStep = (step: string | null): BankPart | null =>
  PARTS.find(({ steps }) => steps.some(each => each === step))?.id ?? null;
export const partName = (part: BankPart): string => PARTS.find(({ id }) => id === part)?.name ?? '';

export interface BankSentenceShown {
  readonly id: string;
  /** The case it stands under. */
  readonly caseId: string;
  readonly text: string;
  readonly fits: boolean;
  /** How many classmates have it. */
  readonly uses: number;
  readonly isYours: boolean;
  /** For any student, in no case. */
  readonly isForAny: boolean;
  readonly isIn: boolean;
}

export interface BankCase {
  readonly id: string;
  readonly name: string;
  /** One of the student's own, so it starts open. */
  readonly isOwn: boolean;
  readonly lines: readonly BankSentenceShown[];
}

export interface BankView {
  readonly cases: readonly BankCase[];
  readonly fit: number;
  readonly all: number;
}

export interface BankAsk {
  readonly part: BankPart;
  readonly isAll: boolean;
  readonly search: string;
}

const PRONOUN = /^(He|he|him|His|his|himself|name)$/;

/** The sentence for this student, with "…" for a fact they don't have. `words`: another case's, in place of theirs. */
function preview(sentence: BankSentence, context: Context, words: Readonly<Record<string, string>> | null): string {
  const isFirst = commentBank().stepOf(sentence) === 'grade';
  if (!words && commentBank().fits(sentence, context)) return engine().fillSentence(sentence, context, isFirst);
  const filled: Context = Object.assign({}, context, words);
  const text = sentence.text.replace(/\{(\w+)\}/g, (slot, name: string) =>
    PRONOUN.test(name) || slotOf(filled, name) ? slot : '…',
  );
  return engine().fillSentence({ ...sentence, text }, filled, isFirst);
}

const CLOSING_ID = 'class:closer';

/** The class's own lines: they have no cases, and every one fits. */
function classCases(desk: Desk, { part, search }: BankAsk, course: string): BankView {
  const isLine = (kind: ClassLineKind, text: string) =>
    desk.rows.some(row => row.step === LINE_STEPS[kind] && row.text === text);
  const plain = { caseId: 'class', fits: true, uses: 0, isYours: false, isForAny: false };
  const closing = lineOfClass(desk, 'closing');
  const lines: BankSentenceShown[] =
    part === 'support'
      ? supportMenu(desk)
          .choices.filter(({ isOn }) => isOn)
          .map(({ id, text }) => ({ ...plain, id, text, isIn: isLine('support', text) }))
      : closing
        ? [{ ...plain, id: CLOSING_ID, text: closing, isIn: isLine('closing', closing) }]
        : [];
  const found = lines.filter(({ text }) => text.toLowerCase().includes(search.trim().toLowerCase()));
  const cases = found.length ? [{ id: 'class', name: course, isOwn: true, lines: found }] : [];
  return { cases, fit: lines.length, all: lines.length };
}

interface Case {
  readonly id: string;
  readonly name: string;
}

/** The cases of a part, the student's own first. A course's own skills come before the bank's. */
function casesIn(part: BankPart, context: Context, sentences: readonly BankSentence[]) {
  const skills = new Map(
    sentences.flatMap(({ setCase, setComp }) => (setCase ? [[setCase, setComp ?? ''] as const] : [])),
  );
  const all: Case[] = [
    ...[...skills].map(([id, name]) => ({ id, name })),
    ...engine()
      .casesOf(part)
      .map(({ id, label }) => ({ id, name: label })),
  ];
  const own = [...skills.keys(), ...engine().ownCases(part, context)];
  const mine = own.flatMap(id => all.find(each => each.id === id) ?? []);
  return { own: new Set(own), all: [...new Set([...mine, ...all])] };
}

export function readBank(desk: Desk, ask: BankAsk, course: string): BankView {
  const { part, isAll, search } = ask;
  if (part === 'support' || part === 'closing') return classCases(desk, ask, course);
  const { context, rows } = desk;
  const inPart = sentencesFor(context).filter(each => partOfStep(commentBank().stepOf(each)) === part);
  const { own, all } = casesIn(part, context, inPart);
  const uses = usesOf(desk);
  const isIn = new Set(rows.flatMap(({ id, from }) => [id, from]));
  const wanted = search.trim().toLowerCase();
  const lines = inPart.flatMap((sentence): readonly BankSentenceShown[] => {
    const isFit = commentBank().fits(sentence, context);
    const at = engine()
      .casesOfSentence(part, sentence)
      .map(id => (all.some(each => each.id === id) ? id : 'other'));
    return at.flatMap(caseId => {
      // Under a case that isn't the student's it reads for that case, and doesn't fit.
      const isElsewhere = at.length > 1 && !own.has(caseId);
      const fits = isFit && !isElsewhere;
      if (!isAll && !fits) return [];
      const text = preview(sentence, context, isElsewhere ? engine().caseWords(part, caseId, sentence) : null);
      if (!text.toLowerCase().includes(wanted)) return [];
      const { id, mine = false, general = false } = sentence;
      return {
        id,
        caseId,
        text,
        fits,
        uses: uses[id] ?? 0,
        isYours: mine,
        isForAny: general,
        isIn: isIn.has(id) && !isElsewhere,
      };
    });
  });
  return {
    cases: filed(lines, all, own, part === 'habits' && !wanted ? isAll : null),
    fit: inPart.filter(each => commentBank().fits(each, context)).length,
    all: inPart.length,
  };
}

/** The lines under their cases, the least used first. One that reads the same under two is listed once. `emptyHabits`:
    a habit at a rating stays with nothing in it: every one, or only the student's own. Null for none. */
function filed(
  lines: readonly BankSentenceShown[],
  cases: readonly Case[],
  own: ReadonlySet<string>,
  emptyHabits: boolean | null,
): readonly BankCase[] {
  const seen = new Set<string>();
  const sorted = [...lines].sort((a, b) => a.uses - b.uses);
  return cases.flatMap(({ id, name }): readonly BankCase[] => {
    const isOwn = own.has(id);
    const mine = sorted.filter(({ caseId, text }) => {
      if (caseId !== id || seen.has(text)) return false;
      seen.add(text);
      return true;
    });
    const stays = emptyHabits !== null && id.startsWith('cell:') && (emptyHabits || isOwn);
    return mine.length || stays ? [{ id, name, isOwn, lines: mine }] : [];
  });
}

/** Where else a search with no match here finds one, with how many. Every sentence of this part comes first. */
export function foundElsewhere(desk: Desk, { part, isAll, search }: BankAsk) {
  const countIn = (id: BankPart) =>
    readBank(desk, { part: id, isAll: true, search }, '').cases.reduce((sum, { lines }) => sum + lines.length, 0);
  const others = PARTS.filter(({ id }) => id !== 'support' && id !== 'closing' && id !== part);
  const here = isAll ? [] : [{ part, name: `Every ${partName(part)} Sentence`, count: countIn(part) }];
  return [...here, ...others.map(({ id, name }) => ({ part: id, name, count: countIn(id) }))].filter(
    ({ count }) => count > 0,
  );
}

/** How many of a part's sentences fit the student. */
export const countFitting = ({ context }: Desk, part: BankPart): number =>
  engine()
    .bankSentences()
    .filter(each => partOfStep(commentBank().stepOf(each)) === part && commentBank().fits(each, context)).length;

/** Where a sentence of this step goes when no place was chosen. */
const usualPlace = (rows: readonly Row[], step: string): number =>
  rows.map(row => row.step !== null && stepAt(row.step) <= stepAt(step)).lastIndexOf(true) + 1;

/** Adds the sentence, and takes no other's place. `gap`: how many sentences come before it, null for its usual place.
    `asked`: the Required part the bank was opened for, which the first one put in fills. */
export function putFromBank(desk: Desk, line: BankSentenceShown, gap: number | null, asked = ''): string {
  const { rows, context } = desk;
  const { id, text, fits } = line;
  if (id === CLOSING_ID) return putClosing(desk, text, gap);
  const sentence = sentenceNamed(id, context);
  const own = sentence && commentBank().stepOf(sentence);
  if (!sentence || !own) return '';
  const part = asked && !rows.some(row => row.step === asked) ? asked : null;
  const step = part ?? own;
  const row = fits ? { ...bankRow(sentence, context, step), isPicked: true } : typedRow(text, { from: id, step: part });
  commit(desk, insertAt(rows, gap ?? usualPlace(rows, step), row), { isOrdered: true });
  return row.id;
}

/** Takes a sentence out from its line in the bank. */
export function takeFromBank(desk: Desk, line: BankSentenceShown, part: BankPart): Told | null {
  const isOne = (row: Row) =>
    line.caseId === 'class'
      ? partOfStep(row.step) === part && row.text === line.text
      : row.id === line.id || row.from === line.id;
  const at = desk.rows.findIndex(isOne);
  return at < 0 ? null : removeSentence(desk, at);
}

/** The gap a place in the comment's words falls at: before the sentence it starts, else after the one it is in. */
export function gapAt(rows: readonly Row[], caret: number): number {
  let from = 0;
  for (const [i, { text }] of rows.entries()) {
    if (caret <= from) return i;
    from += text.length + 1;
    if (caret < from) return i + 1;
  }
  return rows.length;
}

/** "Goes after “Noor has a B in Social…”." */
export function whereItGoes(rows: readonly Row[], gap: number): string {
  if (gap <= 0) return 'Goes at the start of the comment.';
  if (gap >= rows.length) return 'Goes at the end of the comment.';
  const words = (rows[gap - 1]?.text ?? '').split(/\s+/);
  return `Goes after “${words.slice(0, 6).join(' ')}${words.length > 6 ? '…' : ''}”.`;
}

/** The part the bank opens on: the box or sentence the teacher is in, else Grade. */
export function partNear(rows: readonly Row[], gap: number, box: BoxKey | null): BankPart {
  const near = rows[gap - 1] ?? rows[gap];
  return (box && partOfBox(box)) || partOfStep(near?.step ?? null) || 'grade';
}
