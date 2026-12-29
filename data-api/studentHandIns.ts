// The work one student has in, piece by piece: its pages, links and writing, and whether it is graded and returned. Drafts
// of the class's assessments have none. The pages open through studentWork.ts.
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, CategoryId, ClassId, CompetencyId, PageId, StudentId } from './ids.ts';
import { toAssessmentId, toCategoryId, toCompetencyId, toPageId } from './ids.ts';
import './layer.ts';
import { assessmentCellValue, pieceTotal, rubricCompetencyIds } from '../shared/calc.ts';
import { formatPoints, isPointsScored, isUnlinkedTag, scoreTagIds } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getSectionForTag } from '../shared/data-learning-map.ts';
import { getStudentSubmission } from '../shared/data-student-work.ts';
import { GradeState } from '../shared/grade-state.ts';
import { GraderWork } from '../shared/grader.ts';
import { WritingWork } from '../shared/writing-work.ts';
import { dayOfMoment } from './classClock.ts';
import type { Fields } from './check.ts';
import { pieceOf } from './piece.ts';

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

function handedInOf(sent: Fields): HandedInWork {
  const files = listOf(sent['files']).map(fieldsOf);
  const page = (file: Fields) => numberOf(file['page']) ?? 0;
  const lines = textOf(fieldsOf(sent['writing'])['start'])
    .split('\n')
    .map(line => line.replaceAll('\t', ' ').trim());
  return {
    pages: files
      .sort((a, b) => page(a) - page(b))
      .map(file => ({ id: toPageId(file['id']), hasThumb: textOf(file['thumb_path']) !== '' })),
    writing: WritingWork.has(sent) ? lines.filter(Boolean).slice(0, LINES) : [],
    links: listOf(sent['links']).flatMap(row => {
      const { url, title } = fieldsOf(row);
      // Only a web address may be opened: a student typed it.
      return /^https?:\/\//i.test(textOf(url)) ? { url: textOf(url), title: textOf(title) || textOf(url) } : [];
    }),
    isOnPaper: Boolean(sent['on_paper']),
  };
}

const sentOn = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Fields | null => {
  const sent: unknown = getStudentSubmission(classId, studentId, assessmentId);
  return sent ? fieldsOf(sent) : null;
};

/** What they handed in on one piece. Null when nothing is in, or the class shows no work on it. */
export const readHandedIn = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): HandedInWork | null => {
    const piece = pieceOf(classId, assessmentId);
    const sent =
      piece && GraderWork.workShown(classId, handBack(piece)) ? sentOn(classId, studentId, assessmentId) : null;
    return sent && handedInOf(sent);
  },
);

function competenciesOf(classId: ClassId, piece: Fields): readonly CompetencyId[] {
  const isRubric = Boolean(piece['rubricId']) && !isPointsScored(piece);
  const lines = listOf(isRubric ? rubricCompetencyIds(classId, handBack(piece)) : scoreTagIds(piece, classId)).map(
    textOf,
  );
  const ids = lines
    .filter(line => !isUnlinkedTag(line))
    .map(line => fieldsOf(getSectionForTag(classId, line))['id'])
    .filter(Boolean);
  return [...new Set(ids)].map(toCompetencyId);
}

/** What was given on a piece, for a card's corner. */
export function markOf(classId: ClassId, studentId: StudentId, piece: Fields): Pick<StudentHandIn, 'mark' | 'level'> {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)));
  const level = numberOf(cell['level']) ?? 0;
  if (cell['kind'] === 'points') {
    const outOf = numberOf(cell['outOf']) || numberOf(pieceTotal(piece)) || 100;
    return { mark: `${formatPoints(numberOf(cell['value']) ?? 0)}/${formatPoints(outOf)}`, level };
  }
  const isGiven = oneOf(cell['kind'], ['level', 'complete', 'status']);
  return { mark: isGiven ? textOf(cell['text']) : '', level: isGiven === 'level' ? level : 0 };
}

/** Work that takes nothing new, once Send Work is off, has no state of its own: with no score yet it is to grade. */
function stateOf(classId: ClassId, studentId: StudentId, piece: Fields): HandInState {
  const state = textOf(GraderWork.workStateOf(classId, textOf(piece['id']), studentId));
  if (state === 'tograde') return 'toGrade';
  if (state === 'toreturn') return 'toReturn';
  if (state === 'returned') return 'returned';
  return fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)))['kind'] === 'none' ? 'toGrade' : 'returned';
}

function handInOf(classId: ClassId, studentId: StudentId, piece: Fields, sent: Fields): StudentHandIn {
  const id = toAssessmentId(piece['id']);
  const at = textOf(sent['sent_at'] || sent['created_at'] || piece['date']);
  const state = stateOf(classId, studentId, piece);
  const category = piece['categoryId'] || piece['category_id'];
  return {
    ...handedInOf(sent),
    assessmentId: id,
    title: textOf(piece['title']),
    at,
    day: dayOfMoment(classId, at),
    state,
    ...(state === 'toGrade' ? { mark: '', level: 0 } : markOf(classId, studentId, piece)),
    isDraft: state !== 'toGrade' && GradeState.stateOf(classId, studentId, id) === GradeState.DRAFT,
    competencyIds: competenciesOf(classId, piece),
    categoryId: category ? toCategoryId(category) : null,
  };
}

/** Something is in and not graded, their group's work and a quiz's answers too. */
export const isWaiting = kept(
  (classId: ClassId, studentId: StudentId, id: AssessmentId): boolean =>
    readGivenOn(classId, studentId, id)?.state === 'toGrade' &&
    (readHandedIn(classId, studentId, id) !== null || GraderWork.workStateOf(classId, id, studentId) === 'tograde'),
);

/** How one piece stands, with nothing in too. */
export const readGivenOn = kept((classId: ClassId, studentId: StudentId, id: AssessmentId): StudentHandIn | null => {
  const piece = pieceOf(classId, id);
  return piece && handInOf(classId, studentId, piece, sentOn(classId, studentId, id) ?? {});
});

/** The newest first. */
export const readHandIns = kept((classId: ClassId, studentId: StudentId): readonly StudentHandIn[] =>
  listOf(getAssignedAssessments(classId))
    .map(fieldsOf)
    .flatMap(piece => {
      const sent = GraderWork.workShown(classId, handBack(piece))
        ? sentOn(classId, studentId, toAssessmentId(piece['id']))
        : null;
      return sent ? handInOf(classId, studentId, piece, sent) : [];
    })
    .sort((a, b) => b.at.localeCompare(a.at)),
);
