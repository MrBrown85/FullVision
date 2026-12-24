import { useState } from 'react';
import type { ClassId } from '../../../../data-api/ids.ts';
import { isSame } from '../../../../data-api/same.ts';
import type { RubricRow, WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { readRowsScored, readStudentsScored } from '../../../../data-api/wholeRubric.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { Box } from '../../../../ui/Box.tsx';
import { CloseButton } from '../../../../ui/CloseButton.tsx';
import { useQuestion } from '../../../../ui/useQuestion.tsx';
import { LABELS } from '../../model/labels.ts';
import {
  canTakeBack,
  discardRubric,
  movesPast,
  pointsNote,
  rubricMoves,
  STYLE_HINTS,
  withRow,
} from '../../model/rubricEdit.ts';
import { Tick } from '../Tick.tsx';
import { Editor } from './Editor.tsx';
import css from './EditorWindow.module.css';

interface Props {
  readonly classId: ClassId;
  readonly rubric: WholeRubric;
  /** A copy, or a new one, which closing would lose though nothing was typed in it. */
  readonly isNew: boolean;
  /** `canUndo`: it can be put back, with the scores it had. */
  readonly onSave: (rubric: WholeRubric, movesGrades: boolean, canUndo: boolean) => void;
  readonly onClose: () => void;
  /** The Rubric Bank asks about grades itself, with its other questions. */
  readonly isAskedLater?: boolean;
}

function useWindow(props: Props) {
  const { classId, rubric: was, isNew, onClose } = props;
  const [rubric, setRubric] = useState(was);
  const scored = useDoor(() => readRowsScored(classId, was.id));
  const students = useDoor(() => readStudentsScored(classId, was.id));
  const { box, ask } = useQuestion();
  const close = async () => {
    if ((isNew || !isSame(was, rubric)) && !(await ask(discardRubric(rubric)))) return;
    onClose();
  };
  const save = async (now: WholeRubric) => {
    const canUndo = canTakeBack(was, now, scored);
    const isMoved = movesPast(was, now, students);
    if (isMoved && !props.isAskedLater && !(await ask(rubricMoves(was, students, canUndo)))) return;
    props.onSave(now, isMoved, canUndo);
  };
  return { rubric, setRubric, scored, box, leave: () => void close().catch(reportError), save };
}

/** The rubric editor in a window: for a rubric of the class's, or a copy of one. */
export function EditorWindow(props: Props) {
  const { classId, rubric: was, isNew } = props;
  const title = isNew ? LABELS.newRubric : LABELS.editRubric;
  const { rubric, setRubric, scored, box, leave, save } = useWindow(props);
  return (
    <Box
      wide={1160}
      title={title}
      keepsOnEscape // it never throws away what was written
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
        onSave={now => void save(now).catch(reportError)}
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
