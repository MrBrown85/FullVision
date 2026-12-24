// What a change to an assessment does to grades, so the teacher can be asked first, and taking it back. The Factor,
// Category and Date Assigned are today's (teacher/grade-change.ts); a change of points, competencies, scoring or rubric on
// work that is scored is asked about too (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 5).
import { storedPiece, writePiece } from './assessmentFields.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { readTerms } from './classes.ts';
import type { ChangeId, ClassId } from './ids.ts';
import { assessmentIdNow, toAssessmentId } from './ids.ts';
import './layer.ts';
import {
  assessmentCategoryShare,
  countsTowardGrades,
  courseGradeMode,
  formatShare,
  getAssessmentWeight,
} from '../shared/calc.ts';
import { formatFactor, isDibelsScored } from '../shared/constants.ts';
import { getCategoryById } from '../shared/data-categories.ts';
import { hasScoreOrFeedback } from '../shared/data-scoring.ts';
import { isSame } from './same.ts';
import { everyone } from './students.ts';
import { lastChange, remember, undoChange } from './undo.ts';

export type Move =
  /** `was` and `now` are its share of its category, when both can be said and differ. */
  | { readonly what: 'factor'; readonly times: string; readonly was: string; readonly now: string }
  | {
      readonly what: 'category';
      /** '' for none. */
      readonly from: string;
      readonly to: string;
      /** `to` is worth 0%. */
      readonly isNothing: boolean;
      /** `from` was worth 0%. */
      readonly isStart: boolean;
    }
  | { readonly what: 'date'; readonly term: string; readonly isOut: boolean }
  /** Its points, competencies, scoring or rubric, on scored work. */
  | { readonly what: 'scoring' };

/** What each writes, for taking it back. */
const FIELDS: Readonly<Record<Move['what'], readonly string[]>> = {
  factor: ['weight'],
  category: ['categoryId', 'category_id'],
  date: ['date', 'dateAssigned'],
  scoring: ['scoreMode', 'maxPoints', 'tagIds', 'rubricId'],
};

const categoryOf = (piece: Fields): string => textOf(piece['categoryId']) || textOf(piece['category_id']);
const dateOf = (piece: Fields): string => (textOf(piece['date']) || textOf(piece['dateAssigned'])).slice(0, 10);

function shareOf(classId: ClassId, piece: Fields): string {
  const share = assessmentCategoryShare(classId, piece);
  return share?.kind === 'share' ? formatShare(share.share, true) : '';
}

function factorMove(classId: ClassId, before: Fields, after: Fields): Move | null {
  if (getAssessmentWeight(before) === getAssessmentWeight(after)) return null;
  const stays = categoryOf(before) === categoryOf(after);
  const [was, now] = stays ? [shareOf(classId, before), shareOf(classId, after)] : ['', ''];
  const isSaid = was && now && was !== now;
  const times = formatFactor(getAssessmentWeight(after));
  return { what: 'factor', times, was: isSaid ? was : '', now: isSaid ? now : '' };
}

function categoryMove(classId: ClassId, before: Fields, after: Fields): Move | null {
  const [from, to] = [categoryOf(before), categoryOf(after)];
  const counts = (categoryId: string) => countsTowardGrades(classId, { categoryId, category_id: categoryId });
  if (from === to || (courseGradeMode(classId) === 'proficiency' && counts(from) === counts(to))) return null;
  const nameOf = (id: string) => (id ? textOf(fieldsOf(getCategoryById(classId, id))['name']) : '');
  return { what: 'category', from: nameOf(from), to: nameOf(to), isNothing: !counts(to), isStart: !counts(from) };
}

/** The first term whose end lies between the two days. Work with no day counts in every term. */
function dateMove(classId: ClassId, before: Fields, after: Fields): Move | null {
  const [from, to] = [dateOf(before), dateOf(after)];
  if (from === to) return null;
  const isIn = (day: string, ends: string) => !day || day <= ends;
  const crossed = readTerms(classId).find(({ ends }) => ends && isIn(from, ends) !== isIn(to, ends));
  return crossed ? { what: 'date', term: crossed.name, isOut: !isIn(to, crossed.ends) } : null;
}

function scoringMove(classId: ClassId, before: Fields, after: Fields): Move | null {
  const id = textOf(before['id']);
  const tags = (piece: Fields) => listOf(piece['tagIds']).map(textOf).sort();
  const isChanged =
    ['scoreMode', 'maxPoints', 'rubricId'].some(name => !isSame(before[name] || null, after[name] || null)) ||
    !isSame(tags(before), tags(after));
  const isScored = everyone(classId).some(student => hasScoreOrFeedback(classId, student.id, id));
  return isChanged && isScored ? { what: 'scoring' } : null;
}

/** What the change moves, in the order it is said. None for a reading benchmark, which counts toward no grade. */
export function movesOf(classId: ClassId, before: Fields, after: Fields): readonly Move[] {
  if (isDibelsScored(before)) return [];
  return [factorMove, categoryMove, dateMove, scoringMove].flatMap(find => find(classId, before, after) ?? []);
}

/** Puts back what moved grades, and not the rest of the save. Null when nothing did. */
export function undoneBy(classId: ClassId, before: Fields, after: Fields): (() => void) | null {
  const change = gradingOf(classId, before, after);
  return change.names.length ? () => change.stands() && change.put(before) : null;
}

/** The fields that moved grades, whether the piece still has them as saved, and putting others in their place. */
function gradingOf(classId: ClassId, before: Fields, after: Fields) {
  const names = movesOf(classId, before, after).flatMap(({ what }) => FIELDS[what]);
  const now = () => assessmentIdNow(toAssessmentId(after['id']));
  return {
    names,
    put: (from: Fields) => {
      const piece = storedPiece(classId, now());
      if (!piece) return;
      const rest = Object.entries(piece).filter(([name]) => !names.includes(name));
      const back = names.flatMap(name => (name in from ? [[name, from[name]] as const] : []));
      writePiece(classId, now(), Object.fromEntries([...rest, ...back]));
    },
    stands: () => {
      const piece = storedPiece(classId, now());
      return piece !== null && names.every(name => isSame(piece[name] ?? null, after[name] ?? null));
    },
  };
}

/** Keeps the change to take back, once it is saved: only what moved grades, not the rest of the save. `also` takes back
    what else moved them, and can't be done again. Null when nothing did. */
export function undoGrading(
  classId: ClassId,
  before: Fields,
  after: Fields,
  also: (() => void) | null,
): ChangeId | null {
  const { names, put, stands } = gradingOf(classId, before, after);
  if (!names.length && !also) return null;
  remember({
    classId,
    cell: null,
    stands,
    takeBack: () => {
      also?.();
      put(before);
      return () => {
        if (!also) put(after);
        return !also;
      };
    },
  });
  return lastChange(classId);
}

/** One Undo for a change and for what followed it in other classes. */
export function undoTogether(classId: ClassId, first: ChangeId | null, elsewhere: () => void): ChangeId | null {
  remember({
    classId,
    cell: null,
    stands: () => true,
    takeBack: () => {
      elsewhere();
      if (first) undoChange(first);
      return () => false;
    },
  });
  return lastChange(classId);
}
