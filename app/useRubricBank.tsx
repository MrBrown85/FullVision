import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId, RubricId } from '../data-api/ids.ts';
import { newRubric, withStyle } from '../features/new-assessment/model/rubricEdit.ts';
import { EditorWindow } from '../features/new-assessment/web/rubric/EditorWindow.tsx';
import type { RubricTold } from '../features/rubric-bank/model/saving.ts';
import type { BankLeads } from '../features/rubric-bank/web/RubricBank.tsx';
import { RubricBank } from '../features/rubric-bank/web/RubricBank.tsx';
import type { PrintAsked } from '../features/rubric-print/model/choices.ts';
import { NEW_ASSESSMENT_PAGE } from './pages.ts';
import { usePrintRubrics } from './usePrintRubrics.tsx';

type Tell = (told: RubricTold) => void;

export const BankEditor: BankLeads['Editor'] = props => <EditorWindow {...props} isAskedLater />;

/** The Rubric Bank over the Assignments page, with its editor and its print box. */
export function useRubricBank(
  classId: ClassId,
  leads: { readonly go: (href: string) => void; readonly openWork: (id: AssessmentId) => void },
): { readonly open: (tell: Tell) => void; readonly box: ReactNode } {
  const [told, setTold] = useState<{ readonly tell: Tell } | null>(null);
  const [printed, setPrinted] = useState<{ readonly from: ClassId; readonly rubricId: RubricId } | null>(null);
  const bank: BankLeads = {
    Editor: BankEditor,
    print: (from, rubricId) => setPrinted({ from, rubricId }),
    openWork: leads.openWork,
    useInNew: rubric =>
      leads.go(`${NEW_ASSESSMENT_PAGE}?${new URLSearchParams({ course: classId, rubric }).toString()}`),
    blank: style => withStyle(newRubric(), style),
  };
  const box = (
    <>
      {told && <RubricBank classId={classId} leads={bank} tell={told.tell} onClose={() => setTold(null)} />}
      {told && printed && (
        <Printed
          key={printed.rubricId}
          {...printed}
          isOther={printed.from !== classId}
          tell={told.tell}
          onClose={() => setPrinted(null)}
        />
      )}
    </>
  );
  return { open: tell => setTold({ tell }), box };
}

/** The print box over the Bank. Another class's rubric prints blank only. */
function Printed(props: {
  readonly from: ClassId;
  readonly rubricId: RubricId;
  readonly isOther: boolean;
  readonly tell: Tell;
  readonly onClose: () => void;
}) {
  const { from, rubricId, isOther, tell } = props;
  const asked: PrintAsked = {
    assessmentId: null,
    rubricId,
    studentId: null,
    isBlank: isOther,
    onlyBlank: isOther,
  };
  return usePrintRubrics(from, asked, (words, change) => tell({ words, change }), props.onClose).box;
}
