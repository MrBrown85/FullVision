// The Comment Bank and My Bank's box, for the Mac (web/BankSheet.tsx, web/OwnBox.tsx).
import { readCourseName } from '../../../data-api/commentFacts.ts';
import type { CommentPlace } from '../../../data-api/commentSaved.ts';
import { dropOwn, keepOwn } from '../../../data-api/ownSentences.ts';
import type { BankAsk, BankSentenceShown, BankPart } from '../model/bank.ts';
import { foundElsewhere, PARTS, putFromBank, readBank, takeFromBank, whereItGoes } from '../model/bank.ts';
import { putSupport } from '../model/classLines.ts';
import {
  addToPart,
  allName,
  fitsName,
  nothingIn,
  nowhereIn,
  putTip,
  takeOutTip,
  usedInClass,
} from '../model/composed.ts';
import { readDesk } from '../model/desk.ts';
import { LABELS } from '../model/labels.ts';
import type { OwnDraft } from '../model/own.ts';
import { beginOnSheet, beginOwn, isBound, ownCases, ownParts, readOwn, whyRefused } from '../model/own.ts';
import type { PressSaid } from './said.ts';
import { said } from './said.ts';

interface BankPartNamed {
  readonly id: BankPart;
  readonly name: string;
  /** "Add to Strength" */
  readonly addName: string;
}

export const readBankParts = (): readonly BankPartNamed[] =>
  PARTS.map(({ id, name }) => ({ id, name, addName: addToPart(id) }));

interface FoundIn {
  readonly part: BankPart;
  readonly name: string;
  readonly count: number;
}

interface BankLineDrawn {
  readonly line: BankSentenceShown;
  readonly usedIn: string;
  readonly putTip: string;
}

interface BankCaseDrawn {
  readonly id: string;
  readonly name: string;
  readonly isOwn: boolean;
  readonly lines: readonly BankLineDrawn[];
}

interface BankDrawn {
  /** "Goes at the end of the comment.", '' for each's usual place. */
  readonly goes: string;
  readonly fits: string;
  readonly all: string;
  readonly cases: readonly BankCaseDrawn[];
  readonly takeOutTip: string;
  /** The case a new sentence starts under. */
  readonly firstCase: string;
  readonly nothing: string;
  readonly elsewhere: readonly FoundIn[];
  /** No part has a match. '' when one does. */
  readonly nowhere: string;
}

/** `gap`: -1 for each sentence's usual place. */
export function readBankSheet(place: CommentPlace, name: string, wanted: BankAsk, gap: number): BankDrawn | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const course = readCourseName(place.classId);
  const { cases, fit, all } = readBank(desk, wanted, course);
  const isSearch = wanted.search.trim() !== '';
  const elsewhere = !cases.length && isSearch ? foundElsewhere(desk, wanted) : [];
  return {
    goes: gap < 0 ? '' : whereItGoes(desk.rows, gap),
    fits: fitsName(name, fit),
    all: allName(all),
    cases: cases.map(({ id, name: called, isOwn, lines }) => ({
      id,
      name: called,
      isOwn,
      lines: lines.map(line => ({ line, usedIn: usedInClass(line.uses), putTip: putTip(name, line.fits) })),
    })),
    takeOutTip: takeOutTip(name),
    firstCase: cases[0]?.id ?? '',
    nothing: cases.length ? '' : nothingIn(wanted, name, course),
    elsewhere,
    nowhere: !cases.length && isSearch && !elsewhere.length ? nowhereIn(wanted.search) : '',
  };
}

/** `step`: the Required part the sentence is wanted for, '' for none. */
export function bankPut(
  place: CommentPlace,
  part: BankPart,
  line: BankSentenceShown,
  gap: number,
  step: string,
): PressSaid | null {
  const desk = readDesk(place);
  if (!desk) return null;
  if (part !== 'support') return said({ added: putFromBank(desk, line, gap < 0 ? null : gap, step) });
  putSupport(desk, line.id, line.text);
  return null;
}

export function bankTakenOut(place: CommentPlace, part: BankPart, line: BankSentenceShown): PressSaid | null {
  const desk = readDesk(place);
  return desk && said(takeFromBank(desk, line, part));
}

export function ownDropped(id: string): PressSaid | null {
  const dropped = dropOwn(id);
  return dropped && said({ words: LABELS.deletedOwn, undo: dropped.undo, end: dropped.end });
}

// A sentence for My Bank.

interface CaseNamed {
  readonly id: string;
  readonly name: string;
}

interface OwnShown {
  readonly savedAs: string;
  readonly offered: string;
  /** Why it can't be kept, or what to look at. */
  readonly advice: readonly string[];
  readonly canKeep: boolean;
  /** It has a case of its own, so nothing is asked of where it belongs. */
  readonly isBound: boolean;
  readonly refused: string;
  readonly cases: readonly CaseNamed[];
}

export const readOwnParts = (): readonly CaseNamed[] => ownParts().map(({ id, name }) => ({ id, name }));

/** One of the comment's, by its place. */
export function ownBegun(place: CommentPlace, at: number): OwnDraft | null {
  const desk = readDesk(place);
  return desk && beginOwn(desk, at);
}
/** A new one, on the Comment Bank's sheet. */
export function ownBegunOnSheet(place: CommentPlace, part: BankPart, firstCase: string): OwnDraft | null {
  const desk = readDesk(place);
  return desk && beginOnSheet(desk, part, firstCase);
}

export function readOwnDraft(place: CommentPlace, draft: OwnDraft): OwnShown | null {
  const desk = readDesk(place);
  if (!desk) return null;
  const own = readOwn(desk, draft);
  const isOwnCase = isBound(desk, draft);
  return {
    savedAs: own.template ? own.savedAs : '',
    offered: own.template ? own.offered : '',
    advice: own.refused ? [own.refused] : own.advice,
    canKeep: own.template !== null && !own.refused,
    isBound: isOwnCase,
    refused: draft.refused ? whyRefused(draft.refused) : '',
    cases: isOwnCase ? [] : ownCases(desk, draft.part, draft.at === null).map(({ id, name }) => ({ id, name })),
  };
}

/** The sentence's id in the bank, '' when it can't be kept. */
export function ownKept(place: CommentPlace, draft: OwnDraft): string {
  const desk = readDesk(place);
  const own = desk && readOwn(desk, draft);
  return own?.template && !own.refused ? keepOwn(own.template) : '';
}
