// All the form shows, in one answer for the Mac.
import { may } from '../../../data-api/access.ts';
import { mayShowFactored } from '../../../data-api/assessmentFields.ts';
import { readClass, readClassProblem } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readFormStart } from '../../../data-api/newAssessment.ts';
import { CLASS_NOT_READ } from '../../../data-api/notRead.ts';
import type { AssessmentDraft } from '../model/draft.ts';
import { discardQuestion, isDueEarly, isFilledIn, seenFrom } from '../model/draft.ts';
import { factoredHint } from '../model/factor.ts';
import { countsToward } from '../model/foot.ts';
import type { AssessmentForm } from '../model/form.ts';
import { goneWords } from '../model/form.ts';
import { LABELS } from '../model/labels.ts';
import { heldForm } from '../model/page.ts';
import { scoredNote } from '../model/questions.ts';
import type { Readiness } from '../model/ready.ts';
import { isWhole, readinessOf } from '../model/ready.ts';
import type { CompetenciesShown, CoreShown, FormChoice, KindsShown } from './choices.ts';
import { categoriesOf, competenciesOf, coreOf, kindsOf, modulesOf } from './choices.ts';
import type { ClassesShown, StudentsShown } from './people.ts';
import { classesOf, studentsOf } from './people.ts';
import { quizHeld } from './quizOn.ts';
import type { ScoringShown } from './scoring.ts';
import { scoringOf } from './scoring.ts';
import type { HandoutsShown, WorkAskedShown } from './work.ts';
import { handoutsOf, workAskedOf } from './work.ts';

export interface FormShown {
  readonly classId: ClassId;
  readonly className: string;
  /** Edit Assessment, rather than New. */
  readonly isEdit: boolean;
  /** One that only the teacher sees, which can be assigned. */
  readonly isDraft: boolean;
  /** Whether work can be added to this class. What is typed stays on screen, and a save says why not. */
  readonly isAllowed: boolean;
  readonly readiness: Readiness;
  /** Why the class didn't load. '' when it did, or nobody can say. */
  readonly problem: string;
  /** "18 students scored. Changing the scoring or the rubric asks first." */
  readonly note: string;
  /** What stopped the last save: the part it is about, and why. '' for nothing. */
  readonly stopAt: string;
  readonly stopWords: string;
  readonly title: string;
  readonly description: string;
  readonly studentsSee: boolean;
  readonly category: string;
  readonly categories: readonly FormChoice[];
  /** The class has none, and that is known. */
  readonly hasNoCategories: boolean;
  readonly kinds: KindsShown;
  readonly module: string;
  readonly modules: readonly FormChoice[];
  /** Days as YYYY-MM-DD, '' for none. */
  readonly assigned: string;
  readonly due: string;
  /** The day students first see it, in words. */
  readonly seen: string;
  readonly isDueEarly: boolean;
  /** Null for a teacher with no other class. */
  readonly classes: ClassesShown | null;
  readonly students: StudentsShown;
  readonly handouts: HandoutsShown | null;
  readonly scoring: ScoringShown;
  /** Show Students the Factored Score, and what it does. '' where it means nothing. */
  readonly factoredHint: string;
  readonly showsFactored: boolean;
  readonly competencies: CompetenciesShown | null;
  readonly core: readonly CoreShown[];
  /** What students send. Null where a quiz takes its place. */
  readonly work: WorkAskedShown | null;
  readonly hasQuiz: boolean;
  /** Why Max Points can't be typed: a quiz sets it. '' when it can. */
  readonly pointsSetBy: string;
  readonly countsStrong: string;
  readonly countsRest: string;
  /** What has left the class since, in words. */
  readonly gone: string;
  /** "Created Lab 1." */
  readonly said: string;
  /** Leaving asks first. */
  readonly isFilledIn: boolean;
  readonly discardTitle: string;
  readonly discardWords: string;
}

function aboutClass(classId: ClassId, isTyped: boolean) {
  const readiness = readinessOf(classId);
  return {
    classId,
    className: readClass(classId)?.name ?? '',
    isAllowed: may(classId, 'edit'),
    readiness: isTyped ? ('ready' as const) : readiness,
    problem: readClassProblem(classId) === 'offline' ? CLASS_NOT_READ.offline.title : '',
    studentsSee: readFormStart(classId).studentsSee,
  };
}

function aboutWork(classId: ClassId, draft: AssessmentDraft, isEdit: boolean) {
  const { title, description, categoryId, moduleId, assigned, due } = draft;
  const categories = categoriesOf(classId, draft.scoring);
  return {
    title,
    description,
    category: categoryId ?? '',
    categories,
    hasNoCategories: isWhole(classId) && categories.length === 1,
    kinds: kindsOf(classId, draft.kind),
    module: moduleId ?? '',
    modules: modulesOf(classId),
    assigned,
    due,
    seen: isEdit ? '' : seenFrom(classId, draft),
    isDueEarly: isDueEarly(draft),
  };
}

function footOf(form: AssessmentForm, said: string, isLost: boolean) {
  const { strong, rest } = countsToward(form.classId, form.draft);
  const { title, message } = discardQuestion(form.draft, form.editing !== null);
  return {
    countsStrong: strong,
    countsRest: rest,
    gone: goneWords(form.gone),
    said,
    isFilledIn: isLost,
    discardTitle: title,
    discardWords: message,
  };
}

/** Null while no form is open. */
export function readFormShown(): FormShown | null {
  const before = heldForm()?.form;
  const quiz = before && quizHeld(before);
  const held = heldForm();
  if (!held || !quiz) return null;
  const { form, stopped, said } = held;
  const isLost = quiz.isTyped || isFilledIn(quiz.own.draft, form.first);
  const { classId, draft, editing } = form;
  return {
    ...aboutClass(classId, isLost),
    ...aboutWork(classId, draft, editing !== null),
    ...footOf(form, said, isLost),
    isEdit: editing !== null,
    isDraft: editing?.isDraft ?? false,
    note: scoredNote(form),
    stopAt: stopped?.at ?? '',
    stopWords: stopped?.words ?? '',
    classes: classesOf(form),
    students: studentsOf(form),
    handouts: handoutsOf(form),
    scoring: scoringOf(form),
    factoredHint: mayShowFactored(draft) ? factoredHint(draft) : '',
    showsFactored: draft.showsFactored,
    competencies: competenciesOf(form),
    core: coreOf(form),
    work: quiz.hasCard ? null : workAskedOf(form, quiz.isTakenOff),
    hasQuiz: quiz.hasCard,
    pointsSetBy: quiz.isTied ? LABELS.quizSetsPoints : '',
  };
}
