// What a press on Write Comments saves, for the Mac. Each names the comment by its place, reads it as it is now, and
// answers with what to tell the teacher.
import type { Basis, CommentPlace } from '../../../data-api/commentSaved.ts';
import type { LineKind } from '../../../data-api/classLines.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { readReportRoster } from '../../../data-api/reportRoster.ts';
import * as act from '../model/act.ts';
import { alignRows } from '../model/align.ts';
import type { BankPart } from '../model/bank.ts';
import { gapAt, partNear } from '../model/bank.ts';
import { chooseBasis } from '../model/basis.ts';
import type { Change } from '../model/checks.ts';
import { readChecked } from '../model/checks.ts';
import type { ClassLineKind } from '../model/classLines.ts';
import { addForClass, pickForStudent, saveForClass, tickForClass } from '../model/classLines.ts';
import { usedInClass } from '../model/composed.ts';
import { totalTyped } from '../model/attendance.ts';
import { pickDeadline } from '../model/deadline.ts';
import type { Desk } from '../model/desk.ts';
import { readDesk, settlePronouns } from '../model/desk.ts';
import { sheetOf } from '../model/lines.ts';
import type { BoxKey } from '../model/parts.ts';
import { isReviewReady, nextToApprove, noteApproved } from '../model/review.ts';
import type { SayThis } from '../model/say.ts';
import { otherWays } from '../model/say.ts';
import type { PressSaid } from './said.ts';
import { said } from './said.ts';

/** Does it to the comment as it is now. */
function on<T>(place: CommentPlace, does: (desk: Desk) => T): T | null {
  const desk = readDesk(place);
  return desk && does(desk);
}

export const commentGenerated = (place: CommentPlace): PressSaid | null =>
  on(place, desk => {
    const told = act.generate(desk);
    return told === 'noMarks' ? null : said(told);
  });

export const sentenceRemoved = (place: CommentPlace, at: number): PressSaid | null =>
  on(place, desk => said(act.removeSentence(desk, at)));

export const sentenceMoved = (place: CommentPlace, at: number, to: number): PressSaid | null =>
  on(place, desk => said(act.moveSentence(desk, at, to)));

export const factSaid = (place: CommentPlace, asked: SayThis): PressSaid | null =>
  on(place, desk => said(act.say(desk, asked)));

/** `step`: the Required part it is for, '' for none. */
export const sentenceWritten = (place: CommentPlace, box: BoxKey, typed: string, step: string): PressSaid | null =>
  on(place, desk => said(act.writeSentence(desk, box, typed, step || null)));

export const habitSwitched = (place: CommentPlace, key: string, isOn: boolean): PressSaid | null =>
  on(place, desk => said(act.switchHabit(desk, key, isOn)));

export const changeTaken = (place: CommentPlace, change: Change): PressSaid | null =>
  on(place, desk => said(act.takeNewSentence(desk, change, readChecked(place).changes)));

export const changeKept = (place: CommentPlace, change: Change): void =>
  void on(place, desk => act.keepAsIs(desk, change));

export const sentenceChanged = (place: CommentPlace, at: number, typed: string): void =>
  void on(place, desk => act.changeSentence(desk, at, typed));

export const sentenceKept = (place: CommentPlace, at: number): void =>
  void on(place, desk => act.keepSentence(desk, at));

/** Says the bank's sentences with the student's pronouns now, as the comment opens. */
export const pronounsSettled = (place: CommentPlace): void => settlePronouns(place);

export const pronounsDismissed = (place: CommentPlace, at: number): void =>
  void on(place, desk => act.dismissPronouns(desk, at));

/** 1 to 4, or 0 to clear it. */
export const habitRated = (place: CommentPlace, key: string, rating: number): void =>
  void on(place, desk => act.rate(desk, key, rating));

export const habitNoteKept = (place: CommentPlace): void => void on(place, act.keepHabitNote);

/** Neither is saved until both can be. False when one can't. */
export function attendanceTyped(place: CommentPlace, absent: string, late: string): boolean {
  const [absences, lates] = [totalTyped(absent), totalTyped(late)];
  if (absences === undefined || lates === undefined) return false;
  act.setAttendance(place, { absences, lates });
  return true;
}

// The class's lines.

export const lineSaid = (place: CommentPlace, kind: ClassLineKind): void =>
  void on(place, desk => act.sayClassLine(desk, kind));
/** 'none' leaves the sentence out for this student. */
export const linePicked = (place: CommentPlace, kind: LineKind, line: string): void =>
  void on(place, desk => pickForStudent(desk, kind, line));
export const lineTicked = (place: CommentPlace, kind: LineKind, line: string, isOn: boolean): void =>
  void on(place, desk => tickForClass(desk, kind, line, isOn));
