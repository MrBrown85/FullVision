import type { RowCell } from '../../../data-api/typed.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import type { useCleared } from './useCleared.ts';

/** "Score cleared for Mateo Cruz", with its Undo. */
export function ClearedMessage(props: {
  readonly cleared: ReturnType<typeof useCleared>;
  /** Shows the teacher the score that came back. */
  readonly onBack: (cell: RowCell) => void;
}) {
  const { cleared, tell, undo } = props.cleared;
  if (!cleared) return null;
  const { cell, studentName } = cleared;
  return (
    <UndoMessage
      key={[cell.studentId, cell.assessmentId, cell.rowId].join(' ')}
      words={`Score cleared for ${studentName}`}
      onUndo={() => {
        const back = undo();
        if (back) props.onBack(back);
      }}
      onGone={() => tell(null)}
    />
  );
}
