// The quiz on the form, for the Mac (on the web, app/useQuizOn.tsx). On Points the quiz sets what the assessment is worth.
import { readChoosable } from '../../../data-api/choosable.ts';
import { quizOnForm } from '../../../data-api/quizOnForm.ts';
import type { AssessmentForm } from '../model/form.ts';
import { replaceHeld } from '../model/page.ts';
import { quizSays } from '../model/quizSays.ts';

/** Max Points as typed before a quiz set it. Null while none does. */
let typed: string | null = null;

const saysOf = ({ classId, draft }: AssessmentForm) => quizSays(classId, draft, readChoosable(classId));

export function quizOpened(form: AssessmentForm): void {
  typed = null;
  quizOnForm().open(saysOf(form), form.editing?.id ?? null, form.link.quizScoring !== undefined);
}

export interface QuizHeld {
  readonly hasCard: boolean;
  readonly isTyped: boolean;
  /** The quiz sets the points. */
  readonly isTied: boolean;
  /** The form as the teacher filled it in, without the points a quiz set. */
  readonly own: AssessmentForm;
}

/** Tells the quiz how the form stands, and takes its points. What was typed comes back when it lets go. */
export function quizHeld(form: AssessmentForm): QuizHeld {
  const { hasCard, isTyped, total } = quizOnForm().hear(saysOf(form));
  if (total !== null) typed ??= form.draft.points;
  const own = typed === null ? form : { ...form, draft: { ...form.draft, points: typed } };
  if (total === null) typed = null;
  const points = total ?? own.draft.points;
  if (points !== form.draft.points) replaceHeld({ ...form, draft: { ...form.draft, points } });
  return { hasCard, isTyped, isTied: total !== null, own };
}
