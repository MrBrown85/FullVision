// Suggested for Your Bank: the sentences offered from each approved comment of a report, what the teacher answered to each,
// and whether they are done. It is the teacher's own, on every device. A student's offer is kept by itself, so two comments
// approved on two devices both stay.
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import type { Json } from '../layer/change.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

const offerKey = (student: string, termId: string): string => `gb-bank-offer-${student}-${termId}`;
const sheetKey = (classId: ClassId, termId: string): string => `gb-bank-suggest-${classId}-${termId}`;
const read = (key: string) => fieldsOf(layer().own?.choice(key));
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it is plain data, and goes back as it came
const keep = (key: string, put: object): void => void layer().own?.choose(key, JSON.parse(JSON.stringify(put)) as Json);

export function readSheet(classId: ClassId, termId: string): CpState {
  const offers = layer()
    .students.list(classId)
    .flatMap(({ id }) => {
      const { name, items, answers } = read(offerKey(id, termId));
      return Array.isArray(items) ? [{ id, name: textOf(name), items: listOf(items), answers: fieldsOf(answers) }] : [];
    });
  const { status, isDone } = read(sheetKey(classId, termId));
  return {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the engine's own, handed back as they were kept
    by: Object.fromEntries(offers.map(({ id, name, items }) => [id, { name, items: items as CpSuggestion[] }])),
    decided: Object.fromEntries(
      offers.flatMap(({ id, answers }) =>
        Object.entries(answers).map(([at, answer]) => [`${id}:${at}`, textOf(answer)]),
      ),
    ),
    status: textOf(status),
    done: isDone === true,
  };
}

export const keepOffer = (student: string, termId: string, name: string, items: readonly CpSuggestion[]): void =>
  keep(offerKey(student, termId), { ...read(offerKey(student, termId)), name, items });

/** `key`: "student:item". */
export function keepAnswer(termId: string, key: string, answer: 'kept' | 'skipped'): void {
  const at = key.lastIndexOf(':');
  const offer = offerKey(key.slice(0, at), termId);
  const had = read(offer);
  keep(offer, { ...had, answers: { ...fieldsOf(had['answers']), [key.slice(at + 1)]: answer } });
}

/** Done stays done. */
export function keepStatus(classId: ClassId, termId: string, status: 'later' | 'done'): void {
  const { isDone } = read(sheetKey(classId, termId));
  keep(sheetKey(classId, termId), { status, isDone: isDone === true || status === 'done' });
}
