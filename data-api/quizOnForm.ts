// The quiz on the Mac's assessment form. The form's rules and the quiz's are two pages', and neither can ask the other: the
// quiz's give what the form needs here. On the web app/useQuizOn.tsx stands between them.
import type { AssessmentId, ClassId, CompetencyId } from './ids.ts';

/** The assessment as its form stands. */
export interface QuizFormSays {
  readonly classId: ClassId;
  readonly scoring: 'competencies' | 'points' | 'complete' | 'other';
  readonly competencyIds: readonly CompetencyId[];
  readonly isAlone: boolean;
  readonly due: string;
}

interface QuizHeard {
  /** The form shows a quiz's card in place of what students send. */
  readonly hasCard: boolean;
  /** Closing would lose questions. */
  readonly isTyped: boolean;
  /** What the quiz is worth, where it sets the assessment's points: never once the piece has a score. */
  readonly total: string | null;
  /** It had one, which goes when it is saved: students can be asked for work again. */
  readonly isTakenOff: boolean;
}

interface QuizOnForm {
  /** `isNew`: New Quiz, which starts one. */
  readonly open: (says: QuizFormSays, assessmentId: AssessmentId | null, isNew: boolean) => void;
  /** `isReady`: the class is here, from when New Quiz waits no more than a moment for its scores. */
  readonly hear: (says: QuizFormSays, isReady: boolean) => QuizHeard;
  /** If not, what is wrong is on its card. */
  readonly mayBeSaved: () => boolean;
  /** Saved after its assessment. */
  readonly save: (id: AssessmentId) => void;
  readonly drop: () => void;
}

let given: QuizOnForm = {
  open: () => undefined,
  hear: () => ({ hasCard: false, isTyped: false, total: null, isTakenOff: false }),
  mayBeSaved: () => true,
  save: () => undefined,
  drop: () => undefined,
};

export function giveQuizOnForm(own: QuizOnForm): void {
  given = own;
}

export const quizOnForm = (): QuizOnForm => given;
