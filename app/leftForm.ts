import type { RouterHistory } from '@tanstack/react-router';
import { useRouter } from '@tanstack/react-router';
import { classIdNow } from '../data-api/classes.ts';
import type { ClassId } from '../data-api/ids.ts';
import type { AssessmentForm } from '../features/new-assessment/model/form.ts';
import { LABELS } from '../features/new-assessment/model/labels.ts';
import { formKeeper } from '../features/new-assessment/web/keptForm.ts';
import { categoriesAt, NEW_ASSESSMENT_PAGE } from './pages.ts';
import type { LeftQuiz } from './useQuizOn.tsx';

const keeper = formKeeper<LeftQuiz>();
const placeIn = (history: RouterHistory): number => history.location.state.__TSR_index;

/** To the Grading tab of the form's class. Back finds the form as it was. */
export function leaveForCategories(
  history: RouterHistory,
  left: { readonly form: AssessmentForm; readonly quiz: LeftQuiz },
  isTyped: boolean,
): void {
  keeper.keep({ ...left, at: placeIn(history) }, isTyped);
  history.push(categoriesAt(left.form.classId));
}

/** The form left at this place in the history, for the class. */
export function leftHere(history: RouterHistory, classId: ClassId) {
  const left = keeper.keptAt(placeIn(history));
  return left && classIdNow(left.form.classId) === classIdNow(classId) ? left : null;
}

export const forgetLeft = keeper.forget;

/** The way back to the form that opened this page. */
export function useLeftForm() {
  const router = useRouter();
  const left = keeper.keptAt(placeIn(router.history) - 1);
  if (!left) return undefined;
  return {
    name: left.form.editing ? LABELS.editAssessment : LABELS.newAssessment,
    href: NEW_ASSESSMENT_PAGE,
    onBack: () => router.history.back(),
  };
}
