// The comment itself in the Mac's one answer: its sentences, and what waits on the teacher over and under them
// (web/CommentCard.tsx).
import { readHeadGrade } from '../../../data-api/commentFacts.ts';
import type { BasisSwitch } from '../model/basis.ts';
import { basisSwitch } from '../model/basis.ts';
import { changeNote } from '../model/changeNote.ts';
import type { Change } from '../model/checks.ts';
import { readChecked } from '../model/checks.ts';
import {
  alikeTip,
  alikeWords,
  gradeNow,
  isAfterPronouns,
  lengthOf,
  noMarksFor,
  nowTrueOf,
  ratedSoFar,
  rateItAs,
} from '../model/composed.ts';
import type { Desk } from '../model/desk.ts';
import { hasNoMarks } from '../model/generate.ts';
import { LABELS } from '../model/labels.ts';
import type { Sheet } from '../model/lines.ts';
import { gapsIn } from '../model/lines.ts';
import { habitNote, twinOf } from '../model/notes.ts';
import type { BoxKey } from '../model/parts.ts';

/** What a sentence says, and what is true now. */
export interface ChangeDrawn {
  /** Handed back with the press. */
  readonly change: Change;
  readonly now: string;
  readonly isGrade: boolean;
  readonly note: string;
}

interface SentenceDrawn {
  /** What stands before it: a space, or a break. */
  readonly gap: string;
  readonly key: string;
  readonly text: string;
  readonly box: BoxKey;
  readonly isInLastReport: boolean;
}

interface HabitNoteDrawn {
  readonly words: string;
  readonly rateIt: string;
  readonly lower: number;
}

export interface CommentDrawn {
  readonly words: string;
  readonly sentences: readonly SentenceDrawn[];
  readonly length: string;
  readonly canGenerate: boolean;
  /** Under the comment while there is nothing to draft from. */
  readonly noMarks: string;
  /** "3 of 6 habits rated", '' once there is a comment. */
  readonly rated: string;
  readonly basis: BasisSwitch | null;
  /** Too like a classmate's. '' when it isn't. */
  readonly alike: string;
  readonly alikeTip: string;
  readonly habitNote: HabitNoteDrawn | null;
  /** An approved comment that no longer matches. '' for one that does. */
  readonly changed: string;
  readonly changes: readonly ChangeDrawn[];
}

export const changeDrawn = (change: Change, note: string): ChangeDrawn => ({
  change,
  now: nowTrueOf(change),
  isGrade: change.kind === 'grade',
  note,
});

function changesOf(desk: Desk, approvedOn: string): Pick<CommentDrawn, 'changed' | 'changes'> {
  const checked = readChecked(desk.place);
  const { changes, gradeHolds } = checked;
  if (!desk.isApproved || !changes.length)
    return { changed: isAfterPronouns(desk) ? LABELS.pronounsSince : '', changes: [] };
  const isMarks = changes.some(({ kind }) => kind === 'marks');
  const now = isMarks ? gradeNow(readHeadGrade(desk.place, desk.facts).grade, gradeHolds) : '';
  return {
    changed: changeNote(checked, approvedOn),
    changes: changes.map((change, i) => changeDrawn(change, i ? '' : now)),
  };
}

/** `approvedOn`: "Dec 9". */
export function commentDrawn(sheet: Sheet, studentName: string, approvedOn: string): CommentDrawn {
  const { desk, lines } = sheet;
  const twin = twinOf(desk);
  const note = habitNote(desk);
  const gaps = gapsIn(desk.words, lines);
  return {
    ...changesOf(desk, approvedOn),
    words: desk.words,
    sentences: lines.map(({ key, text, box, isInLastReport }, i) => ({
      gap: gaps[i] ?? '',
      key,
      text,
      box,
      isInLastReport,
    })),
    length: desk.words ? lengthOf(desk.words) : '',
    canGenerate: !hasNoMarks(desk.facts),
    noMarks: hasNoMarks(desk.facts) ? noMarksFor(studentName) : '',
    rated: desk.words ? '' : ratedSoFar(desk),
    basis: basisSwitch(desk),
    alike: twin ? alikeWords(twin) : '',
    alikeTip: twin ? alikeTip(twin) : '',
    habitNote: note && { words: note.words, rateIt: rateItAs(note.lowerWord), lower: note.lower },
  };
}
