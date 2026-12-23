import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Show } from '../model/waiting.ts';
import { cleared } from '../model/filters.ts';
import { LABELS } from '../model/labels.ts';
import type { Choices } from '../model/sheet.ts';
import { CompetenciesGrid } from './CompetenciesGrid.tsx';
import { EmptyPage } from './EmptyPage.tsx';
import css from './Gradebook.module.css';
import type { Results } from './gridContext.ts';
import { Key } from './Key.tsx';
import { ScoresGrid } from './ScoresGrid.tsx';
import { Toolbar } from './Toolbar.tsx';
import type { OnObserve } from './useNameMenu.ts';
import { useGradebook } from './useGradebook.ts';
import type { useOffer } from './useOffer.ts';

/** An address in today's FullVision, for what isn't built here yet. */
type TodayAt = (path: string, asks?: Readonly<Record<string, string>>) => string;

interface Props {
  readonly classId: ClassId;
  readonly todayAt: TodayAt;
  /** The link to the page that makes an assessment. */
  readonly newAssessment: (name: string, look: string | undefined) => ReactNode;
  /** The choices it was left with, when the teacher is coming back to it, and whether they just made an assessment. */
  readonly back: { readonly choices: Choices | null; readonly hasNew: boolean };
  readonly onChoices: (choices: Choices) => void;
  readonly onObserve: OnObserve;
  /** What was just done, wherever on the page: it can be taken back. */
  readonly offer: ReturnType<typeof useOffer>;
  readonly results: Results;
  /** Opens Print Grades. `filtered` is the work the filters leave, null when they leave it all. */
  readonly onPrint: (filtered: readonly AssessmentId[] | null) => void;
}

/** The Gradebook, on one class. */
export function Gradebook(props: Props) {
  const { classId, todayAt } = props;
  const page = useGradebook(classId, props.back.choices, props.onChoices);
  const { view } = page;
  const [preview, setPreview] = useState<Show>('all');
  const grid = {
    ...props,
    students: page.students,
    assessments: page.assessments,
    waiting: page.waiting,
    preview: view === 'scores' ? preview : 'all',
    newest: props.back.hasNew ? (page.everything.at(-1)?.id ?? null) : null,
    order: page.order,
    onOrder: page.setOrder,
    only: page.only,
    studentPage: (id: StudentId) => todayAt('/student', { id, course: classId }),
    workPage: (id: AssessmentId, opens: 'edit' | 'print') => todayAt('/assignments', { course: classId, [opens]: id }),
  };
  return (
    <div className={css['page']}>
      <h1 className={css['title']}>Gradebook</h1>
      <Toolbar {...props} page={page} onPreview={setPreview} />
      {page.empty ? (
        <EmptyPage text={page.empty.text}>
          <WayOut classId={classId} page={page} todayAt={todayAt} />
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
              assessmentPage={id => todayAt('/assignments', { course: classId, open: id })}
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
  readonly classId: ClassId;
  readonly page: ReturnType<typeof useGradebook>;
  readonly todayAt: TodayAt;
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
        <a className={css['wayOut']} href={props.todayAt('/dashboard', { course: props.classId, manage: 'students' })}>
          {LABELS.addStudents}
        </a>
      );
    case 'clearFilters':
      return button(LABELS.clearFilters, () => page.setFilters(cleared(page.filters)));
    case 'clearSearch':
      return button(LABELS.clearSearch, () => page.setSearch(''));
    case 'showAllStudents':
      return button(LABELS.showAllStudents, () => page.setFilters({ ...page.filters, students: [] }));
    case null:
    case undefined:
      return null;
  }
}
