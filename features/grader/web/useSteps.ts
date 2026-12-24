import { useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { GraderPlace, GraderStep } from '../model/queue.ts';
import { pieceBeside } from '../model/show.ts';

/** ‹ and ›: to another student, and in a run through the Inbox into the next stack, or to All Caught Up at its end. */
export function useSteps(props: {
  readonly place: GraderPlace;
  readonly leave: () => void;
  readonly open: (to: StudentId) => void;
  readonly openPiece: (place: GraderPlace) => void;
}) {
  const { place, leave, open, openPiece } = props;
  const [isFinished, setFinished] = useState(false);
  return {
    /** The run is through: All Caught Up. */
    isFinished,
    /** Back to its last student. */
    goOn: () => setFinished(false),
    goStep: ({ studentId, piece, isFinish }: GraderStep) => {
      leave();
      if (isFinish) return setFinished(true);
      const beside = piece && [pieceBeside(place, 1), pieceBeside(place, -1)].find(to => to?.assessmentId === piece);
      if (beside) openPiece(beside);
      else if (studentId) open(studentId);
    },
  };
}
