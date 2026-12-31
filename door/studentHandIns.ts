// The work one student has in, piece by piece: its pages, links and writing, and whether it is graded and returned. Drafts
// of the class's assessments have none. The pages open through studentWork.ts.
import { openedFrom } from '../data-api/writingBlocks.ts';
import { pointsText } from '../layer/grades/words.ts';
import type { Assessment } from './assessments.ts';
import { readAssessment, readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { onPiece } from './classGrades.ts';
import { readCellShown } from './grades.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId, CategoryId, PageId } from './ids.ts';
import { toPageId } from './ids.ts';
import { layer } from './parts.ts';
import type { Handin } from './sentWork.ts';
import { pagesOf, sentOf } from './sentWork.ts';
import { isDraft } from './standing.ts';
import { takesWork, workStateOf } from './waiting.ts';

interface HandedInPage {
  readonly id: PageId;
  readonly hasThumb: boolean;
}

interface HandedInLink {
  readonly url: string;
  readonly title: string;
}

export interface HandedInWork {
  readonly pages: readonly HandedInPage[];
  /** The first lines of what was typed, the title first. None with no writing. */
  readonly writing: readonly string[];
  readonly links: readonly HandedInLink[];
  readonly isOnPaper: boolean;
}

/** toGrade: nothing given yet. toReturn: graded, and kept back. */
export type HandInState = 'toGrade' | 'toReturn' | 'returned';

export interface StudentHandIn extends HandedInWork {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  /** The moment it came in, to put them in order, and its day where the class is: "2026-10-16". */
  readonly at: string;
  readonly day: string;
  readonly state: HandInState;
  /** What was given: "3+", "65/80", "M". '' for nothing. */
  readonly mark: string;
  readonly level: number;
  /** The student hasn't got the grade back. */
  readonly isDraft: boolean;
  readonly competencyIds: readonly CompetencyId[];
  readonly categoryId: CategoryId | null;
}

const LINES = 7;

/** Whether the class shows students' work on it: it takes some, or some is in. */
export const showsWork = kept((classId: ClassId, id: AssessmentId): boolean => {
  const piece = readAssessment(classId, id);
  if (!piece || piece.scoring === 'dibels') return false;
  return (
    takesWork(classId, id) ||
    layer()
      .things.list(classId, 'handin')
      .some(({ work }) => work === id)
  );
});

const firstLines = (writing: Handin['writing']): readonly string[] =>
  (openedFrom(writing)?.words ?? '')
    .split('\n')
    .map(line => line.replaceAll('\t', ' ').trim())
    .filter(Boolean);

const NOTHING: HandedInWork = { pages: [], writing: [], links: [], isOnPaper: false };

function handedInOf(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): HandedInWork | null {
  const cell = { classId, studentId, assessmentId, isOwn: true };
  const sent = sentOf(cell);
  if (!sent.length) return null;
  return {
    pages: pagesOf(cell).map(({ id, smallBytes }) => ({ id: toPageId(id), hasThumb: smallBytes !== null })),
    writing: sent.flatMap(({ writing }) => firstLines(writing)).slice(0, LINES),
    links: [], // a link is sent in place of a recording, and is with the recordings
    isOnPaper: sent.some(({ onPaper }) => onPaper),
  };
}

/** What they handed in on one piece. Null when nothing is in, or the class shows no work on it. */
export const readHandedIn = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): HandedInWork | null =>
    showsWork(classId, assessmentId) ? handedInOf(classId, studentId, assessmentId) : null,
);

const competenciesOn = (classId: ClassId, id: AssessmentId): readonly CompetencyId[] =>
  onPiece(classId, id, [], (_, { rubric, competencies }) =>
    rubric ? [...new Set([...rubric.rows.flatMap(row => row.competencies), ...rubric.competencies])] : competencies,
  );

/** What was given on a piece, for a card's corner. */
export function cornerOf(
  classId: ClassId,
  studentId: StudentId,
  { id, outOf: total }: Pick<Assessment, 'id' | 'outOf'>,
): Pick<StudentHandIn, 'mark' | 'level'> {
  const { kind, text, level, outOf } = readCellShown(classId, studentId, id);
  if (kind === 'none' || kind === 'dibels') return { mark: '', level: 0 };
  return kind === 'points' ? { mark: `${text}/${pointsText(outOf ?? total ?? 100)}`, level } : { mark: text, level };
}

/** Work that takes nothing new, once Send Work is off, has no state of its own: with no score yet it is to grade. */
function stateOf(classId: ClassId, studentId: StudentId, id: AssessmentId): HandInState {
  const state = workStateOf(classId, studentId, id);
  if (state && state !== 'notIn') return state;
  return readCellShown(classId, studentId, id).kind === 'none' ? 'toGrade' : 'returned';
}

function handInOf(classId: ClassId, studentId: StudentId, piece: Assessment): StudentHandIn {
  const { id } = piece;
  const cell = { classId, studentId, assessmentId: id };
  const [first] = sentOf(cell);
  const at = first ? (first.at ?? new Date().toISOString()) : piece.assigned;
  const state = stateOf(classId, studentId, id);
  return {
    ...(handedInOf(classId, studentId, id) ?? NOTHING),
    assessmentId: id,
    title: piece.title,
    at,
    day: dayOfMoment(classId, at),
    state,
    ...(state === 'toGrade' ? { mark: '', level: 0 } : cornerOf(classId, studentId, piece)),
    isDraft: state !== 'toGrade' && isDraft(cell),
    competencyIds: competenciesOn(classId, id),
    categoryId: piece.categoryId,
  };
}

/** Something is in and not graded, their group's work and a quiz's answers too. */
export const isWaiting = kept(
  (classId: ClassId, studentId: StudentId, id: AssessmentId): boolean =>
    workStateOf(classId, studentId, id) === 'toGrade' ||
    (readHandedIn(classId, studentId, id) !== null && stateOf(classId, studentId, id) === 'toGrade'),
);

/** How one piece stands, with nothing in too. */
export const readGivenOn = kept((classId: ClassId, studentId: StudentId, id: AssessmentId): StudentHandIn | null => {
  const piece = readAssessment(classId, id);
  return piece && handInOf(classId, studentId, piece);
});

/** The newest first. */
export const readHandIns = kept((classId: ClassId, studentId: StudentId): readonly StudentHandIn[] =>
  readAssessments(classId)
    .flatMap(piece => (readHandedIn(classId, studentId, piece.id) ? handInOf(classId, studentId, piece) : []))
    .sort((one, other) => other.at.localeCompare(one.at)),
);
