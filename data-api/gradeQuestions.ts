// A change to an assessment that moves students' grades asks first (Colin, Nov 16 2026). Which changes do, and the words,
// are today's (teacher/grade-change.ts): a Factor always; a Category in a Letter or Both class, or into or out of one
// worth 0%; a Date Assigned that crosses the end of a term. A reading benchmark counts toward no grade and never asks.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import {
  assessmentCategoryShare,
  countsTowardGrades,
  courseGradeMode,
  formatShare,
  getAssessmentWeight,
} from '../shared/calc.ts';
import { formatFactor, isDibelsScored } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getCategoryById } from '../shared/data-categories.ts';
import { getReportingTerms } from '../shared/data-courses-terms.ts';

type Fields = Readonly<Record<string, unknown>>;

/** What to ask before a change. */
export interface GradeQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

/** The changes that can move a grade. */
export type GradeField = 'factor' | 'category' | 'assigned';

const TAIL = ' This changes students’ grades. You can undo it.';
const TITLES = {
  factor: 'Change the Factor?',
  category: 'Change the Category?',
  assigned: 'Change the Date Assigned?',
} as const;
const NAMES = { factor: 'Factor', category: 'Category', assigned: 'Date Assigned' } as const;

export const assignedOn = (piece: Fields): string =>
  textOf(piece['date'] || piece['dateAssigned'] || piece['assigned_at'] || piece['date_assigned']).slice(0, 10);
export const dueOn = (piece: Fields): string => textOf(piece['dueDate'] || piece['due_date']).slice(0, 10);
export const categoryOn = (piece: Fields): string => textOf(piece['categoryId'] || piece['category_id']);
const counts = (classId: ClassId, id: string): boolean =>
  countsTowardGrades(classId, { categoryId: id, category_id: id });
const quoted = (piece: Fields): string => `“${textOf(piece['title']) || 'Untitled'}”`;

/** "3 assessments" */
export const countWords = (count: number): string => `${count} ${count === 1 ? 'assessment' : 'assessments'}`;

export function piecesFor(classId: ClassId, ids: readonly AssessmentId[]): readonly Fields[] {
  const all = listOf(getAssessments(classId)).map(fieldsOf);
  return ids.flatMap(id => all.filter(piece => piece['id'] === id));
}

/** The first term whose end the move crosses, and whether the work leaves its grade. Work with no date counts in every
 * term: given one after a term's end, it leaves that term. */
function termCrossed(
  classId: ClassId,
  from: string,
  to: string,
): { readonly name: string; readonly isOut: boolean } | null {
  if (from === to) return null;
  for (const row of listOf(getReportingTerms(classId)).map(fieldsOf)) {
    const end = textOf(row['ends_on']);
    if (!end) continue;
    const name = textOf(row['label']) || 'the term';
    const crosses = from && to ? from <= end !== to <= end : (from || to) > end;
    if (crosses) return { name, isOut: from && to ? to > end : !from };
  }
  return null;
}

function moves(classId: ClassId, piece: Fields, field: GradeField, to: string): boolean {
  if (isDibelsScored(piece)) return false;
  if (field === 'factor') return Number(to) !== getAssessmentWeight(piece);
  if (field === 'assigned') return termCrossed(classId, assignedOn(piece), to) !== null;
  if (to === categoryOn(piece)) return false;
  if (courseGradeMode(classId) !== 'proficiency') return true;
  return counts(classId, categoryOn(piece)) !== counts(classId, to);
}

const shareOf = (classId: ClassId, piece: Fields): string => {
  const info = fieldsOf(assessmentCategoryShare(classId, piece));
  return info['kind'] === 'share' ? textOf(formatShare(numberOf(info['share']) ?? 0, true)) : '';
};

function factorWords(classId: ClassId, who: string, one: Fields | null, to: string): string {
  const said = `${who} will count ${textOf(formatFactor(Number(to)))} as much as work at Factor 1×.`;
  const [was, now] = one ? [shareOf(classId, one), shareOf(classId, { ...one, weight: Number(to) })] : ['', ''];
  return was && now && was !== now ? `${said} Its share of its category goes from ${was} to ${now}.` : said;
}

function categoryWords(classId: ClassId, who: string, one: Fields | null, to: string): string {
  const nameOf = (id: string) =>
    id ? textOf(fieldsOf(getCategoryById(classId, id))['name']) || 'Untitled' : 'No Category';
  const said = one ? `${who} moves from ${nameOf(categoryOn(one))} to ${nameOf(to)}.` : `${who} move to ${nameOf(to)}.`;
  if (!counts(classId, to))
    return `${said} ${nameOf(to)} counts 0%, so ${one ? 'it' : 'they'} will count toward no grade.`;
  return one && !counts(classId, categoryOn(one)) ? `${said} It will start counting toward grades.` : said;
}

/** Null when no grade moves. `isMany`: ticked rows, asked about together. */
export function askChange(
  classId: ClassId,
  ids: readonly AssessmentId[],
  field: GradeField,
  to: string,
  isMany: boolean,
): GradeQuestion | null {
  const hit = piecesFor(classId, ids).filter(piece => moves(classId, piece, field, to));
  const [first] = hit;
  if (!first) return null;
  if (field === 'assigned')
    return askDates(
      classId,
      ids,
      Object.fromEntries(ids.map(id => [id, to])),
      isMany ? 'Set Date Assigned' : 'Change Date',
    );
  const one = hit.length === 1 && !isMany ? first : null;
  const words = field === 'factor' ? factorWords : categoryWords;
  return {
    title: TITLES[field],
    message: words(classId, one ? quoted(one) : countWords(hit.length), one, to) + TAIL,
    yes: `${isMany ? 'Set' : 'Change'} ${NAMES[field]}`,
  };
}

/** Before moving each piece's date assigned to its own new day. Names every one that moves across a term's end. */
export function askDates(
  classId: ClassId,
  ids: readonly AssessmentId[],
  to: Readonly<Record<string, string>>,
  yes: string,
): GradeQuestion | null {
  const hit = piecesFor(classId, ids).flatMap(piece => {
    const day = to[textOf(piece['id'])];
    const crossed = day === undefined || isDibelsScored(piece) ? null : termCrossed(classId, assignedOn(piece), day);
    return crossed
      ? [{ name: quoted(piece), where: `${crossed.isOut ? 'out of' : 'into'} ${crossed.name}’s grades` }]
      : [];
  });
  const [first] = hit;
  if (!first) return null;
  const names = hit.map(({ name }) => name);
  const last = names.pop();
  const who = names.length ? `${names.join(', ')} and ${last}` : last;
  const where = hit.every(each => each.where === first.where) ? first.where : 'across the end of a reporting term';
  return {
    title: TITLES.assigned,
    message: `${who} ${hit.length === 1 ? 'moves' : 'move'} ${where}.${TAIL}`,
    yes,
  };
}
