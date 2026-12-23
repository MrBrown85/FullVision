import type { MouseEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { onChange } from '../../../data-api/changes.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { AssessmentDraft, Stop } from '../model/draft.ts';
import { discardMessage, draftCreated, firstDraft, isFilledIn, stopOf, withMoved } from '../model/draft.ts';
import { LABELS } from '../model/labels.ts';

/** Asks before what was typed is lost, wherever the teacher is going. */
function useDiscard(draft: AssessmentDraft, isTyped: boolean) {
  const { box, ask } = useQuestion();
  const isMade = useRef(false);
  const mayLeave = async () =>
    !isTyped ||
    isMade.current ||
    ask({
      title: LABELS.discardTitle,
      message: discardMessage(draft),
      yes: LABELS.discard,
      no: LABELS.keepEditing,
      isDanger: true,
    });
  /** A press on a link out of the new FullVision. */
  const leaveBy = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const { href } = event.currentTarget;
    mayLeave()
      .then(isLeaving => isLeaving && location.assign(href))
      .catch(reportError);
  };
  /** Makes it once, and answers whether it did. Then there is nothing left to lose. */
  const once = (make: () => boolean) => !isMade.current && (isMade.current = make());
  return { box, once, mayLeave, leaveBy };
}

/** A new assessment being filled in, for the class it was opened on. The page asks `mayLeave` before it goes anywhere
    else. */
export function useNewAssessment(classId: ClassId, linked: readonly CompetencyId[]) {
  const [first] = useState(() => firstDraft(classId, linked));
  const [draft, setDraft] = useState(first);
  const [stopped, setStopped] = useState<Stop | null>(null);
  const isTyped = isFilledIn(draft, first);
  const { once, ...discard } = useDiscard(draft, isTyped);
  useUnsaved(`new assessment|${classId}`, isTyped);
  useEffect(() => onChange(({ moved }) => moved.length && setDraft(now => withMoved(now, moved))), []);
  return {
    classId,
    draft,
    ...discard,
    /** What stopped Create, on the part of the form it is about, until that is put right. */
    problemAt: (at: Stop['at']) => (stopped?.at === at ? stopped.words : undefined),
    change: (change: Partial<AssessmentDraft>) => {
      const next = { ...draft, ...change };
      setDraft(next);
      if (stopped && stopOf(classId, next)?.at !== stopped.at) setStopped(null);
    },
    /** Whether it was created. A second press while the page is going makes nothing. */
    create: () =>
      once(() => {
        const stop = draftCreated(classId, draft);
        setStopped(stop);
        if (stop) document.querySelector<HTMLElement>(`[data-part=${stop.at}] :is(input, select, button)`)?.focus();
        return !stop;
      }),
  };
}

export type Form = ReturnType<typeof useNewAssessment>;
