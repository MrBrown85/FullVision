import type { ReactNode } from 'react';
import { createContext, use } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import type { WorkAsked, WorkShow } from '../model/asked.ts';
import type { Tell } from './useTold.ts';

/** Opens the Grader on a piece of work: the students to step through, and the one to start on. */
export type OpenGrader = (
  assessmentId: AssessmentId,
  students: readonly StudentId[],
  first: StudentId,
  opener: HTMLElement,
  /** What the page shows now, for a quiz, which has a page of its own. */
  show?: WorkShow,
  /** Only the work waiting: the Grader's Show is on To Grade, over these students. */
  isWaiting?: boolean,
) => void;

/** Where the page leads. The app says. */
export interface Ways {
  readonly newPage: string;
  readonly quizPage: string;
  readonly editPage: (id: AssessmentId) => string;
  readonly copyPage: (id: AssessmentId) => string;
  readonly addWorkPage: (id: AssessmentId) => string;
  readonly todayPage: (id: AssessmentId) => string;
  readonly go: (page: string) => void;
}

export interface PageShared {
  readonly classId: ClassId;
  readonly asked: WorkAsked;
  readonly change: (to: (was: WorkAsked) => WorkAsked) => void;
  /** Something hides work, so nothing is moved. */
  readonly isNarrowed: boolean;
  readonly tell: Tell;
  readonly ask: Ask;
  readonly ways: Ways;
  readonly openGrader: OpenGrader;
  readonly openResults: (id: AssessmentId, opener: HTMLElement) => void;
  /** On a quiz's card, how its answers stand, which leads to them, of the students the page shows now. */
  readonly quizLine: (id: AssessmentId, show: WorkShow) => ReactNode;
  /** Asks, then deletes it. True when it was. */
  readonly deleteWork: (id: AssessmentId) => Promise<boolean>;
  readonly openPrint: (id: AssessmentId) => void;
  /** The groups students made on the work, to answer. `next` has the keyboard once none is left, as the button goes. */
  readonly showAsking: (id: AssessmentId, next: Element | null) => void;
  readonly changeGroups: (id: AssessmentId) => void;
  readonly openWall: (id: AssessmentId) => void;
  readonly openClass: (classId: ClassId, id: AssessmentId | null) => void;
}

export const PageContext = createContext<PageShared | null>(null);

export function usePage(): PageShared {
  const page = use(PageContext);
  if (!page) throw new Error('This part belongs inside the Assignments page.');
  return page;
}
