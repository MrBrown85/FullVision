// The same work in the other classes it was copied to.
import type { WorkCopy } from '../../../data-api/copies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { ClassFigure } from '../../../data-api/results.ts';
import { LABELS } from './labels.ts';

/** A class's average on the work, for the Mac. */
export interface ClassLine {
  readonly classId: ClassId;
  readonly name: string;
  readonly isThis: boolean;
  readonly text: string;
  readonly fill: number;
}

/** This class first. None unless it has an average, and another does. */
export function classLines(
  own: WorkCopy,
  copies: readonly WorkCopy[],
  figureOf: (copy: WorkCopy) => ClassFigure,
): readonly ClassLine[] {
  const lines = [own, ...copies].flatMap(copy => {
    const { text, fill } = figureOf(copy);
    const isThis = copy === own;
    return text
      ? [{ classId: copy.classId, name: isThis ? LABELS.thisClass : copy.className, isThis, text, fill }]
      : [];
  });
  return lines.length > 1 && lines[0]?.isThis ? lines : [];
}
