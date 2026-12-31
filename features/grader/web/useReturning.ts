import { useState } from 'react';
import type { Cell } from '../../../data-api/marks.ts';
import { takeBackRevision } from '../../../data-api/revisions.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { GraderTold } from '../model/act.ts';
import { cellNow, told } from '../model/act.ts';
import type { GraderPlace, GraderStep } from '../model/queue.ts';
import type { ReturnAction } from '../model/returning.ts';
import { returnAgreed, returnChose } from '../model/returning.ts';
import { askUnhurried } from './askUnhurried.ts';

/** Return for Revision, open for this grade. */
export interface Revising {
  readonly cell: Cell;
  readonly whatToFix: string;
}

/** Return, Return & Next, Return N Graded, Take Back and Return for Revision. Put `question` on the page: some ask first.
    `revising`: the page shows its box. */
export function useReturning(props: {
  readonly place: GraderPlace;
  readonly leave: () => void;
  readonly goStep: (to: GraderStep) => void;
  readonly tell: (told: GraderTold | null) => void;
}) {
  const { place, leave, goStep, tell } = props;
  const { box: question, ask } = useQuestion();
  const [revising, setRevising] = useState<Revising | null>(null);
  const revise = (whatToFix = '') => {
    leave();
    const cell = cellNow(place);
    if (cell) setRevising({ cell, whatToFix });
  };
  const press = async (action: ReturnAction) => {
    if (action === 'revise') return revise();
    leave();
    const cell = cellNow(place);
    if (action === 'takeBackRevision') return cell ? tell(told(await takeBackRevision(cell))) : undefined;
    let done = returnChose(place, action);
    if (done.question && (await askUnhurried(ask, done.question))) done = returnAgreed(place, action);
    if (done.told) tell(done.told);
    if (done.opens) goStep(done.opens);
    return undefined;
  };
  const onReturn = (action: ReturnAction) => {
    press(action).catch(reportError);
  };
  return { question, onReturn, revising, revise, stopRevising: () => setRevising(null) };
}