export const lineAdded = (place: CommentPlace, kind: LineKind, text: string): void =>
  void on(place, desk => addForClass(desk, kind, text));
/** The closing sentence, or with `isLate` the late work line. */
export const lineSaved = (place: CommentPlace, isLate: boolean, text: string): void =>
  void on(place, desk => saveForClass(desk, isLate ? 'late' : 'closing', text));

// What the student is reported on.

/** True when an IE now waits for its day, so its calendar opens. */
export const basisChosen = (place: CommentPlace, basis: Basis): boolean =>
  on(place, desk => chooseBasis(desk, basis)) ?? false;
export const deadlinePicked = (place: CommentPlace, day: string): void =>
  void on(place, desk => pickDeadline(desk, day));

// Other Ways.

interface WayDrawn {
  readonly id: string;
  readonly text: string;
  readonly uses: number;
  /** "Used for 3 other students in this class" */
  readonly usedIn: string;
}

const waysAt = (desk: Desk, at: number) => {
  const row = desk.rows[at];
  const { lines, uses } = sheetOf(desk);
  return row && lines[at] ? otherWays(desk, row, lines[at].box, uses) : [];
};

export const readWays = (place: CommentPlace, at: number): readonly WayDrawn[] =>
  on(place, desk =>
    waysAt(desk, at).map(({ row: { id, text }, uses }) => ({ id, text, uses, usedIn: usedInClass(uses) })),
  ) ?? [];

export const wayTaken = (place: CommentPlace, at: number, id: string): void =>
  void on(place, desk => {
    const way = waysAt(desk, at).find(({ row }) => row.id === id);
    if (way) act.takeWay(desk, at, way.row);
  });

// Typing in the comment.

/** Each comment being typed in, as it was when typing began: what is typed is always saved to that one. */
const begun = new Map<string, Desk>();
const keyOf = ({ classId, studentId, report }: CommentPlace): string => `${classId}|${studentId}|${report}`;

export const typingBegun = (place: CommentPlace): void => void on(place, desk => begun.set(keyOf(place), desk));

/** Typing rests. */
export function commentTyped(place: CommentPlace, text: string): void {
  const desk = begun.get(keyOf(place));
  if (desk) act.saveTyped(desk, text);
}

/** `isKept`: false for Escape, which puts back the comment as it was. */
export function typingEnded(place: CommentPlace, text: string, isKept: boolean): PressSaid | null {
  const desk = begun.get(keyOf(place));
  begun.delete(keyOf(place));
  if (!desk) return null;
  if (isKept) return said(act.endTyping(desk, text));
  act.dropTyped(desk);
  return null;
}

/** The place in the comment of the teacher's own sentence that starts at `from` in what is typed. -1 for one of the
    bank's, or one already in theirs. */
export const ownSentenceAt = (place: CommentPlace, text: string, from: number): number =>
  on(place, desk => {
    const rows = alignRows(desk.rows, text, new Set());
    const at = Math.max(0, gapAt(rows, from + 1) - 1);
    const line = sheetOf({ ...desk, rows }).lines[at];
    return line?.isYours && !line.isInMyBank ? at : -1;
  }) ?? -1;

interface BankStart {
  readonly part: BankPart;
  /** How many sentences come before the ones it puts in. */
  readonly gap: number;
}

/** Where the Comment Bank opens from the foot of the comment. `caret`: where the teacher last typed, -1 for nowhere. */
export const readBankStart = (place: CommentPlace, caret: number, box: BoxKey | null): BankStart | null =>
  on(place, ({ rows }) => {
    const gap = caret < 0 ? rows.length : gapAt(rows, caret);
    return { part: partNear(rows, gap, box), gap };
  });

// Approve and Next.

export interface ApprovalAnswer {
  /** What stops it: 'deadline' or 'sentence'. '' when it is approved. */
  readonly stoppedBy: string;
  /** CommentWho is next without an approval. Null once they all have one. */
  readonly next: StudentId | null;
  /** Suggested for Your Bank has something to offer. */
  readonly offers: boolean;
}

export function commentApproved(place: CommentPlace): ApprovalAnswer | null {
  const { classId, studentId, report } = place;
  const answer = act.approve(place);
  if (!answer) return null;
  if (answer !== 'approved') return { stoppedBy: answer, next: null, offers: false };
  const students = readReportRoster(classId, report);
  const [approved, student] = [readDesk(place), students.find(({ id }) => id === studentId)];
  if (approved && student) noteApproved(approved, student);
  const next = nextToApprove(classId, report, students, studentId);
  return { stoppedBy: '', next, offers: next === null && isReviewReady(classId, report, students, true) };
}
