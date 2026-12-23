import type { StudentId } from '../../../data-api/ids.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { GraderTold } from '../model/act.ts';
import type { GraderPlace } from '../model/queue.ts';
import type { ReturnAction } from '../model/returning.ts';
import { returnAgreed, returnChose } from '../model/returning.ts';

/** Return, Return & Next, Return N Graded and Take Back. Put `question` on the page: some ask first. */
export function useReturning(props: {
  readonly place: GraderPlace;
  readonly leave: () => void;
  readonly open: (to: StudentId) => void;
  readonly tell: (told: GraderTold) => void;
}) {
  const { place, leave, open, tell } = props;
  const { box: question, ask } = useQuestion();
  const press = async (action: ReturnAction) => {
    leave();
    let done = returnChose(place, action);
    if (done.question && (await ask(done.question))) done = returnAgreed(place, action);
    if (done.told) tell(done.told);
    if (done.opens) open(done.opens);
  };
  const onReturn = (action: ReturnAction) => {
    press(action).catch(reportError);
  };
  return { question, onReturn };
}
