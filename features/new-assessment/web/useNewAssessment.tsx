import { useEffect, useRef, useState } from 'react';
import { may } from '../../../data-api/access.ts';
import { onChange } from '../../../data-api/changes.ts';
import type { ClassId, CompetencyId } from '../../../data-api/ids.ts';
import { useDoor, useUnsaved } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { AssessmentDraft, Stop } from '../model/draft.ts';
import { discardMessage, isFilledIn, stopOf } from '../model/draft.ts';
import type { AssessmentForm } from '../model/form.ts';
import { formCreated, openForm, withDraft, withNews } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';
import { isWhole, readinessOf } from '../model/ready.ts';

type Change = Partial<AssessmentDraft>;

const DISCARD = { yes: LABELS.discard, no: LABELS.keepEditing, isDanger: true } as const;

/** A new assessment being filled in, for the class it was opened on. The page asks `mayLeave` before it goes anywhere
    else. */
export function useNewAssessment(openedOn: ClassId, linked: readonly CompetencyId[]) {
  const [form, setForm] = useState(() => openForm(openedOn, linked));
  const [stopped, setStopped] = useState<Stop | null>(null);
  const askedAt = useRef(-Infinity);
  const { box, ask } = useQuestion();
  const { classId, draft, gone } = form;
  const isTyped = isFilledIn(draft, form.first);
  const readiness = useDoor(() => (may(classId, 'edit') ? readinessOf(classId) : 'not allowed'));
  useUnsaved(`new assessment|${classId}`, isTyped);
  useEffect(() => onChange(({ data, moved }) => data && setForm(now => withNews(now, moved))), []);
  useEffect(() => {
    if (stopped) document.querySelector<HTMLElement>('[aria-invalid=true], [data-wrong] > button')?.focus();
  }, [stopped]);
  return {
    classId,
    draft,
    gone,
    /** Whether work can be added to this class. What is typed stays on screen, and Create says why not. */
    readiness: isTyped ? 'ready' : readiness,
    /** `isWhole` */
    isWhole: useDoor(() => isWhole(classId)),
    box,
    /** Asks before what was typed is lost, wherever the teacher is going. */
    mayLeave: async () => !isTyped || ask({ title: LABELS.discardTitle, message: discardMessage(draft), ...DISCARD }),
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
      // Pressed twice in a row is one press: it must not go past what the first stopped to say.
      if (performance.now() - askedAt.current < 500) return false;
      const { form: asked, stop } = formCreated(form);
      if (asked !== form) {
        askedAt.current = performance.now();
        setForm(now => ({ ...now, isRubricLost: false }));
      }
      setStopped(stop);
      return !stop;
    },
  };
}

export type Form = ReturnType<typeof useNewAssessment>;
