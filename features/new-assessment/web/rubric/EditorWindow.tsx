import { useState } from 'react';
import type { ClassId } from '../../../../data-api/ids.ts';
import { isSame } from '../../../../data-api/same.ts';
import type { RubricRow, WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { readRowsScored } from '../../../../data-api/wholeRubric.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { Box } from '../../../../ui/Box.tsx';
import { CloseButton } from '../../../../ui/CloseButton.tsx';
import { useQuestion } from '../../../../ui/useQuestion.tsx';
import { LABELS } from '../../model/labels.ts';
import { discardRubric, pointsNote, STYLE_HINTS, withRow } from '../../model/rubricEdit.ts';
import { Tick } from '../Tick.tsx';
import { Editor } from './Editor.tsx';
import css from './EditorWindow.module.css';

/** The rubric editor in a window: for a rubric of the class's, or a copy of one. */
export function EditorWindow(props: {
  readonly classId: ClassId;
  readonly rubric: WholeRubric;
  /** A copy, or a new one, which closing would lose though nothing was typed in it. */
  readonly isNew: boolean;
  readonly onSave: (rubric: WholeRubric) => void;
  readonly onClose: () => void;
}) {
  const { classId, rubric: was, isNew, onClose } = props;
  const title = isNew ? LABELS.newRubric : LABELS.editRubric;
  const [rubric, setRubric] = useState(was);
  const scored = useDoor(() => readRowsScored(classId, was.id));
  const { box, ask } = useQuestion();
  const close = async () => {
    if ((isNew || !isSame(was, rubric)) && !(await ask(discardRubric(rubric)))) return;
    onClose();
  };
  const leave = () => void close().catch(reportError);
  return (
    <Box
      wide={1160}
      title={title}
      mustAnswer // Escape never throws away what was written
      head={
        <>
          <p className={css['hint']}>{STYLE_HINTS[rubric.style]}</p>
          <CloseButton label={LABELS.close} onClose={leave} />
        </>
      }
      onClose={leave}
    >
      <p role="status" className={css['note']}>
        {pointsNote(was, rubric, scored)}
      </p>
      <Editor
        classId={classId}
        label={title}
        rubric={rubric}
        onChange={setRubric}
        scored={scored}
        isAsked
        each={row => <EachDefault row={row} onPress={() => setRubric(withRow(rubric, row.id, toggled))} />}
        onSave={props.onSave}
        onCancel={leave}
      />
      {box}
    </Box>
  );
}

const toggled = (row: RubricRow): RubricRow => ({ ...row, isEach: !row.isEach });

/** The rubric's own setting. New pair or group work takes a copy of it, and work already made is never changed. */
const EachDefault = ({ row, onPress }: { readonly row: RubricRow; readonly onPress: () => void }) => (
  <div className={css['each']} title={LABELS.aboutEach}>
    <Tick
      icon="student"
      name={LABELS.gradeEach}
      label={`${LABELS.gradeEach}: ${row.name}`}
      isOn={row.isEach}
      onPress={onPress}
    />
  </div>
);
