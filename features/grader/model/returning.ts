// The foot's Return: where the open grade stands with the student, the buttons beside it, and what each does. A press asks
// first where it should, and says who the page opens next.
import type { StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Revision } from '../../../data-api/revisions.ts';
import type { ReturnState } from '../../../data-api/returns.ts';
import {
  readReturned,
  readReturnLists,
  readReturnState,
  readToReturn,
  returnGrade,
  returnGrades,
  returnWords,
  takeBackGrades,
  takeBackSoon,
  TO_UNDO,
} from '../../../data-api/returns.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { lastChange } from '../../../data-api/undo.ts';
import type { GraderTold } from './act.ts';
import { calledOf } from './act.ts';
import { BLANKS_DOOR, blanksSaid, countSaid, withBlanks } from './blanks.ts';
import { revisingWords } from './revision.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace, GraderStep } from './queue.ts';
import { openUnit, studentsOf } from './queue.ts';
import { stepsShown } from './show.ts';

const DOOR = {
  ...BLANKS_DOOR,
  lastChange,
  readAssessment,
  readGradeUnits,
  readReturned,
  readReturnLists,
  readReturnState,
  readToReturn,
  returnGrade,
  returnGrades,
  returnWords,
  takeBackGrades,
  takeBackSoon,
};
export type ReturnDoor = typeof DOOR;

/** returnAll is Return N Graded, in Show. revise is Return for Revision, which the screen opens its box for, and
    takeBackRevision withdraws one at once: neither is asked of returnChose. */
export type ReturnAction = 'return' | 'returnNext' | 'returnAll' | 'takeBack' | 'revise' | 'takeBackRevision';

interface ReturnLine {
  readonly action: ReturnAction;
  readonly label: string;
}

interface ReturnButton extends ReturnLine {
  /** What it does, or why it is grey. '' where the words beside it say so. */
  readonly tip: string;
  readonly isOff: boolean;
  /** Blue: the thing to do now. */
  readonly isMain: boolean;
}

export interface GraderReturning {
  /** "Draft" or "Revising", a mark before the words. '' for none. */
  readonly mark: string;
  /** "Saved. Not returned yet.", "Returned Nov 3", or why a revision can't be returned. '' for none. */
  readonly words: string;
  /** Under them: "Leo still sees the grade you returned Nov 3." '' for nothing. */
  readonly stillSees: string;
  /** It is with the student: `words` are a green mark beside the grade, and `menu` is on them, not on the button. */
  readonly isReturned: boolean;
  /** Null for no button. */
  readonly button: ReturnButton | null;
  /** Behind a ▾ beside the button, or on the words when there is none or it is returned. Empty for no ▾. */
  readonly menu: readonly ReturnLine[];
}

const PLAIN = { tip: '', isOff: false, isMain: false } as const;
const TAKE_BACK = { action: 'takeBack', label: LABELS.takeBack } as const;
const RETURN = { action: 'return', label: LABELS.returnOne } as const;
const RETURN_NEXT = {
  action: 'returnNext',
  label: LABELS.returnNext,
  tip: LABELS.returnNextTip,
  isOff: false,
  isMain: true,
} as const;
const REVISE = { action: 'revise', label: LABELS.returnForRevision } as const;
const WITHDRAW = { action: 'takeBackRevision', label: LABELS.takeBack } as const;

const onDay = (words: string, day: string): string => (day ? `${words} ${day}` : words);

/** What the foot is made from. `state` is null where nothing is returned. */
interface Standing {
  readonly state: ReturnState | null;
  readonly revision: Revision | null;
  /** Return for Revision is offered. */
  readonly mayRevise: boolean;
}

/** `name`: the student's first name, or the group's. `count`: how many a group's recording goes back to, which Return says.
    Null for no row at all. */
export function returningOf(
  { state, revision, mayRevise: isOffered }: Standing,
  name: string,
  count = 0,
): GraderReturning | null {
  const back = count > 1 ? { ...RETURN, label: `${LABELS.returnOne} ${count}` } : RETURN;
  const isOpen = revision !== null && revision.stands !== 'returned';
  const revise: readonly ReturnLine[] = isOpen ? [WITHDRAW] : isOffered ? [REVISE] : [];
  const nothing = { mark: '', words: '', stillSees: '', isReturned: false };
  const reviseButton = { ...REVISE, ...PLAIN };
  if (!state) return isOffered ? { ...nothing, button: reviseButton, menu: [] } : null;
  const { stands, day, isGiven, canTakeBack } = state;
  const takeBack = canTakeBack ? [TAKE_BACK] : [];
  const menu: readonly ReturnLine[] = [...revise, ...takeBack];
  switch (stands) {
    case 'draft': {
      const stillSees = isGiven ? `${onDay(`${name} still sees the grade you returned`, day)}.` : '';
      const said = { ...nothing, mark: LABELS.draft, words: LABELS.draftSaid, stillSees };
      return { ...said, button: RETURN_NEXT, menu: [back, ...menu] };
    }
    case 'marks':
      return { ...nothing, mark: LABELS.draft, words: LABELS.marksSaid, button: RETURN_NEXT, menu: [back, ...menu] };
    case 'returned': {
      const said = { ...nothing, words: onDay(LABELS.returned, day), isReturned: true };
      return isOpen || !isOffered ? { ...said, button: null, menu } : { ...said, button: reviseButton, menu: takeBack };
    }
    case 'revising':
      return { ...nothing, mark: LABELS.revising, words: revisingWords(revision), button: null, menu };
    case 'empty':
      return { ...nothing, button: { ...back, ...PLAIN, tip: LABELS.emptyTip, isOff: true }, menu };
    case 'revised':
      return { ...nothing, words: LABELS.revisedTip, button: { ...back, ...PLAIN, isOff: true }, menu };
  }
}

