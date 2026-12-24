import { onChange } from '../../../data-api/changes.ts';
import { keepUnsaved } from '../../../data-api/saving.ts';
import type { AssessmentForm } from '../model/form.ts';
import { withNews } from '../model/form.ts';

/** A form left for a moment, to add grading categories in Class Settings. */
export interface KeptForm<Quiz> {
  readonly form: AssessmentForm;
  /** The quiz on it. */
  readonly quiz: Quiz;
  /** Where it is in the browser's history: Back to there opens it again. */
  readonly at: number;
}

const UNSAVED = 'new assessment|kept';

/** Holds one form while the teacher is away from it. It hears what changes in its class, as it does on screen. */
export function formKeeper<Quiz>() {
  let kept: KeptForm<Quiz> | null = null;
  let stop = () => {};
  const forget = () => {
    stop();
    kept = null;
    keepUnsaved(UNSAVED, false);
  };
  return {
    keep: (left: KeptForm<Quiz>, isTyped: boolean) => {
      forget();
      kept = left;
      stop = onChange(({ data, moved }) => {
        if (data && kept) kept = { ...kept, form: withNews(kept.form, moved) };
      });
      keepUnsaved(UNSAVED, isTyped);
    },
    /** The one left at this place in the history. */
    keptAt: (at: number): KeptForm<Quiz> | null => (kept?.at === at ? kept : null),
    forget,
  };
}
