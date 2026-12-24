import type { ClassId, RubricId } from '../../../data-api/ids.ts';
import { deleteRubric } from '../../../data-api/rubricDelete.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Answers, Box } from '../../../ui/Box.tsx';
import { readDeletion } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import css from './RubricBank.module.css';

/** Asks before a rubric goes, with every assessment that loses it. Cancel has the keyboard. */
export function DeleteBox(props: {
  readonly classId: ClassId;
  readonly rubricId: RubricId;
  readonly onClose: () => void;
}) {
  const { classId, rubricId, onClose } = props;
  const deletion = useDoor(() => readDeletion(classId, rubricId));
  if (!deletion) return null;
  return (
    <Box wide={520} title={deletion.title} onClose={onClose}>
      <p>{deletion.message}</p>
      {deletion.uses.length > 0 && (
        <ul className={css['losing']}>
          {deletion.uses.map(({ id, title, about }) => (
            <li key={id}>
              <b>{title}</b>
              <span className={css['about']}>{about}</span>
            </li>
          ))}
        </ul>
      )}
      {deletion.warning && <p className={css[deletion.losesScores ? 'danger' : 'about']}>{deletion.warning}</p>}
      {deletion.linked && <p className={css['about']}>{deletion.linked}</p>}
      <Answers
        yes={LABELS.deleteRubric}
        no={LABELS.cancel}
        isDanger
        first="no"
        onAnswer={isYes => {
          onClose();
          if (isYes) deleteRubric(classId, rubricId);
        }}
      />
    </Box>
  );
}
