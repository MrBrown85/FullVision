import { useEffect, useRef, useState } from 'react';
import { may } from '../../../data-api/access.ts';
import { onChange } from '../../../data-api/changes.ts';
import { readClassProblem } from '../../../data-api/classes.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { AssessmentDraft, Stop } from '../model/draft.ts';
import { discardMessage, draftCreated, isFilledIn, stopOf } from '../model/draft.ts';
import { openForm, withDraft, withNews } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';

/** A new assessment being filled in, for the class it was opened on. The page asks `mayLeave` before it goes anywhere
    else. */
export function useNewAssessment(openedOn: ClassId, linked: readonly CompetencyId[]) {
  const [form, setForm] = useState(() => openForm(openedOn, linked));
  const [stopped, setStopped] = useState<Stop | null>(null);
  const isMade = useRef(false);
  const { box, ask } = useQuestion();
  const { classId, draft, gone } = form;
  const isTyped = isFilledIn(draft, form.first);
  const shut = useDoor(() => (may(classId, 'edit') ? readClassProblem(classId) : LABELS.notAllowed));
  useUnsaved(`new assessment|${classId}`, isTyped);
  useEffect(() => onChange(({ data, moved }) => data && setForm(now => withNews(now, moved))), []);
  return {
    classId,
    draft,
    gone,
    /** Why nothing can be added to this class, '' when it can. Typed words stay, and Create says it. */
    shut: isTyped ? '' : shut,
    box,
    /** Asks before what was typed is lost, wherever the teacher is going. Once it is made there is nothing to lose. */
    mayLeave: async () =>
      !isTyped ||
      isMade.current ||
      ask({
        title: LABELS.discardTitle,
        message: discardMessage(draft),
        yes: LABELS.discard,
        no: LABELS.keepEditing,
        isDanger: true,
      }),
    /** What stopped Create, on the part of the form it is about, until that is put right. */
    problemAt: (at: Stop['at']) => (stopped?.at === at ? stopped.words : undefined),
    change: (change: Partial<AssessmentDraft>) => {
      const next = withDraft(form, { ...draft, ...change });
      setForm(next);
      if (stopped && stopOf(classId, next.draft)?.at !== stopped.at) setStopped(null);
    },
    /** Whether it was created. A second press while the page is going makes nothing. */
    create: () => {
      if (isMade.current) return false;
      const stop = draftCreated(classId, draft);
      setStopped(stop);
      if (stop) document.querySelector<HTMLElement>(`[data-part=${stop.at}] :is(input, select, button)`)?.focus();
      isMade.current = !stop;
      return isMade.current;
    },
  };
}

export type Form = ReturnType<typeof useNewAssessment>;
