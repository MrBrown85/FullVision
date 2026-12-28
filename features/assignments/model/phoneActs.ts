// What a press or a box left does on the iPhone's grader card. The rules and the saves are the open card's (act.ts), with
// the change each made, which Shake to Undo and the line over the bar take back (`undoChange`).
import { readBlocks } from '../../../data-api/blocks.ts';
import { keepClassChoice } from '../../../data-api/dashboardChoices.ts';
import { readPoints } from '../../../data-api/grading.ts';
import type { ChangeId, RowId } from '../../../data-api/ids.ts';
import type { RowComment } from '../../../data-api/marking.ts';
import type { Cell, Status } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { readReturnState, returnGrade, takeBackSoon, TO_UNDO } from '../../../data-api/returns.ts';
import { RETURN_WAITS } from '../../../data-api/returnSoon.ts';
import { lastChange } from '../../../data-api/undo.ts';
import {
  competencyPicked,
  competencySigned,
  levelPicked,
  markPicked,
  rowCommentLeft,
  scoreLeft,
  signPicked,
  statusPicked,
} from './act.ts';
import { LABELS } from './labels.ts';
import { lastWritten } from './phoneRows.ts';
import { blockReturned } from './returning.ts';
import type { Told } from './told.ts';

interface PhoneSaved {
  /** What was done, or why nothing was saved. '' for nothing to say. */
  readonly words: string;
  /** What Undo takes back. Null when nothing changed. */
  readonly change: ChangeId | null;
  /** How long `words` stay, in milliseconds. */
  readonly lasts: number;
}

const LASTS = 6000;

/** A refusal is said, and a level taken off is seen on its button. */
function saved({ classId }: Cell, act: () => Told | null): PhoneSaved {
  const before = lastChange(classId);
  const told = act();
  const after = lastChange(classId);
  return { words: told && !told.change ? told.words : '', change: after === before ? null : after, lasts: LASTS };
}

export const phoneLevelPicked = (cell: Cell, rowId: RowId, key: number, byCompetency: boolean): PhoneSaved =>
  saved(cell, () => (byCompetency ? competencyPicked(cell, rowId, key) : levelPicked(cell, rowId, key)));

export const phoneSignPicked = (cell: Cell, rowId: RowId, sign: -1 | 1, byCompetency: boolean): PhoneSaved =>
  saved(cell, () => (byCompetency ? competencySigned(cell, rowId, sign) : signPicked(cell, rowId, sign)));

export const phoneMarkPicked = (cell: Cell, isComplete: boolean): PhoneSaved =>
  saved(cell, () => markPicked(cell, isComplete));

/** `called` is who a refusal names. */
export const phoneScoreLeft = (cell: Cell, text: string, called: string): PhoneSaved =>
  saved(cell, () => scoreLeft(cell, text, called));

/** − and +. One that would leave what a score can be does nothing. */
export function phoneScoreStepped(cell: Cell, by: -1 | 1): PhoneSaved {
  const next = String(Math.max(0, (readMark(cell).points ?? 0) + by));
  return saved(cell, () => (readPoints(cell, next, '').problem ? null : scoreLeft(cell, next, '')));
}

const NAMES = { missing: LABELS.missing, excused: LABELS.excused, late: 'Late' } as const;

export function phoneStatusPicked(cell: Cell, status: Status): PhoneSaved {
  const was = readMark(cell).status;
  const done = saved(cell, () => statusPicked(cell, status));
  if (!done.change) return done;
  return { ...done, words: was === status ? `Took off ${NAMES[status]}` : `Marked ${NAMES[status]}` };
}

const MOST_KEPT = 40;

/** A comment on a criterion is kept on this phone, to offer on the next student's. */
export function phoneRowCommentLeft(cell: Cell, rowId: RowId, which: RowComment, text: string): PhoneSaved {
  const done = saved(cell, () => rowCommentLeft(cell, rowId, which, text));
  const words = text.trim();
  if (done.change && words && which === 'comment') {
    const others = lastWritten(cell.classId).filter(([id]) => id !== rowId);
    const lines = [[rowId, words] as const, ...others].slice(0, MOST_KEPT);
    keepClassChoice(
      'last-comments',
      cell.classId,
      lines.map(([id, kept]) => `${id} ${encodeURIComponent(kept)}`).join('\n'),
    );
  }
  return done;
}

interface PhoneReturnAsk {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

interface PhoneReturned {
  /** Asked before anything is returned. */
  readonly question: PhoneReturnAsk | null;
  readonly said: PhoneSaved | null;
}

/** The card's Return, which can be undone until it goes. A quiz with an answer still to assess asks first, and then goes at
 * once, as do marks made on work already returned. */
export function phoneReturned(cell: Cell, called: string, isSure: boolean): PhoneReturned {
  const { classId, assessmentId, studentId } = cell;
  const block = readBlocks(classId, assessmentId).find(each => each.studentId === studentId);
  const state = readReturnState(classId, studentId, assessmentId);
  if (!block || !state) return { question: null, said: null };
  if (state.isUnassessed && !isSure)
    return {
      question: {
        title: 'Return This Grade Now?',
        message: `${called} has an answer still to assess.`,
        yes: 'Return',
      },
      said: null,
    };
  const told = state.isUnassessed ? null : blockReturned(classId, assessmentId, block, called);
  if (told) return { question: null, said: { words: told.words, change: told.change, lasts: RETURN_WAITS } };
  if (!returnGrade(cell)) return { question: null, said: null };
  return { question: null, said: { words: `Returned to ${called}`, change: null, lasts: LASTS } };
}

/** The student goes on seeing the grade until it goes, and until then it can be undone. */
export function phoneTakenBack(cell: Cell, called: string): PhoneSaved {
  takeBackSoon(cell.classId, cell.assessmentId, cell.studentId);
  return { words: `Taking back from ${called}`, change: lastChange(cell.classId), lasts: TO_UNDO };
}
