// The iPhone's grader: one card for each student, pair or group, with their marks, the comment, and the bar that returns
// it. It is the block an open card on the Assignments page grades (grading.ts), one to a screen.
import { readAssessment } from '../../../data-api/assessments.ts';
import type { Block } from '../../../data-api/blocks.ts';
import { readBlocks } from '../../../data-api/blocks.ts';
import { readCompetencyRows } from '../../../data-api/byCompetency.ts';
import { readUnsubmit } from '../../../data-api/handIn.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readKeptComments } from '../../../data-api/keptComments.ts';
import { readMarking } from '../../../data-api/marking.ts';
import type { Status } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { isReturning } from '../../../data-api/returnSoon.ts';
import { isTakingBack, readReturnState } from '../../../data-api/returns.ts';
import { mayRevise, readRevision } from '../../../data-api/revisions.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { holdsGrades } from '../../../data-api/waiting.ts';
import type { BlockShown } from './grading.ts';
import { readBlock } from './grading.ts';
import { LABELS } from './labels.ts';
import { isSplit } from './menu.ts';
import type { PhonePart } from './phoneRows.ts';
import { partsOf } from './phoneRows.ts';

/** Something out of the ordinary, over the card. One with a status is taken off by a press. */
interface PhoneCardChip {
  readonly words: string;
  readonly studentId: StudentId | null;
  readonly status: Status | null;
}

interface PhonePoints {
  readonly text: string;
  readonly outOf: string;
  readonly percent: string;
  readonly factored: string;
  readonly isBonus: boolean;
  /** The competencies it is on. */
  readonly names: readonly string[];
}

interface PhoneComment {
  readonly label: string;
  readonly text: string;
  readonly hasBank: boolean;
}

/** none: nothing to press. next: students see each save, so it only goes on. waiting: nothing is graded to return yet. */
type PhoneAct = 'none' | 'next' | 'waiting' | 'return';

interface PhoneReturnBar {
  readonly act: PhoneAct;
  /** "Returned Nov 3". '' for nothing to say. */
  readonly words: string;
  readonly stillSees: string;
  readonly mayRevise: boolean;
  /** A revision asked for can be withdrawn. */
  readonly isRevising: boolean;
  readonly mayTakeBack: boolean;
  /** On its way to the student, or back, and can still be undone. */
  readonly isOnItsWay: boolean;
}

interface PhonePerson {
  readonly studentId: StudentId;
  /** '' for the one student of a card. */
  readonly name: string;
  readonly status: Status | null;
}

type PhoneMark = 'complete' | 'incomplete' | 'neither';

interface PhoneGradeCard {
  readonly studentId: StudentId;
  readonly title: string;
  /** Who its messages name. */
  readonly called: string;
  readonly isLocked: boolean;
  readonly chips: readonly PhoneCardChip[];
  /** Why it can't be graded yet. '' when it can. */
  readonly notYet: string;
  readonly parts: readonly PhonePart[];
  readonly points: PhonePoints | null;
  readonly complete: PhoneMark | null;
  readonly comment: PhoneComment;
  readonly bar: PhoneReturnBar;
  readonly people: readonly PhonePerson[];
  readonly isSeparate: boolean;
  /** "Grade by Competencies", or by the rubric again. '' where there is one way. */
  readonly otherView: string;
  readonly mayUnsubmit: boolean;
}

/** The card a student is on: their own, or their group's. */
export const blockOf = (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): Block | undefined =>
  readBlocks(classId, assessmentId).find(({ graded }) => graded.includes(studentId));

/** "Avery and Mia" for a pair, and "Group 1" for more. */
export function nameOfBlock({ studentId, group, members }: Block, students: readonly Student[]): string {
  const find = (id: StudentId) => students.find(student => student.id === id);
  const [one, other] = members.map(member => find(member.studentId)?.shortName);
  if (group && members.length === 2 && one && other) return `${one} and ${other}`;
  return group || (find(studentId)?.name ?? '');
}

const STATUS_WORDS = { missing: LABELS.missing, excused: LABELS.excused, late: 'Late' } as const;

function chipsOf(block: Block, card: BlockShown, students: readonly Student[], people: readonly PhonePerson[]) {
  const ids = card.isGroup ? block.members.map(({ studentId }) => studentId) : [block.studentId];
  const marks = students
    .filter(({ id }) => ids.includes(id))
    .flatMap(({ designations }) => designations)
    .map(({ code, needsIep, isModified }) => (needsIep ? 'IEP' : isModified ? 'MOD' : code === 'ELL' ? 'ELL' : ''));
  const plain = (words: string): PhoneCardChip => ({ words, studentId: null, status: null });
  const calledOf = (id: StudentId) => students.find(student => student.id === id)?.shortName ?? '';
  const own = ids.flatMap((id): readonly PhoneCardChip[] => {
    const who = card.isGroup ? `${calledOf(id)}: ` : '';
    const status = people.find(({ studentId }) => studentId === id)?.status;
    if (status) return [{ words: who + STATUS_WORDS[status], studentId: id, status }];
    const isApart = block.members.some(({ studentId, isSeparate }) => studentId === id && isSeparate);
    return isApart ? [plain(`${who}Graded Separately`)] : [];
  });
  return [
    ...[...new Set(marks)].filter(Boolean).map(plain),
    ...own,
    ...(card.separateFrom ? [plain('Graded Separately')] : []),
  ];
}

