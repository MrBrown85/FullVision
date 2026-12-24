import { Grader } from '../features/grader/web/Grader.tsx';
import type { GraderProps } from '../features/grader/web/useGrader.ts';
import { forWork, usePrintRubrics } from './usePrintRubrics.tsx';

const MARKED_LASTS = 10_000;

/** The Grader, and the print box over it. Closing the box comes back to the Grader, which says who was marked as printed. */
export function GraderOver(props: Omit<GraderProps, 'onPrint'>) {
  const { place, tell } = props;
  const { print, box } = usePrintRubrics(place.classId, null, () => undefined);
  return (
    <>
      <Grader
        {...props}
        onPrint={({ assessmentId, studentId }) =>
          print(forWork(assessmentId, studentId), (words, change) => tell({ words, lasts: MARKED_LASTS, change }))
        }
      />
      {box}
    </>
  );
}
