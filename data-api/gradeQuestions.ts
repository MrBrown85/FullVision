// A change to an assessment that moves students' grades asks first (Colin, Nov 16 2026): a Factor always; a Category in a
// Letter or Both class, or into or out of one worth 0%; a Date Assigned that crosses the end of a term. A reading
// benchmark counts toward no grade and never asks.
import { formatFactor } from '../shared/constants.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, CategoryId, ClassId } from './ids.ts';
import { countsIn, gradedPiece, shareText, termCrossed } from './movesGrade.ts';
import { layer } from './parts.ts';

/** What to ask before a change. */
export interface GradeQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

/** The changes that can move a grade. */
export type GradeField = 'factor' | 'category' | 'assigned';

type Work = NonNullable<ReturnType<ReturnType<typeof layer>['work']['read']>>;

const TAIL = ' This changes students’ grades. You can undo it.';

const TITLES = {
  factor: 'Change the Factor?',
  category: 'Change the Category?',
  assigned: 'Change the Date Assigned?',
} as const;

const NAMES = { factor: 'Factor', category: 'Category', assigned: 'Date Assigned' } as const;

const quoted = ({ title }: Work): string => `“${title || 'Untitled'}”`;

/** "3 assessments" */
export const countWords = (count: number): string => `${count} ${count === 1 ? 'assessment' : 'assessments'}`;

/** Those of these that count toward grades at all. */
const graded = (classId: ClassId, ids: readonly AssessmentId[]): readonly Work[] =>
  ids.flatMap(id => layer().work.read(classId, id) ?? []).filter(({ scoring }) => scoring !== 'reading');

const categoryIn = (classId: ClassId, id: string) =>
  layer()
    .things.list(classId, 'category')
    .find(each => each.id === id);

function moves(classId: ClassId, work: Work, field: GradeField, to: string): boolean {
  if (field === 'factor') return Number(to) !== work.factor;
  if (field === 'assigned') return termCrossed(classId, work.assigned, to) !== null;
  if (to === (work.category ?? '')) return false;
  if (classGrades(classId)?.of.style !== 'proficiency') return true;
  return countsIn(classId, work.category) !== countsIn(classId, categoryIn(classId, to)?.id ?? null);
}

function factorWords(classId: ClassId, who: string, one: Work | null, to: string): string {
  const said = `${who} will count ${formatFactor(Number(to))} as much as work at Factor 1×.`;
  const at = one && gradedPiece(classId, one.id);
  if (!at) return said;
  const [was, now] = [shareText(at.of, at.piece), shareText(at.of, { ...at.piece, factor: Number(to) })];
  return was && now && was !== now ? `${said} Its share of its category goes from ${was} to ${now}.` : said;
}

function categoryWords(classId: ClassId, who: string, one: Work | null, to: string): string {
  const next = categoryIn(classId, to);
  const nameOf = (id: CategoryId | null) => (id ? categoryIn(classId, id)?.name || 'Untitled' : 'No Category');
  const name = nameOf(next?.id ?? null);
  const said = one ? `${who} moves from ${nameOf(one.category)} to ${name}.` : `${who} move to ${name}.`;
  if (!countsIn(classId, next?.id ?? null))
    return `${said} ${name} counts 0%, so ${one ? 'it' : 'they'} will count toward no grade.`;
  return one && !countsIn(classId, one.category) ? `${said} It will start counting toward grades.` : said;
}

/** Null when no grade moves. `isMany`: ticked rows, asked about together. */
export function askChange(
  classId: ClassId,
  ids: readonly AssessmentId[],
  field: GradeField,
  to: string,
  isMany: boolean,
): GradeQuestion | null {
  if (field === 'assigned') {
    const days = Object.fromEntries(ids.map(id => [id, to]));
    return askDates(classId, ids, days, isMany ? 'Set Date Assigned' : 'Change Date');
  }
  const hit = graded(classId, ids).filter(work => moves(classId, work, field, to));
  const [first] = hit;
  if (!first) return null;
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
  const hit = graded(classId, ids).flatMap(work => {
    const day = to[work.id];
    const crossed = day === undefined ? null : termCrossed(classId, work.assigned, day);
    const where = crossed && `${crossed.isOut ? 'out of' : 'into'} ${crossed.name}’s grades`;
    return where ? [{ name: quoted(work), where }] : [];
  });
  const [first] = hit;
  if (!first) return null;
  const names = hit.map(({ name }) => name);
  const last = names.pop();
  const who = names.length ? `${names.join(', ')} and ${last}` : last;
  const where = hit.every(each => each.where === first.where) ? first.where : 'across the end of a reporting term';
  return { title: TITLES.assigned, message: `${who} ${hit.length === 1 ? 'moves' : 'move'} ${where}.${TAIL}`, yes };
}