/** What the screen asks before it goes on. */
export interface GraderQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  /** Yes loses something. */
  readonly isDanger: boolean;
}

/** What a press did. */
export interface GraderReturned {
  /** Nothing is done yet: asked first. Yes is `returnAgreed` with the same place and action. */
  readonly question: GraderQuestion | null;
  /** Who the page opens now, or in a run which piece. Null to stay. */
  readonly opens: GraderStep | null;
  readonly told: GraderTold | null;
}

const takeBackQuestion = (names: readonly string[]): GraderQuestion => ({
  title: `Take Back ${names.length} Grades?`,
  message: `${names.join(', ')}. They won’t see these grades or feedback until you return them again.`,
  yes: `Take Back ${names.length}`,
  isDanger: true,
});

/** The mark on the page. */
const cellOf = ({ classId, assessmentId }: GraderPlace, { studentId }: GradeUnit): Cell => ({
  classId,
  assessmentId,
  studentId,
});

/** Asked before a grade made from some of its criteria goes to these students, those of them whose grade waits. Null where
    none has a blank. */
function blanksQuestion(
  work: GraderPlace | Cell,
  members: readonly StudentId[],
  door: ReturnDoor,
): GraderQuestion | null {
  const waiting = door.readToReturn(work.classId, work.assessmentId, members)?.students ?? members;
  const { classId, assessmentId } = work;
  const message = blanksSaid(
    { classId, assessmentId },
    members.filter(id => waiting.includes(id)),
    door,
  );
  return message ? { title: LABELS.returnUnassessed, message, yes: LABELS.returnAnyway, isDanger: false } : null;
}

/** Return N Graded asks, naming them, unless the only ones are on the page. */
function returnAllQuestion(place: GraderPlace, { members }: GradeUnit, door: ReturnDoor): GraderQuestion | null {
  const waiting = door.readToReturn(place.classId, place.assessmentId, studentsOf(place, door));
  if (!waiting) return null;
  if (!waiting.leftOut && waiting.students.every(id => members.includes(id)))
    return blanksQuestion(place, members, door);
  const { label, question } = door.returnWords(waiting.students.length);
  const blanks = countSaid(withBlanks(place, waiting.students, door).length);
  const message = [waiting.who, waiting.leftOut, blanks].filter(Boolean).join(' ');
  return { title: question, message, yes: label, isDanger: false };
}

function questionOf(
  place: GraderPlace,
  open: GradeUnit,
  action: ReturnAction,
  door: ReturnDoor,
): GraderQuestion | null {
  if (action === 'returnAll') return returnAllQuestion(place, open, door);
  const { classId, assessmentId } = place;
  if (action === 'takeBack') {
    const { names } = door.readReturned(classId, assessmentId, open.members);
    return names.length > 1 ? takeBackQuestion(names) : null;
  }
  const cell = cellOf(place, open);
  const state = door.readReturnState(classId, cell.studentId, assessmentId);
  if (state?.stands !== 'draft') return null;
  const blanks = blanksQuestion(cell, open.members, door);
  if (!state.isUnassessed) return blanks;
  const message = [`${calledOf(cell, door)} has an answer still to assess.`, blanks?.message].filter(Boolean).join(' ');
  return { title: LABELS.returnUnassessed, message, yes: blanks?.yes ?? LABELS.returnOne, isDanger: false };
}

/** Return for Revision asks too as its box is answered, where it gives the student a grade they don't have. */
export function revisionQuestion(cell: Cell, door: ReturnDoor = DOOR): GraderQuestion | null {
  const isDraft = door.readReturnState(cell.classId, cell.studentId, cell.assessmentId)?.stands === 'draft';
  return isDraft ? blanksQuestion(cell, [cell.studentId], door) : null;
}

/** One of the foot's buttons or its ▾, Return N Graded in Show, or ⌘Return. What is being typed is saved first. */
export function returnChose(place: GraderPlace, action: ReturnAction, door: ReturnDoor = DOOR): GraderReturned {
  const open = openUnit(place, door);
  const question = open && questionOf(place, open, action, door);
  return question ? { question, opens: null, told: null } : returnAgreed(place, action, door);
}

/** Yes to its question. */
export function returnAgreed(place: GraderPlace, action: ReturnAction, door: ReturnDoor = DOOR): GraderReturned {
  const { classId, assessmentId } = place;
  const done: GraderReturned = { question: null, opens: null, told: null };
  const open = openUnit(place, door);
  if (!open) return done; // that grade is gone, and the page is closing
  if (action === 'returnAll') {
    door.returnGrades(classId, assessmentId, studentsOf(place, door));
    return done;
  }
  if (action === 'revise' || action === 'takeBackRevision') return done; // not a Return
  if (action !== 'takeBack') {
    door.returnGrade(cellOf(place, open));
    const next = stepsShown(place, door)[1];
    return action === 'returnNext' && (next.studentId || next.isFinish) ? { ...done, opens: next } : done;
  }
  const { students, names } = door.readReturned(classId, assessmentId, open.members);
  const [only] = students;
  if (!only || students.length > 1) {
    door.takeBackGrades(classId, assessmentId, students);
    return done;
  }
  door.takeBackSoon(classId, assessmentId, only);
  const words = `Taking back from ${names[0] ?? ''}`;
  return { ...done, told: { words, lasts: TO_UNDO, change: door.lastChange(classId) } };
}
