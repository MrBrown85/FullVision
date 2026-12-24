import type { MadeQuestion } from '../../../../data-api/quizMade.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { useQuestion } from '../../../../ui/useQuestion.tsx';
import { LABELS } from '../../model/labels.ts';
import { canMove, closed, copied, isFull, moved, removeAsk, removed } from '../../model/making.ts';
import type { Made } from './useMaking.ts';

/** A question's ⋯, on its row and while it is open. What can't be done isn't there. */
export function QuestionMenu(props: Made & { readonly question: MadeQuestion; readonly number: number }) {
  const { maker, making, question, number } = props;
  const { on, assessmentId, update } = maker;
  const { key } = question;
  const { ask, box } = useQuestion();
  const shut = (change: (now: typeof making) => typeof making) => () =>
    update(now => change(closed(now, on, assessmentId)));
  const remove = async () => {
    const asks = removeAsk(making, key, on, assessmentId);
    if (!asks || (await ask(asks))) update(now => removed(now, key));
  };
  return (
    <>
      <ActionMenu
        label={`More for Question ${number}`}
        actions={[
          ...(isFull(making.quiz) ? [] : [{ name: LABELS.copy, onChoose: shut(now => copied(now, key)) }]),
          ...(canMove(making, key, -1) ? [{ name: LABELS.moveUp, onChoose: shut(now => moved(now, key, -1)) }] : []),
          ...(canMove(making, key, 1) ? [{ name: LABELS.moveDown, onChoose: shut(now => moved(now, key, 1)) }] : []),
          { name: SHARED.remove, isDanger: true, onChoose: () => void remove().catch(reportError) },
        ]}
      >
        <Icon name="more" />
      </ActionMenu>
      {box}
    </>
  );
}
