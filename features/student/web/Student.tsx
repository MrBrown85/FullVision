import type { Key, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { openPreview } from '../../../data-api/preview.ts';
import { keepLastTab, watchForSent } from '../../../data-api/studentPage.ts';
import type { Student as OneStudent } from '../../../data-api/students.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { Breadcrumb } from '../../../ui/Breadcrumb.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { LABELS } from '../model/labels.ts';
import type { StudentPageRead, StudentPageShown } from '../model/page.ts';
import { EditStudent } from './EditStudent.tsx';
import { Header } from './Header.tsx';
import css from './Student.module.css';
import { useWays } from './ways.ts';

interface Shown {
  readonly page: StudentPageRead;
  readonly shown: StudentPageShown;
  readonly dashboard: string;
  /** Where today's FullVision has a page. */
  readonly todayAt: (path: string) => string;
  readonly onStudent: (studentId: StudentId) => void;
  /** The open tab's part. */
  readonly children: ReactNode;
}

/** One student: who they are, how they are doing, and a tab for each part of their record. */
export function Student(props: Shown) {
  const { showTab } = useWays();
  const { classId, notice } = props.page;
  const { student, tabs, tab } = props.shown;
  useEffect(() => watchForSent(classId), [classId, student.id, tab]);
  const [isEditing, setIsEditing] = useState(false);
  const choose = (chosen: Key) => {
    const id = tabs.find(each => each.id === chosen)?.id;
    if (!id || id === tab) return;
    keepLastTab(id);
    showTab(id);
  };
  return (
    <div className={css['page']}>
      <Bar {...props} onEdit={() => setIsEditing(true)} />
      <div className={css['scroll']}>
        {notice && <Notice says={notice} />}
        <Header shown={props.shown} commentsPage={props.todayAt(props.shown.comments)} />
        <Tabs selectedKey={tab} onSelectionChange={choose}>
          <TabList aria-label={LABELS.tabs} className={css['tabs'] ?? ''}>
            {tabs.map(({ id, name, figure, needs }) => (
              <Tab key={id} id={id} className={css['tab'] ?? ''}>
                <span className={css['name']}>{name}</span>
                <span className={css['figure']} data-needs={needs}>
                  {figure}
                </span>
              </Tab>
            ))}
          </TabList>
          <TabPanel id={tab} className={css['panel'] ?? ''}>
            {props.children}
          </TabPanel>
        </Tabs>
      </div>
      <EditStudent
        key={student.id}
        isOpen={isEditing}
        onOpen={setIsEditing}
        classId={classId}
        studentId={student.id}
        name={student.name}
        shortName={student.shortName}
      />
    </div>
  );
}

/** Who this is, the students either side, and what to do about them. */
function Bar(props: Shown & { readonly onEdit: () => void }) {
  const { onStudent } = props;
  const { classId } = props.page;
  const { student, figures, before, after } = props.shown;
  return (
    <div className={css['bar']}>
      <Breadcrumb dashboard={props.dashboard} here={student.name} />
      <div className={css['steps']}>
        <Step way="previous" to={before} onStep={onStudent} />
        <Step way="next" to={after} onStep={onStudent} />
      </div>
      {figures.hasStudentPage && <Preview classId={classId} studentId={student.id} />}
      <button type="button" className={css['edit']} onClick={props.onEdit}>
        {LABELS.editStudent}
      </button>
    </div>
  );
}

/** The student's own page, on a drawing of their phone. */
function Preview({ classId, studentId }: { readonly classId: ClassId; readonly studentId: StudentId }) {
  return (
    <button
      type="button"
      className={css['edit']}
      onClick={event => void openPreview(classId, studentId, event.currentTarget).catch(reportError)}
    >
      {LABELS.viewAsStudent}
    </button>
  );
}

/** That what shows may not be all there is. */
const Notice = ({ says }: { readonly says: 'failed' | 'unchecked' }) => (
  <div role="status" className={css['notice']}>
    {says === 'unchecked' ? (
      LABELS.checking
    ) : (
      <>
        <b>{SHARED.classFailed}</b> {SHARED.classFailedWhy}
        <button type="button" className={css['again']} onClick={trySavingAgain}>
          {SHARED.tryAgain}
        </button>
      </>
    )}
  </div>
);

/** ‹ or ›, off at the end of the class. */
function Step(props: {
  readonly way: 'previous' | 'next';
  readonly to: OneStudent | null;
  readonly onStep: (studentId: StudentId) => void;
}) {
  const { way, to } = props;
  const words = LABELS[way] + (to ? `: ${to.name}` : '');
  return (
    <button
      type="button"
      className={css['step']}
      title={to ? words : undefined}
      aria-label={words}
      aria-disabled={!to} // not `disabled`, which would drop the keyboard's place at the end of the class
      onClick={() => to && props.onStep(to.id)}
    >
      {way === 'next' ? '›' : '‹'}
    </button>
  );
}
