import type { ComponentProps, ReactNode } from 'react';
import { createContext, use } from 'react';
import type { AssessmentId, ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Ask } from '../../../ui/useQuestion.tsx';
import type { WorkAsked, WorkShow } from '../model/asked.ts';
import type { BulkAsked } from '../model/bulk.ts';
import type { TypedBox } from './useTypedBox.ts';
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
  readonly go: (page: string) => void;
}

/** A comment's box, for the app to draw with what is offered in it. */
export interface CommentAsked {
  readonly cell: Cell;
  /** Null for the Overall Comment. */
  readonly rowId: RowId | null;
  readonly box: Pick<TypedBox, 'value' | 'onChange' | 'onBlur' | 'drop'>;
  readonly attributes: ComponentProps<'textarea'>;
  readonly hasOffers: boolean;
  readonly save: (text: string) => void;
  readonly tell: (words: string) => void;
}

export interface PageShared {
  readonly classId: ClassId;
  readonly asked: WorkAsked;
  readonly change: (to: (was: WorkAsked) => WorkAsked) => void;
  /** What was asked of Bulk Edit's list, kept while the page is open on the class, whichever view shows. */
  readonly bulk: BulkAsked;
  readonly setBulk: (bulk: BulkAsked) => void;
  /** The bar selected in the calendar, for the page to come back to. */
  readonly bar: AssessmentId | null;
  readonly selectBar: (id: AssessmentId | null) => void;
  /** The last message's Undo. Null while it has none. */
  readonly undoLast: (() => void) | null;
  /** Something hides work, so nothing is moved. */
  readonly isNarrowed: boolean;
  readonly tell: Tell;
  readonly ask: Ask;
  readonly ways: Ways;
  readonly openGrader: OpenGrader;
  readonly openResults: (id: AssessmentId, opener: HTMLElement) => void;
  /** On a quiz's card, how its answers stand, which leads to them, of the students the page shows now. */
  /** A comment's box, with Last Time, Same As and the Comment Bank. */
  readonly commentBox: (asked: CommentAsked) => ReactNode;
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
