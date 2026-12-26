// An open card's grading in one answer, for the Mac: a block for each student, pair or group, with every row and word in it.
import { hidesChecklists, readLevelWords } from '../../../data-api/grading.ts';
import { readBlocks, readGivenTo } from '../../../data-api/blocks.ts';
import { offersWorkLinks } from '../../../data-api/handIn.ts';
import type { Scoring } from '../../../data-api/assessments.ts';
import type { AssessmentId, CheckId, ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import { LONGEST_KEPT } from '../../../data-api/keptComments.ts';
import { readLedger } from '../../../data-api/ledger.ts';
import type { RowComment } from '../../../data-api/marking.ts';
import type { Status } from '../../../data-api/marks.ts';
import { readPrintMark } from '../../../data-api/rubricPrints.ts';
import type { WorkAsked } from '../model/asked.ts';
import type { BlockShown } from '../model/grading.ts';
import { readBlock, readCardGrading } from '../model/grading.ts';
import { LABELS } from '../model/labels.ts';
import type { Line, Row } from '../model/lines.ts';
import { isSplit } from '../model/menu.ts';
import type { OneReturn } from '../model/returning.ts';
import { readOneReturn } from '../model/returning.ts';
import type { LineComment } from '../model/rowComments.ts';
import type { BenchmarkTable } from './benchmark.ts';
import { readBenchmarkTable } from './benchmark.ts';
import type { CardSound } from './recording.ts';
import { readCardSound } from './recording.ts';

interface WorkCheck {
  readonly id: CheckId;
  readonly words: string;
  readonly isTicked: boolean;
}

interface WorkLevel {
  /** What picks it. */
  readonly key: number;
  readonly name: string;
  /** PRF, where the whole name has no room. */
  readonly short: string;
  /** "5" beside the name of a rubric's own level. '' on the four. */
  readonly number: string;
  /** 1 to 4: its colour. */
  readonly level: number;
  readonly isChosen: boolean;
  readonly tip: string;
  readonly words: string;
  readonly checks: readonly WorkCheck[];
}

interface WorkSign {
  readonly sign: number;
  readonly mark: string;
  readonly label: string;
  readonly isOn: boolean;
  readonly isOff: boolean;
}

interface WorkComment {
  readonly which: RowComment;
  readonly label: string;
  readonly spoken: string;
  readonly placeholder: string;
  readonly text: string;
  /** It prints under its row on the rubric, so its length is said. */
  readonly isPrinted: boolean;
  /** The most letters it holds. */
  readonly longest: number;
}

interface WorkAdvice {
  readonly level: number;
  readonly words: string;
  readonly hint: string;
}

/** A line only one student sees. */
interface AloneWords {
  readonly studentId: StudentId;
  /** "Hannah", on the button that adds it. */
  readonly called: string;
  readonly tip: string;
  /** "Hannah Only:", before its words. */
  readonly first: string;
  readonly comment: WorkComment;
}

export interface CardLine {
  /** Whose mark it shows and saves. */
  readonly studentId: StudentId;
  /** "Group 1" or "Hannah Lee", where a row has more than one line. '' for the row itself. */
  readonly who: string;
  /** "Thesis, Hannah Lee" */
  readonly spoken: string;
  readonly isLocked: boolean;
  readonly isMixed: boolean;
  readonly levels: readonly WorkLevel[];
  /** − and + on the chosen level. */
  readonly signs: readonly WorkSign[];
  /** "✓ 3", or Checklist. '' on a row with none to tick. */
  readonly checklist: string;
  readonly advice: WorkAdvice | null;
  readonly comments: readonly WorkComment[];
  /** Work On and Went Beyond, which are always there. */
  readonly isSinglePoint: boolean;
  /** What the rubric says shows under each level. */
  readonly showsWords: boolean;
  /** What one student alone sees, and on a group's row everyone who may have a line of their own. */
  readonly alone: readonly AloneWords[];
}

export interface CardRow {
  readonly rowId: RowId;
  readonly name: string;
  readonly words: string;
  /** Over its lines, where it has more than one: Graded Individually, or for the Group. '' for a row of one line. */
  readonly note: string;
  readonly line: CardLine | null;
  /** Why the group has no line. '' when it has one. */
  readonly noLine: string;
  /** Graded Separately, over the lines of members apart. '' for nothing to say. */
  readonly ownNote: string;
  readonly own: readonly CardLine[];
}

interface WorkMember {
  readonly studentId: StudentId;
  readonly name: string;
  readonly status: Status | null;
  readonly isSeparate: boolean;
}

export interface WorkBlock {
  readonly studentId: StudentId;
  readonly name: string;
  readonly called: string;
  readonly status: Status | null;
  readonly isGroup: boolean;
  readonly isLocked: boolean;
  readonly members: readonly WorkMember[];
  readonly separateFrom: string;
  /** What a status means for the grade. '' for nothing to say. */
  readonly under: string;
  /** "Draft", or "Returned Nov 3". '' for neither. */
  readonly mark: string;
  readonly isDraft: boolean;
  /** "Printed Oct 30", or Changed Since Printed. '' for not printed. */
  readonly printed: string;
  readonly isChanged: boolean;
  readonly comment: string;
  /** See the Work, or the + that attaches some. '' for neither. */
  readonly work: 'see' | 'attach' | 'none';
  /** The block's own Return. off: this class holds no grades. */
  readonly returns: 'none' | 'return' | 'wait' | 'off';
  /** On points. */
  readonly hasScore: boolean;
  readonly score: string;
  readonly outOf: string;
  readonly percent: string;
  readonly factored: string;
  /** On Complete/Incomplete work: yes or no. */
  readonly complete: boolean | null;
  /** The group's rubric hasn't loaded, so none of its rows can be graded. */
  readonly isWaiting: boolean;
  readonly rows: readonly CardRow[];
  /** Competencies on the work that its rubric doesn't score. */
  readonly extra: readonly CardRow[];
  /** What they recorded. Null for none, and on a class's list of scores, whose rows stay short. */
  readonly sound: CardSound | null;
}

interface WorkFigure {
  readonly name: string;
  readonly value: string;
}

interface WorkFill {
  readonly key: number;
  readonly name: string;
}

export interface OpenCard {
  readonly kind: Scoring;
  readonly blocks: readonly WorkBlock[];
  /** Fill Row's levels. None by competency, where each goes through the rubric. */
  readonly fills: readonly WorkFill[];
  readonly checklistsOpen: boolean;
  /** A link can be attached as a student's work. */
  readonly takesLinks: boolean;
  /** Over the rows of the whole class: "12 Marked", "5 Unmarked" and the Average. None for some of it. */
  readonly tally: readonly WorkFigure[];
  readonly figures: readonly WorkFigure[];
  /** Under each card while one student is picked. */
  readonly one: OneReturn | null;
  readonly benchmark: BenchmarkTable | null;
}

const commentOf = (comment: LineComment): WorkComment => ({ ...comment, longest: LONGEST_KEPT });

function lineOf(name: string, line: Line, showsWords: boolean): CardLine {
  const { who, ticked, signs, alone, levels, comments } = line;
  const isSinglePoint = comments.length > 1;
  return {
    studentId: line.studentId,
    who,
    spoken: who ? `${name}, ${who}` : name,
    isLocked: line.isLocked,
    isMixed: line.isMixed,
    levels: levels.map(level => ({ ...level, checks: level.checks.map(check => ({ ...check })) })),
    signs: signs
      ? [
          { sign: -1, mark: '−', ...signs.minus },
          { sign: 1, mark: '+', ...signs.plus },
        ]
      : [],
    checklist: ticked === null ? '' : ticked ? `✓ ${ticked}` : LABELS.checklist,
    advice: line.advice,
    comments: comments.map(commentOf),
    isSinglePoint,
    showsWords: showsWords && ticked === null && !isSinglePoint && levels.some(({ words }) => words !== ''),
    alone: alone.map(each => ({ ...each, comment: commentOf(each.comment) })),
  };
}

function rowOf({ rowId, name, words, isForEach, line, noLine, own }: Row, showsWords: boolean): CardRow {
  const isPlain = line !== null && !own.length;
  const about = isForEach ? LABELS.gradedIndividually : LABELS.gradedForGroup;
  return {
    rowId,
    name,
    words,
    note: isPlain ? '' : about,
    line: line && lineOf(name, line, showsWords),
    noLine,
    ownNote: !isForEach && own.length ? LABELS.gradedSeparately : '',
    own: own.map(each => lineOf(name, each, showsWords)),
  };
}

function printedOf(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId, isGroup: boolean) {
  const mark = isGroup ? null : readPrintMark(classId, assessmentId, studentId);
  const isChanged = mark?.stands === 'changed';
  if (isChanged) return { printed: LABELS.changedSince, isChanged };
  return { printed: mark?.stands === 'printed' ? `Printed ${mark.day}` : '', isChanged };
}

function blockOf(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  shown: BlockShown,
  hasSound: boolean,
): WorkBlock {
  const { score, rows, extra, work, returns, ...rest } = shown;
  const showsWords = readLevelWords() === 'show';
  return {
    ...rest,
    ...printedOf(classId, assessmentId, studentId, shown.isGroup),
    studentId,
    work: work ?? 'none',
    returns: returns ?? 'off',
    hasScore: score !== null,
    score: score?.text ?? '',
    outOf: score?.outOf ?? '',
    percent: score?.percent ?? '',
    factored: score?.factored ?? '',
    isWaiting: rows === 'waiting',
    rows: rows === 'waiting' ? [] : rows.map(row => rowOf(row, showsWords)),
    extra: extra.map(row => rowOf(row, false)),
    sound: hasSound ? readCardSound(classId, studentId, assessmentId) : null,
  };
}

/** Of points or Complete/Incomplete work, for the whole class. */
function ledgerOf(classId: ClassId, assessmentId: AssessmentId, isPoints: boolean) {
  const { marked, complete, incomplete, unmarked, figures } = readLedger(classId, assessmentId);
  const figure = (name: string, value: string | number): WorkFigure => ({ name, value: String(value) });
  const counts = isPoints
    ? [figure(LABELS.marked, marked)]
    : [figure(LABELS.markComplete, complete), figure(LABELS.markIncomplete, incomplete)];
  return {
    tally: [
      ...counts,
      figure(LABELS.unmarked, unmarked),
      ...(figures ? [figure(LABELS.average, figures.average)] : []),
    ],
    figures: figures
      ? [
          figure(LABELS.median, figures.median),
          figure(LABELS.lowest, figures.lowest),
          figure(LABELS.highest, figures.highest),
        ]
      : [],
  };
}

/** `shown`: those Show leaves, or null for everyone it was given to. */
export function readOpenCard(
  classId: ClassId,
  assessmentId: AssessmentId,
  asked: WorkAsked,
  shown: readonly StudentId[] | null,
): OpenCard | null {
  const one = asked.student;
  const students = one ? [one] : (shown ?? readGivenTo(classId, assessmentId));
  const grading = readCardGrading(classId, assessmentId, students);
  if (!grading) return null;
  const { scoring, blocks, levels } = grading;
  const isByCompetency = asked.byCompetency.includes(assessmentId) && !isSplit(classId, assessmentId);
  const isLedger = scoring === 'points' || scoring === 'complete';
  const isClass = !one && !shown;
  return {
    kind: scoring,
    blocks:
      scoring === 'dibels'
        ? []
        : blocks.flatMap(({ studentId }) => {
            const block = readBlock(classId, assessmentId, studentId, isByCompetency ? 'yes' : '');
            if (!block) return [];
            // With one student picked, the row under the card has it.
            const shownHere = one ? { ...block, returns: null } : block;
            return blockOf(classId, assessmentId, studentId, shownHere, !isLedger || one !== null);
          }),
    fills: isByCompetency ? [] : levels.map(({ key, name }) => ({ key, name })),
    checklistsOpen: !hidesChecklists(),
    takesLinks: offersWorkLinks(classId),
    ...(isLedger && isClass ? ledgerOf(classId, assessmentId, scoring === 'points') : { tally: [], figures: [] }),
    one: one ? readOneReturn(classId, assessmentId, one) : null,
    benchmark: scoring === 'dibels' ? readBenchmarkTable(classId, assessmentId, students) : null,
  };
}

/** Whose work the Grader goes through from an open card, in the card's order. */
export const cardOrder = (
  classId: ClassId,
  assessmentId: AssessmentId,
  shown: readonly StudentId[] | null,
): readonly StudentId[] => {
  const students = shown ?? readGivenTo(classId, assessmentId);
  return readBlocks(classId, assessmentId)
    .flatMap(({ graded }) => graded)
    .filter(id => students.includes(id));
};