const NO_BAR = { words: '', stillSees: '', mayRevise: false, isRevising: false, mayTakeBack: false } as const;

function barOf(classId: ClassId, assessmentId: AssessmentId, block: Block, card: BlockShown): PhoneReturnBar {
  const ids = [classId, block.studentId, assessmentId] as const;
  if (isReturning(classId, assessmentId, block.studentId))
    return { ...NO_BAR, act: 'none', words: LABELS.returning, isOnItsWay: true };
  if (isTakingBack(classId, assessmentId, block.studentId))
    return { ...NO_BAR, act: 'none', words: 'Taking Back…', isOnItsWay: true };
  const state = readReturnState(...ids);
  const revision = card.isGroup ? null : readRevision(...ids);
  const stands = state?.stands;
  const by = revision?.reviseBy && `Revise by ${revision.reviseBy}`;
  const said = {
    draft: '',
    empty: '',
    revised: '',
    marks: 'Marks saved. Not returned yet.',
    returned: card.mark,
    revising: ['Returned for Revision', by].filter(Boolean).join(' · '),
  };
  const isWaiting = stands === 'empty' || stands === 'revised';
  const act = stands === 'draft' || stands === 'marks' ? 'return' : isWaiting ? 'waiting' : 'none';
  const given = [`${card.called} still sees the grade you returned`, state?.day].filter(Boolean).join(' ');
  return {
    act: holdsGrades(classId) ? act : 'next',
    words: stands ? said[stands] : '',
    stillSees: stands === 'draft' && state?.isGiven ? `${given}.` : '',
    mayRevise: !card.isGroup && mayRevise(...ids),
    isRevising: revision !== null && revision.stands !== 'returned',
    mayTakeBack: !card.isGroup && stands === 'returned' && Boolean(state?.canTakeBack),
    isOnItsWay: false,
  };
}

/** The points as they stand, and whether they are over the total. */
function pointsOf(classId: ClassId, assessmentId: AssessmentId, block: Block, card: BlockShown): PhonePoints | null {
  if (!card.score) return null;
  const { points } = readMark({ classId, studentId: block.studentId, assessmentId });
  const names = readCompetencyRows(classId, assessmentId).map(({ name }) => name);
  return { ...card.score, isBonus: points !== null && points > Number(card.score.outOf), names };
}

/** Null once the work or the student is gone. */
export function readPhoneGradeCard(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  byCompetency: boolean,
): PhoneGradeCard | null {
  const block = blockOf(classId, assessmentId, studentId);
  const isBy = byCompetency && !isSplit(classId, assessmentId);
  const card = block && readBlock(classId, assessmentId, block.studentId, isBy ? 'yes' : '');
  const piece = readAssessment(classId, assessmentId);
  if (!block || !card || !piece) return null;
  const students = readStudents(classId, 'lastName');
  const nameOf = (id: StudentId) => (card.isGroup ? (students.find(each => each.id === id)?.name ?? '') : '');
  const people = block.graded.map(id => ({
    studentId: id,
    name: nameOf(id),
    status: readMark({ classId, studentId: id, assessmentId }).status,
  }));
  const isOnRubric = (readMarking(classId, assessmentId)?.kind ?? 'competencies') !== 'competencies';
  const who = card.isGroup ? (block.members.length === 2 ? 'Both' : 'the Group') : card.called;
  const isLevels = piece.scoring === 'levels';
  return {
    studentId: block.studentId,
    title: piece.title,
    called: card.isGroup ? nameOfBlock(block, students) : card.called,
    isLocked: card.isLocked,
    chips: chipsOf(block, card, students, people),
    notYet: '', // the iPhone app reads it (CardView.swift); nothing here has to wait now
    parts: isLevels ? partsOf(classId, assessmentId, block, card.rows, isBy) : [],
    points: pointsOf(classId, assessmentId, block, card),
    complete:
      piece.scoring === 'complete'
        ? card.complete === null
          ? 'neither'
          : card.complete
            ? 'complete'
            : 'incomplete'
        : null,
    comment: {
      label: `Comment for ${who}`,
      text: card.comment,
      hasBank: readKeptComments(classId, assessmentId, '') !== null,
    },
    bar: barOf(classId, assessmentId, block, card),
    people,
    isSeparate: card.separateFrom !== '',
    otherView: isOnRubric && !isSplit(classId, assessmentId) ? (isBy ? LABELS.byRubric : LABELS.byCompetencies) : '',
    mayUnsubmit: !card.isGroup && readUnsubmit(classId, block.studentId, assessmentId) !== null,
  };
}
