import { useState } from 'react';
import { readRubricId } from '../data-api/marking.ts';
import { readWholeRubric } from '../data-api/wholeRubric.ts';
import type { WholeRubric } from '../data-api/wholeRubric.ts';
import { Grader } from '../features/grader/web/Grader.tsx';
import type { GraderProps } from '../features/grader/web/useGrader.ts';
import { EditRubric } from '../features/rubric-bank/web/EditRubric.tsx';
import { forWork, usePrintRubrics } from './usePrintRubrics.tsx';
import { BankEditor } from './useRubricBank.tsx';

const MARKED_LASTS = 10_000;

/** The Grader, and over it the print box or the rubric's editor. Closing either comes back to the Grader, which says who
    was marked as printed. */
export function GraderOver(props: Omit<GraderProps, 'onPrint' | 'onEditRubric'>) {
  const { place, tell } = props;
  const { classId } = place;
  const { print, box } = usePrintRubrics(classId, null, () => undefined);
  const [edited, setEdited] = useState<WholeRubric | null>(null);
  return (
    <>
      <Grader
        {...props}
        onPrint={({ assessmentId, studentId }) =>
          print(forWork(assessmentId, studentId), (words, change) => tell({ words, lasts: MARKED_LASTS, change }))
        }
        onEditRubric={({ assessmentId }) => setEdited(readWholeRubric(classId, readRubricId(classId, assessmentId)))}
      />
      {box}
      {edited && (
        <EditRubric
          classId={classId}
          rubric={edited}
          Editor={BankEditor}
          tell={({ words, change }) => tell({ words, lasts: MARKED_LASTS, change })}
          onClose={() => setEdited(null)}
        />
      )}
    </>
  );
}
