// What the assessment form fills in, as the new layer keeps it, and back. A piece passed about here is the layer's own.
import type { NewAssessment, NewScoring, WorkTogether } from '../data-api/assessmentFields.ts';
import { ALONE, mayShowFactored } from '../data-api/assessmentFields.ts';
import type { Fields as Opaque } from '../data-api/check.ts';
import { isSame } from '../data-api/same.ts';
import type { Json } from '../layer/change.ts';
import type { Fields } from '../layer/fields.ts';
import { fieldsFrom } from '../layer/things.ts';
import { assessmentTypeKey } from '../shared/constants.ts';
import { readChoosable } from './choosable.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export { ALONE, FIRST_KIND, mayShowFactored } from '../data-api/assessmentFields.ts';
export type { NewAssessment, NewScoring, Way, WorkChoices, WorkTogether } from '../data-api/assessmentFields.ts';

type Piece = Fields<'assessment'>;

/** A piece a page has passed about, read again as the layer's own. */
export const pieceFrom = (piece: Opaque): Piece =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each field's own reader looks at what it is given
  fieldsFrom('assessment', field => piece[field] as Json | undefined);

const SCORED = {
  rubric: 'levels',
  competencies: 'levels',
  points: 'points',
  complete: 'complete',
  dibels: 'reading',
} as const;
const WAYS = { individual: 'alone', pair: 'pair', group: 'group' } as const;
const NAMED = { alone: 'individual', pair: 'pair', group: 'group' } as const;

const inUse = (groups: readonly (readonly StudentId[])[]) => groups.filter(({ length }) => length > 0);

function togetherAs({ way, leftOut, pairs, groups, groupCount }: WorkTogether) {
  return {
    way: WAYS[way],
    leftOut,
    groups: way === 'individual' ? [] : inUse(way === 'pair' ? pairs : groups),
    groupCount: way === 'group' ? groupCount : null,
  };
}

/** The fields the form fills in, as they are kept: every one of them. */
export function storedFrom(classId: ClassId, work: NewAssessment): Opaque {
  const { scoring } = work;
  return {
    title: work.title.trim(),
    description: work.description.trim(),
    assigned: work.assigned || layer().today(classId),
    due: work.due || null,
    // In their folders' order.
    competencies: readChoosable(classId).flatMap(({ id }) => (work.competencyIds.includes(id) ? id : [])),
    kind: work.kind,
    category: work.categoryId,
    unit: work.moduleId,
    scoring: SCORED[scoring],
    outOf: scoring === 'points' ? work.outOf : null,
    rubric: scoring === 'rubric' ? work.rubricId : null,
    core: work.core,
    factor: work.factor,
    showsFactored: work.showsFactored && mayShowFactored(work),
    ...togetherAs(work.together),
  } satisfies Partial<Piece>;
}

/** How the form names a piece's scoring. One whose rubric is gone is scored on its competencies, as its card says. */
export function formScoring(classId: ClassId, piece: Opaque): NewScoring {
  const { scoring, rubric } = pieceFrom(piece);
  if (scoring === 'points' || scoring === 'complete') return scoring;
  if (scoring === 'reading') return 'dibels';
  return rubric && layer().things.read(classId, 'rubric', rubric) ? 'rubric' : 'competencies';
}

function togetherOf({ way, leftOut, groups, groupCount }: Piece): WorkTogether {
  const count = groupCount || ALONE.groupCount;
  // An emptied group isn't kept: the count is.
  const lost = groups.length ? Math.max(0, count - groups.length) : 0;
  return {
    way: NAMED[way],
    leftOut,
    pairs: way === 'pair' ? groups : [],
    groups: way === 'group' ? [...groups, ...Array.from({ length: lost }, () => [])] : [],
    groupCount: count,
  };
}

/** A piece as the form shows it, wherever in the class it is: a Draft too. Null when it is gone. */
export function readWork(classId: ClassId, id: AssessmentId): NewAssessment | null {
  const piece = layer().work.read(classId, id);
  if (!piece) return null;
  return {
    id,
    title: piece.title,
    description: piece.description,
    categoryId: piece.category,
    moduleId: piece.unit,
    assigned: piece.assigned,
    due: piece.due ?? '',
    scoring: formScoring(classId, { ...piece }),
    outOf: piece.outOf,
    rubricId: piece.rubric,
    competencyIds: readChoosable(classId).flatMap(({ id: one }) => (piece.competencies.includes(one) ? one : [])),
    kind: assessmentTypeKey(piece.kind),
    core: piece.core,
    factor: piece.factor,
    showsFactored: piece.showsFactored,
    together: togetherOf(piece),
  };
}

/** One piece as the layer keeps it, a Draft too. */
export function storedPiece(classId: ClassId, id: AssessmentId): Opaque | null {
  const piece = layer().work.read(classId, id);
  return piece && { ...piece };
}

/** What is in one piece and not the other, as it is in the second. */
export function changedIn(before: Opaque, after: Opaque): Partial<Piece> {
  const [was, next] = [pieceFrom(before), pieceFrom(after)];
  return Object.fromEntries(
    Object.entries(next).filter(([field, value]) => !isSame(Reflect.get(was, field) as unknown, value)),
  );
}

/** Puts these fields in place of the ones it has: only those that differ are sent. */
export function writePiece(classId: ClassId, id: AssessmentId, fields: Opaque): void {
  const now = storedPiece(classId, id);
  const puts = now ? changedIn(now, fields) : {};
  if (Object.keys(puts).length) layer().work.set(classId, id, puts);
}
