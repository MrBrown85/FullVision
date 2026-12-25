import type { MadeQuestion } from '../../../../data-api/quizMade.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { useQuestion } from '../../../../ui/useQuestion.tsx';
import { LABELS } from '../../model/labels.ts';
import { canMove, closed, copied, isFull, moved, removeAsk, removed } from '../../model/making.ts';
import { FIRST_ROW, focusSoon, itemPlace, morePlace, UNDO_PLACE } from './focusSoon.ts';
import type { Made } from './useMaking.ts';

/** A question's ⋯, on its row and while it is open. What can't be done now is off. */
export function QuestionMenu(props: Made & { readonly question: MadeQuestion; readonly number: number }) {
  const { maker, making, question, number } = props;
  const { on, assessmentId, update } = maker;
  const { key } = question;
  const { ask, box } = useQuestion();
  const copy = () => {
    update(now => copied(closed(now, on, assessmentId), key));
    focusSoon(`${itemPlace(key)} + [data-glide] ${FIRST_ROW}`);
  };
  const move = (by: 1 | -1) => () => {
    update(now => moved(closed(now, on, assessmentId), key, by));
    focusSoon(morePlace(key));
  };
  const remove = async () => {
    const asks = removeAsk(making, key, on, assessmentId);
    if (asks && !(await ask(asks))) return;
    update(now => removed(now, key));
    focusSoon(UNDO_PLACE);
  };
  return (
    <>
      <ActionMenu
        label={`More for Question ${number}`}
        actions={[
          { name: LABELS.copy, icon: 'copy', isOff: isFull(making.quiz), onChoose: copy },
          { name: LABELS.moveUp, icon: 'arrowUp', isOff: !canMove(making, key, -1), onChoose: move(-1) },
          { name: LABELS.moveDown, icon: 'arrowDown', isOff: !canMove(making, key, 1), onChoose: move(1) },
          { name: SHARED.remove, icon: 'trash', isDanger: true, onChoose: () => void remove().catch(reportError) },
        ]}
      />
      {box}
    </>
  );
}
