import { useEffect, useState } from 'react';
import { may } from '../../../data-api/access.ts';
import { onChange } from '../../../data-api/changes.ts';
import { readClassProblem } from '../../../data-api/classes.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { AssessmentDraft, Stop } from '../model/draft.ts';
import { discardMessage, draftCreated, isFilledIn, stopOf } from '../model/draft.ts';
import type { AssessmentForm } from '../model/form.ts';
import { openForm, withDraft, withNews } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';

type Change = Partial<AssessmentDraft>;

/** A new assessment being filled in, for the class it was opened on. The page asks `mayLeave` before it goes anywhere
    else. */
export function useNewAssessment(openedOn: ClassId, linked: readonly CompetencyId[]) {
  const [form, setForm] = useState(() => openForm(openedOn, linked));
  const [stopped, setStopped] = useState<Stop | null>(null);
  const { box, ask } = useQuestion();
  const { classId, draft, gone } = form;
  const isTyped = isFilledIn(draft, form.first);
  const shut = useDoor(() => (may(classId, 'edit') ? readClassProblem(classId) : LABELS.notAllowed));
  useUnsaved(`new assessment|${classId}`, isTyped);
  useEffect(() => onChange(({ data, moved }) => data && setForm(now => withNews(now, moved))), []);
  useEffect(() => {
    if (stopped) document.querySelector<HTMLElement>('[aria-invalid=true], [data-wrong] > button')?.focus();
  }, [stopped]);
  return {
    classId,
    draft,
    gone,
    /** Why nothing can be added to this class, '' when it can. Typed words stay, and Create says it. */
    shut: isTyped ? '' : shut,
    box,
    /** Asks before what was typed is lost, wherever the teacher is going. */
    mayLeave: async () =>
      !isTyped ||
      ask({
        title: LABELS.discardTitle,
        message: discardMessage(draft),
        yes: LABELS.discard,
        no: LABELS.keepEditing,
        isDanger: true,
      }),
    /** What stopped Create, on the part of the form it is about, until that is put right. */
    problemAt: (at: Stop['at']) => (stopped?.at === at ? stopped.words : undefined),
    change: (change: Change | ((now: AssessmentDraft) => Change)) => {
      // On the latest, which may hold news of the class that is not drawn yet.
      const next = (now: AssessmentForm) =>
        withDraft(now, { ...now.draft, ...(typeof change === 'function' ? change(now.draft) : change) });
      setForm(next);
      if (stopped && stopOf(classId, next(form).draft)?.at !== stopped.at) setStopped(null);
    },
    /** Whether it was created. Pressed twice, it makes one (data-api/newAssessment.ts). */
    create: () => {
      const stop = draftCreated(classId, draft);
      setStopped(stop);
      return !stop;
    },
  };
}

export type Form = ReturnType<typeof useNewAssessment>;
