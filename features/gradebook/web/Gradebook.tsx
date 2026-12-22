import { useState } from 'react';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Show } from '../model/waiting.ts';
import { NO_FILTERS } from '../model/filters.ts';
import { CompetenciesGrid } from './CompetenciesGrid.tsx';
import { EmptyPage } from './EmptyPage.tsx';
import css from './Gradebook.module.css';
import { Key } from './Key.tsx';
import { ScoresGrid } from './ScoresGrid.tsx';
import { Toolbar } from './Toolbar.tsx';
import type { OnObserve } from './useNameMenu.ts';
import { useGradebook } from './useGradebook.ts';

export type View = 'scores' | 'competencies';

/** An address in today's FullVision, for what isn't built here yet. */
export type TodayAt = (path: string, asks?: Readonly<Record<string, string>>) => string;

/** The Gradebook, on one class. */
export function Gradebook(props: {
  readonly classId: ClassId;
  readonly todayAt: TodayAt;
  readonly onObserve: OnObserve;
}) {
  const { classId, todayAt } = props;
  const page = useGradebook(classId);
  const [view, setView] = useState<View>('scores');
  const [preview, setPreview] = useState<Show>('all');
  const grid = {
    classId,
    students: page.students,
    assessments: page.assessments,
    waiting: page.waiting,
    preview,
    order: page.order,
    onOrder: page.setOrder,
    only: {
      students: page.filters.students,
      show: (students: readonly StudentId[]) => page.setFilters({ ...page.filters, students }),
    },
    onObserve: props.onObserve,
    studentPage: (id: StudentId) => todayAt('/student', { id, course: classId }),
  };
  return (
    <div className={css['page']}>
      <h1 className={css['title']}>Gradebook</h1>
      <Toolbar classId={classId} page={page} view={view} onView={setView} onPreview={setPreview} todayAt={todayAt} />
      {page.empty ? (
        <EmptyPage text={page.empty.text}>
          <WayOut classId={classId} page={page} todayAt={todayAt} />
        </EmptyPage>
      ) : (
        <>
          {view === 'scores' ? (
            <ScoresGrid {...grid} editPage={id => todayAt('/assignments', { course: classId, edit: id })} />
          ) : (
            <CompetenciesGrid
              {...grid}
              competencies={page.filters.competencies}
              hasRubrics={page.everything.some(({ onRubric }) => onRubric)}
              assessmentPage={id => todayAt('/assignments', { course: classId, open: id })}
            />
          )}
          <Key assessments={page.everything} waiting={page.waiting} />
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
          Add Students
        </a>
      );
    case 'clearFilters':
      return button('Clear Filters', () => page.setFilters({ ...NO_FILTERS, students: page.filters.students }));
    case 'clearSearch':
      return button('Clear Search', () => page.setSearch(''));
    case 'showAllStudents':
      return button('Show All Students', () => page.setFilters({ ...page.filters, students: [] }));
    case null:
    case undefined:
      return null;
  }
}
