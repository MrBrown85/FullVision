// An assessment's dates and its Late Work: read, moved, and put back exactly.
import { settled } from '../data-api/workRules.ts';
import type { Edit } from '../layer/change.ts';
import { editsOf } from '../layer/things.ts';
import { may } from './access.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { keepPress } from './pressed.ts';

export { dayMoved, settled } from '../data-api/workRules.ts';

/** What students may send after the due date. keep: yes, marked late. term: until the end of the term that holds the due
 * date. until: until a day. stop: no. */
export type LateWork = 'keep' | 'term' | 'until' | 'stop';

/** Days as YYYY-MM-DD, '' for none. */
export interface WorkDates {
  readonly assigned: string;
  readonly due: string;
  readonly late: LateWork;
  /** The last day, for `until`. */
  readonly until: string;
}

/** Where each piece goes. */
export type DatesTo = Readonly<Record<AssessmentId, WorkDates>>;

/** As stored. A last day before the due date is none, as the server has it. */
export function storedDates(classId: ClassId, id: AssessmentId): WorkDates | null {
  const work = layer().work.read(classId, id);
  if (!work) return null;
  const { assigned, afterDue: late } = work;
  return settled({ assigned, due: work.due ?? '', late, until: (late === 'until' && work.acceptUntil) || '' });
}

/** The edits that move them. Whatever has these dates already has none. */
export const dateEdits = (classId: ClassId, to: DatesTo): readonly Edit[] =>
  layer()
    .work.list(classId)
    .flatMap(({ id }) => {
      const [was, next] = [storedDates(classId, id), to[id] && settled(to[id])];
      if (!was || !next) return [];
      const isLateMoved = next.late !== was.late || next.until !== was.until;
      return editsOf('assessment', id, {
        ...(next.assigned !== was.assigned && { assigned: next.assigned }),
        ...(next.due !== was.due && { due: next.due || null }),
        ...(isLateMoved && { afterDue: next.late, acceptUntil: next.until || null }),
      });
    });

/** Moves them, and answers with the change that puts each back. One changed since, here or elsewhere, is left alone. */
export function moveDates(classId: ClassId, to: DatesTo): ChangeId | null {
  const edits = may(classId, 'edit') ? dateEdits(classId, to) : [];
  return edits.length ? keepPress({ classId, cell: null, isApart: true }, [layer().changes.add(classId, edits)]) : null;
}
