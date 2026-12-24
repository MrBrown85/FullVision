import { useState } from 'react';
import type { AssessmentId, ChangeId, ClassId } from '../data-api/ids.ts';
import { canPrint } from '../data-api/printable.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { PrintAsked } from '../features/rubric-print/model/choices.ts';
import { PrintRubrics } from '../features/rubric-print/web/PrintRubrics.tsx';

type OnPrinted = (words: string, change: ChangeId) => void;

/** What the box opens on for one piece of work: everyone, or one student. */
export const forWork = (assessmentId: AssessmentId, studentId: PrintAsked['studentId'] = null): PrintAsked => ({
  assessmentId,
  rubricId: null,
  studentId,
  isBlank: false,
  onlyBlank: false,
});

/** Print Rubrics and Print Scores over a page. It waits for the class's drafts and returned grades: until they load, what
    would print isn't known. `first` is open as the page opens. */
export function usePrintRubrics(classId: ClassId, first: PrintAsked | null, onFirst: OnPrinted, onClosed?: () => void) {
  const [open, setOpen] = useState(first && { asked: first, onPrinted: onFirst });
  const isReady = useDoor(() => open !== null && canPrint(classId));
  const close = () => {
    setOpen(null);
    onClosed?.();
  };
  return {
    print: (asked: PrintAsked, onPrinted: OnPrinted) => setOpen({ asked, onPrinted }),
    box: open && isReady && <PrintRubrics classId={classId} {...open} onClose={close} />,
  };
}
