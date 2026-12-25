import { useState } from 'react';
import type { AssessmentId, ClassId } from '../data-api/ids.ts';
import { readRubricId } from '../data-api/marking.ts';
import type { WholeRubric } from '../data-api/wholeRubric.ts';
import { readWholeRubric } from '../data-api/wholeRubric.ts';
import type { RubricTold } from '../features/rubric-bank/model/saving.ts';
import { EditRubric } from '../features/rubric-bank/web/EditRubric.tsx';
import { BankEditor } from './useRubricBank.tsx';

/** A piece of work's rubric in its editor, over the page. */
export function useEditRubric(classId: ClassId, tell: (told: RubricTold) => void) {
  const [edited, setEdited] = useState<WholeRubric | null>(null);
  return {
    open: (id: AssessmentId) => setEdited(readWholeRubric(classId, readRubricId(classId, id))),
    box: edited && (
      <EditRubric classId={classId} rubric={edited} Editor={BankEditor} tell={tell} onClose={() => setEdited(null)} />
    ),
  };
}
