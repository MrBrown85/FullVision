// What is typed and pressed in an open card, for the Mac, each with what to tell the teacher.
import type { AssessmentId, CheckId, ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import { backToGroup, gradeSeparately, isReplacedByGroup, readBlocks } from '../../../data-api/blocks.ts';
import type { ScoreBox } from '../../../data-api/grading.ts';
import { scoreTyped } from '../../../data-api/grading.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { RowComment } from '../../../data-api/marking.ts';
import type { Cell, Status } from '../../../data-api/marks.ts';
import {
  boxTicked,
  commentLeft,
  competencyCleared,
  competencyPicked,
  competencySigned,
  levelCleared,
  levelPicked,
  markPicked,
  rowCommentLeft,
  scoreLeft,
  signPicked,
  statusPicked,
} from '../model/act.ts';
import type { Unmarked } from '../model/fill.ts';
import { askUnmarked, rowFilled, setUnmarked } from '../model/fill.ts';
import { readBlock } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import { blockReturned, oneReturned, readOneReturn } from '../model/returning.ts';
import type { WorkAnswer, WorkTold } from './answer.ts';
import { askedFirst, said, toldOf } from './answer.ts';

export const cardLevelPicked = (cell: Cell, rowId: RowId, key: number, byCompetency: boolean): WorkTold | null =>
  toldOf(byCompetency ? competencyPicked(cell, rowId, key) : levelPicked(cell, rowId, key));

export const cardSignPicked = (cell: Cell, rowId: RowId, sign: -1 | 1, byCompetency: boolean): WorkTold | null =>
  toldOf(byCompetency ? competencySigned(cell, rowId, sign) : signPicked(cell, rowId, sign));

export const cardLevelCleared = (cell: Cell, rowId: RowId, byCompetency: boolean): WorkTold | null =>
  toldOf(byCompetency ? competencyCleared(cell, rowId) : levelCleared(cell, rowId));

export const cardBoxTicked = (cell: Cell, rowId: RowId, checkId: CheckId, isOn: boolean): WorkTold | null =>
  toldOf(boxTicked(cell, rowId, checkId, isOn));

export const cardMarkPicked = (cell: Cell, isComplete: boolean): WorkTold | null =>
  toldOf(markPicked(cell, isComplete));

export const cardStatusPicked = (cell: Cell, status: Status): WorkTold | null => toldOf(statusPicked(cell, status));

/** `name` is who a refusal names. */
export const cardScoreLeft = (cell: Cell, text: string, name: string): WorkTold | null =>
  toldOf(scoreLeft(cell, text, name));

/** What a score being typed would come to. */
export const cardScoreTyped = (cell: Cell, text: string): ScoreBox => scoreTyped(cell, text);

export const cardCommentLeft = (cell: Cell, text: string): WorkTold | null => toldOf(commentLeft(cell, text));

export const cardRowCommentLeft = (cell: Cell, rowId: RowId, which: RowComment, text: string): WorkTold | null =>
  toldOf(rowCommentLeft(cell, rowId, which, text));

const blockAt = ({ classId, assessmentId, studentId }: Cell) =>
  readBlocks(classId, assessmentId).find(block => block.studentId === studentId);

/** Every row of a block to one level, or cleared with no key. */
export function cardRowFilled(cell: Cell, key: number | null): WorkTold | null {
  const block = blockAt(cell);
  return block ? toldOf(rowFilled(cell.classId, cell.assessmentId, block, key)) : null;
}

/** A block's own Return. It asks nothing, and can be undone until it goes. */
export function cardBlockReturned(cell: Cell, called: string): WorkTold | null {
  const block = blockAt(cell);
  return block ? toldOf(blockReturned(cell.classId, cell.assessmentId, block, called)) : null;
}

export function cardUnmarkedSet(
  classId: ClassId,
  assessmentId: AssessmentId,
  to: Unmarked,
  isSure: boolean,
): WorkAnswer {
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  if (!scoring) return said(null);
  return askedFirst(askUnmarked(classId, assessmentId, scoring, to), isSure, () =>
    said(setUnmarked(classId, assessmentId, scoring, to)),
  );
}

/** "Set Unmarked to Missing", and to Complete or full marks. */
export function cardUnmarkedNames(classId: ClassId, assessmentId: AssessmentId): readonly string[] {
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  return scoring ? (['missing', 'full'] as const).map(to => askUnmarked(classId, assessmentId, scoring, to).title) : [];
}

export const cardGradeSeparately = (cell: Cell): void => gradeSeparately(cell);

/** Asks when their own marks would be replaced by the group's. */
export function cardBackToGroup(cell: Cell, isSure: boolean): WorkAnswer {
  const { classId, assessmentId, studentId } = cell;
  const block = blockAt(cell);
  const called = readBlock(classId, assessmentId, studentId, '')?.called ?? '';
  const question = {
    title: LABELS.backToGroupAsk,
    message: `${called}’s own levels, comments and Overall Comment will be replaced by ${block?.separateFrom ?? ''}’s.`,
    yes: LABELS.backToGroup,
  };
  return askedFirst(isReplacedByGroup(cell) ? question : null, isSure, () => {
    backToGroup(cell);
    return said(null);
  });
}

/** Return, under a card while one student is picked. */
export function cardOneReturned(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  isSure: boolean,
): WorkAnswer {
  const question = readOneReturn(classId, assessmentId, studentId)?.question ?? null;
  return askedFirst(question, isSure, () => {
    oneReturned(classId, assessmentId, studentId);
    return said(null);
  });
}
