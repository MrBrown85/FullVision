import type { ClassId } from '../../../data-api/ids.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import type { RubricTold } from '../model/saving.ts';
import type { BankLeads } from './RubricBank.tsx';
import { useSaving } from './useSaving.tsx';

/** One of the class's rubrics in its editor, over another page. Saving asks what the Rubric Bank asks. */
export function EditRubric(props: {
  readonly classId: ClassId;
  readonly rubric: WholeRubric;
  readonly Editor: BankLeads['Editor'];
  readonly tell: (told: RubricTold) => void;
  readonly onClose: () => void;
}) {
  const { classId, rubric, Editor, onClose } = props;
  const saving = useSaving(classId, props.tell);
  const save = async (now: WholeRubric) => {
    if (await saving.save(rubric, now)) onClose();
  };
  return (
    <>
      <Editor
        classId={classId}
        rubric={rubric}
        isNew={false}
        onSave={now => void save(now).catch(reportError)}
        onClose={onClose}
      />
      {saving.box}
    </>
  );
}
