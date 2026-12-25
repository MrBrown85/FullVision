import { useRef, useState } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import hidden from '../../../ui/Hidden.module.css';
import type { Show } from '../model/waiting.ts';
import { cleared } from '../model/filters.ts';
import type { View } from '../model/gridColumns.ts';
import { LABELS } from '../model/labels.ts';
import { FIRST_CHOICES } from '../model/sheet.ts';
import { CompetenciesGrid } from './CompetenciesGrid.tsx';
import { EmptyPage } from './EmptyPage.tsx';
import css from './Gradebook.module.css';
import type { OnGrade, Results } from './gridContext.ts';
import { Key } from './Key.tsx';
import { ScoresGrid } from './ScoresGrid.tsx';
import { Toolbar } from './Toolbar.tsx';
import { TryAgain } from './TryAgain.tsx';
import type { OnObserve } from './useNameMenu.ts';
import type { BackOn, Newest } from './useStaysInView.ts';
import type { useGradebook } from './useGradebook.ts';
import type { useOffer } from './useOffer.ts';

/** Where the page leads. The app knows the addresses. */
interface Ways {
  /** The form that changes a piece of work, and its print box. */
  readonly editPage: (id: AssessmentId) => string;
  readonly printPage: (id: AssessmentId) => string;
  /** Its card on Assignments. */
  readonly assessmentPage: (id: AssessmentId) => string;
  readonly addStudents: string;
}

interface Props {
  readonly classId: ClassId;
  /** Its rows and columns, which the page it is on reads too. */
  readonly page: ReturnType<typeof useGradebook>;
  readonly ways: Ways;
  readonly studentPage: (studentId: StudentId) => string;
  /** The page that makes an assessment. */
  readonly newAssessment: string;
  /** The one just made there: its column is in view as the page opens. */
  readonly newest: Newest;
  /** The cell a quiz's page was opened from, now it is closed. */
  readonly backOn: BackOn | null;
  readonly onObserve: OnObserve;
  readonly onGrade: OnGrade;
  /** What was just done, wherever on the page: it can be taken back. */
  readonly offer: ReturnType<typeof useOffer>;
  readonly results: Results;
  /** Opens Print Grades. `filtered` is the work the filters leave, null when they leave it all. */
  readonly onPrint: (filtered: readonly AssessmentId[] | null) => void;
}

/** The Gradebook, on one class. */
export function Gradebook(props: Props) {
  const { classId, page, ways } = props;
  const title = useRef<HTMLHeadingElement>(null);
  const [view, setView] = useState<View>(FIRST_CHOICES.view);
  const [preview, setPreview] = useState<Show>('all');
  const grid = {
    ...props,
    students: page.students,
    assessments: page.assessments,
    waiting: page.waiting,
    preview: view === 'scores' ? preview : 'all',
    newest: props.newest,
    order: page.order,
    onOrder: page.setOrder,
    only: page.only,
    workPage: (id: AssessmentId, opens: 'edit' | 'print') => ways[`${opens}Page`](id),
  };
  return (
    <div className={css['page']}>
      <h1 ref={title} tabIndex={-1} className={hidden['heard']}>
        Gradebook
      </h1>
      <Toolbar {...props} view={view} onView={setView} onPreview={setPreview} />
      {page.empty ? (
        <EmptyPage
          text={page.empty.text}
          hint={page.empty.hint}
          failures={page.empty.wayOut === 'tryAgain' ? page.again.failures : undefined}
        >
          <WayOut page={page} addStudents={ways.addStudents} onGone={() => title.current?.focus()} />
        </EmptyPage>
      ) : (
        <>
          {view === 'scores' ? (
            <ScoresGrid {...grid} />
          ) : (
            <CompetenciesGrid
              {...grid}
              competencies={page.filters.competencies}
              hasRubrics={page.everything.some(({ onRubric }) => onRubric)}
              assessmentPage={ways.assessmentPage}
            />
          )}
          <Key classId={classId} assessments={page.everything} waiting={page.waiting} />
        </>
      )}
    </div>
  );
}

/** The empty page's one button. */
function WayOut(props: {
  readonly page: ReturnType<typeof useGradebook>;
  readonly addStudents: string;
  /** Try Again went, with the keyboard on it. */
  readonly onGone: () => void;
}) {
  const { page } = props;
  const button = (words: string, onClick: () => void) => (
    <button type="button" className={css['wayOut']} onClick={onClick}>
      {words}
    </button>
  );
  switch (page.empty?.wayOut) {
    case 'addStudents':
      return (
        <a className={css['wayOut']} href={props.addStudents}>
          {LABELS.addStudents}
        </a>
      );
    case 'clearFilters':
      return button(LABELS.clearFilters, () => page.setFilters(cleared(page.filters)));
    case 'clearSearch':
      return button(LABELS.clearSearch, () => page.setSearch(''));
    case 'showAllStudents':
      return button(LABELS.showAllStudents, () => page.setFilters({ ...page.filters, students: [] }));
    case 'tryAgain':
      return <TryAgain className={css['wayOut']} {...page.again} onGone={props.onGone} />;
    case null:
    case undefined:
      return null;
  }
}
