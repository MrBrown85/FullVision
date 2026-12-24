import type { UnsubmitAsk } from '../../../data-api/handIn.ts';
import { unsubmit } from '../../../data-api/handIn.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';

/** Unsubmit: it asks first, and then puts back the work it asked about. Put `question` on the page. */
export function useUnsubmit() {
  const { box: question, ask } = useQuestion();
  const press = async (cell: Cell, asked: UnsubmitAsk) => {
    const isYes = await ask({ ...asked, yes: LABELS.unsubmit, no: LABELS.keepIt });
    if (isYes) await unsubmit(cell);
  };
  const onUnsubmit = (cell: Cell, asked: UnsubmitAsk) => {
    press(cell, asked).catch(reportError);
  };
  return { question, onUnsubmit };
}
