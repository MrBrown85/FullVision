// Whether a class has anything to report yet.
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { holdsGrades } from './standing.ts';

/** False for a class whose every grade is still a draft: a report shows only what has been returned. */
export const readHasGrades = kept((classId: ClassId): boolean => {
  const grades = classGrades(classId, null, holdsGrades(classId) ? 'returned' : 'all');
  return layer()
    .students.list(classId)
    .some(({ id }) =>
      grades?.work.some(piece => {
        const { score, levels, readings } = grades.mark(id, piece);
        return (score ?? 0) > 0 || levels.size > 0 || Object.keys(readings).length > 0;
      }),
    );
});
