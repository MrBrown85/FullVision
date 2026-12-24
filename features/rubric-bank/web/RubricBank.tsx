import type { ComponentType } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId, RubricId } from '../../../data-api/ids.ts';
import { readWholeRubric } from '../../../data-api/wholeRubric.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import type { RubricTold } from '../model/saving.ts';
import { Bank } from './Bank.tsx';
import { useSaving } from './useSaving.tsx';

/** Where the Bank leads. The app says. */
export interface BankLeads {
  /** The rubric's own editor, in a window. */
  readonly Editor: ComponentType<{
    readonly classId: ClassId;
    readonly rubric: WholeRubric;
    readonly isNew: boolean;
    readonly onSave: (rubric: WholeRubric) => void;
    readonly onClose: () => void;
  }>;
  /** Of another class, only a blank one. */
  readonly print: (from: ClassId, rubricId: RubricId) => void;
  readonly openWork: (id: AssessmentId) => void;
  readonly useInNew: (rubricId: RubricId) => void;
  /** A new rubric to write: standard, advanced or single_point. */
  readonly blank: (style: WholeRubric['style']) => WholeRubric;
}

export interface BankProps {
  readonly classId: ClassId;
  readonly leads: BankLeads;
  readonly tell: (told: RubricTold) => void;
  readonly onClose: () => void;
}

/** The class's rubrics to look through, and the editor for one of them. */
export function RubricBank(props: BankProps) {
  const { classId, leads, tell, onClose } = props;
  const { Editor } = leads;
  const [editing, setEditing] = useState<{ readonly rubric: WholeRubric; readonly isNew: boolean } | null>(null);
  const saving = useSaving(classId, tell);
  const edit = (id: RubricId) => {
    const rubric = readWholeRubric(classId, id);
    if (rubric) setEditing({ rubric, isNew: false });
  };
  const save = async ({ rubric: was, isNew }: NonNullable<typeof editing>, now: WholeRubric) => {
    if (await saving.save(isNew ? null : was, now)) onClose();
  };
  return (
    <>
      {editing ? (
        <Editor
          classId={classId}
          rubric={editing.rubric}
          isNew={editing.isNew}
          onSave={now => void save(editing, now).catch(reportError)}
          onClose={onClose}
        />
      ) : (
        <Bank {...props} saving={saving} onEdit={edit} onNew={rubric => setEditing({ rubric, isNew: true })} />
      )}
      {saving.box}
    </>
  );
}
