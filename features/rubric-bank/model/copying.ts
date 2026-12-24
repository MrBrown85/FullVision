// Copy to Class: how the rubric would come out in each of the teacher's other classes.
import { may } from '../../../data-api/access.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { planRubricCopy, readRubricCopies } from '../../../data-api/linkedRubrics.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import { counted } from './labels.ts';

export interface CopyChoice {
  readonly classId: ClassId;
  readonly name: string;
  readonly isSameCourse: boolean;
  /** It has a linked copy already. */
  readonly hasIt: boolean;
  /** What would come across, a line each. */
  readonly says: readonly string[];
}

function planLines(from: ClassId, rubric: WholeRubric, to: ClassId, className: string): readonly string[] {
  const { rows, matched, total, dropped, name, isRenamed } = planRubricCopy(from, rubric, to);
  const isMostlyLost = total > 0 && matched * 2 < total;
  const lost = `${dropped.join(', ')} ${dropped.length === 1 ? 'has' : 'have'} no match in ${className} and will be left off.`;
  return [
    `${counted(rows, 'criterion', 'criteria')}, ${total ? `${matched} of ${total} competencies matched` : 'no competencies'}`,
    ...(isMostlyLost ? ['This class teaches a different course; most competencies will be left off.'] : []),
    ...(!isMostlyLost && dropped.length ? [lost] : []),
    ...(isRenamed ? [`${className} already has a rubric with this name; the copy will be called ${name}.`] : []),
  ];
}

/** Each other class, the same course's first. The classes have loaded. */
export function copyChoices(classId: ClassId, rubric: WholeRubric): readonly CopyChoice[] {
  const copies = readRubricCopies(classId, rubric.id);
  return readOtherClasses(classId)
    .filter(({ id }) => may(id, 'edit'))
    .map(({ id, name, isSameCourse }) => {
      const hasIt = copies.some(copy => copy.classId === id);
      return { classId: id, name, isSameCourse, hasIt, says: hasIt ? [] : planLines(classId, rubric, id, name) };
    });
}

export const copyButton = (count: number): string =>
  count ? `Copy to ${count} ${count === 1 ? 'class' : 'classes'}` : 'Copy';

/** "Copied “Lab Report” to Block B, Block D." */
export const copiedWords = (name: string, classIds: readonly ClassId[]): string =>
  `Copied “${name}” to ${classIds.map(id => readClass(id)?.name ?? '').join(', ')}.`;
