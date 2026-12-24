// Filling many cells at once from an open card: Set Unmarked To, Set Everyone To and a block's Fill Row. The first two ask
// first. The words are today's (teacher/assign-ledger.ts, assign-rubric-grading.ts).
import type { Scoring } from '../../../data-api/assessments.ts';
import { markBlankCells } from '../../../data-api/blanks.ts';
import type { Block } from '../../../data-api/blocks.ts';
import { readGivenTo } from '../../../data-api/blocks.ts';
import type { Filled } from '../../../data-api/fills.ts';
import { fillBlock, fillUnmarked, fullMarks, planEveryone, setEveryone } from '../../../data-api/fills.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readMarking } from '../../../data-api/marking.ts';
import type { Level } from '../../../data-api/marks.ts';
import { lastChange } from '../../../data-api/undo.ts';
import type { Told } from './told.ts';
import { done } from './told.ts';

/** What to ask first. `yes` is '' when there is nothing to do, and the box only says so. */
export interface FillQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

/** missing: Missing. full: Complete, or every point. */
export type Unmarked = 'missing' | 'full';

function fullName(classId: ClassId, assessmentId: AssessmentId, scoring: Scoring): string {
  if (scoring === 'complete') return 'Complete';
  const total = fullMarks(classId, assessmentId);
  return `${total} / ${total}`;
}

export function askUnmarked(
  classId: ClassId,
  assessmentId: AssessmentId,
  scoring: Scoring,
  to: Unmarked,
): FillQuestion {
  const name = to === 'missing' ? 'Missing' : fullName(classId, assessmentId, scoring);
  return {
    title: `Set Unmarked to ${name}`,
    message: `Set every unmarked student to ${name}?`,
    yes: `Set to ${name}`,
  };
}

export function setUnmarked(classId: ClassId, assessmentId: AssessmentId, scoring: Scoring, to: Unmarked): Told | null {
  if (to === 'missing') {
    const count = markBlankCells(classId, assessmentId, readGivenTo(classId, assessmentId), 'missing');
    return count ? done('Unmarked students set to Missing', lastChange(classId)) : null;
  }
  const { change } = fillUnmarked(classId, assessmentId);
  return done(`Unmarked students set to ${fullName(classId, assessmentId, scoring)}`, change);
}

/** "5 students" where each has one score to set, else "13 criteria" or "13 competencies". */
function countOf(count: number, rows: number, isRubric: boolean): string {
  const many = isRubric ? (['criterion', 'criteria'] as const) : (['competency', 'competencies'] as const);
  const [one, more] = rows === 1 ? (['student', 'students'] as const) : many;
  return `${count} ${count === 1 ? one : more}`;
}

const levelAt = (classId: ClassId, assessmentId: AssessmentId, key: number) =>
  readMarking(classId, assessmentId)?.levels.find(level => level.key === key);

export function askEveryone(classId: ClassId, assessmentId: AssessmentId, key: number): FillQuestion {
  const { cells, students, leftOut, rows, isRubric } = planEveryone(classId, assessmentId);
  const name = levelAt(classId, assessmentId, key)?.name ?? '';
  const title = `Set Everyone To ${name}`;
  if (!cells.length)
    return { title, message: 'Every student already has a score or is marked Missing or Excused.', yes: '' };
  const what = countOf(cells.length, rows, isRubric);
  const who = students === 1 ? '1 student' : `${students} students`;
  const said =
    rows === 1
      ? `Set ${what} with no score yet to ${name}? Students already scored stay as they are.`
      : `Set ${what} with no score yet, for ${who}, to ${name}? ${isRubric ? 'Criteria' : 'Competencies'} already scored stay as they are.`;
  const others = leftOut === 1 ? '1 student is' : `${leftOut} students are`;
  return {
    title,
    message: leftOut ? `${said} ${others} marked Missing or Excused and left out.` : said,
    yes: `Set ${what.replaceAll(/ \w/g, letter => letter.toUpperCase())}`,
  };
}

export function everyoneSet(classId: ClassId, assessmentId: AssessmentId, key: number): Told | null {
  const level = levelAt(classId, assessmentId, key);
  if (!level) return null;
  const { rows, isRubric } = planEveryone(classId, assessmentId);
  const { count, change } = setEveryone(classId, assessmentId, plain(level));
  return done(`${countOf(count, rows, isRubric)} set to ${level.name}`, change);
}

const plain = ({ level, plusMinus }: Level): Level => ({ level, plusMinus });

/** Gives every row of a block one level, or with no `key` clears them. Nothing is said when nobody in it could take one. */
export function rowFilled(classId: ClassId, assessmentId: AssessmentId, block: Block, key: number | null): Told | null {
  const level = key === null ? null : levelAt(classId, assessmentId, key);
  if (level === undefined) return null;
  const { change }: Filled = fillBlock(classId, assessmentId, block, level && plain(level));
  return done(level ? 'Row filled' : 'Row cleared', change);
}
