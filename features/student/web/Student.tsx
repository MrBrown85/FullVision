import type { Key, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { keepLastTab, readLastTab, readStudentFigures, watchForSent } from '../../../data-api/studentPage.ts';
import type { Student as OneStudent } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Breadcrumb } from '../../../ui/Breadcrumb.tsx';
import { neighbours } from '../model/header.ts';
import type { StudentTabId } from '../model/tabs.ts';
import { openTab, tabsOf } from '../model/tabs.ts';
import { Header } from './Header.tsx';
import css from './Student.module.css';

interface Shown {
  readonly classId: ClassId;
  readonly student: OneStudent;
  /** The tab and the observation the link names, '' for none. */
  readonly link: { readonly tab: string; readonly observation: string };
  readonly dashboard: string;
  readonly commentsPage: string;
  readonly todayPage: string;
  readonly onTab: (tab: StudentTabId) => void;
  readonly onStudent: (studentId: StudentId, tab: StudentTabId) => void;
  readonly children: (tab: StudentTabId) => ReactNode;
}

/** One student: who they are, how they are doing, and a tab for each part of their record. */
export function Student(props: Shown) {
  const { classId, student, link, onTab } = props;
  const { before, after } = neighbours(
    useDoor(() => readStudents(classId, 'lastName')),
    student.id,
  );
  const figures = useDoor(() => readStudentFigures(classId, student.id));
  const hasWork = figures.work !== null;
  const [hadWork] = useState(hasWork);
  const tab = openTab({ ...link, last: readLastTab(), hasWork, hadWork });
  useEffect(() => watchForSent(classId), [classId, student.id, tab]);
  const tabs = tabsOf(figures);
  const step = (id: StudentId) => props.onStudent(id, tab);
  const choose = (chosen: Key) => {
    const id = tabs.find(each => each.id === chosen)?.id;
    if (!id || id === tab) return;
    keepLastTab(id);
    onTab(id);
  };
  return (
    <div className={css['page']}>
      <div className={css['bar']}>
        <Breadcrumb dashboard={props.dashboard} here={student.name} />
        <Step way="Previous" to={before} onStep={step} />
        <Step way="Next" to={after} onStep={step} />
        {figures.hasStudentPage && <a href={props.todayPage}>View as Student in Today’s FullVision</a>}
        <a href={props.todayPage}>Edit Student in Today’s FullVision</a>
      </div>
      <div className={css['scroll']}>
        <Header student={student} figures={figures} commentsPage={props.commentsPage} />
        <Tabs selectedKey={tab} onSelectionChange={choose}>
          <TabList aria-label="Student details" className={css['tabs'] ?? ''}>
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
            {props.children(tab)}
          </TabPanel>
        </Tabs>
      </div>
    </div>
  );
}

/** ‹ or ›, off at the end of the class. */
function Step(props: {
  readonly way: 'Previous' | 'Next';
  readonly to: OneStudent | null;
  readonly onStep: (studentId: StudentId) => void;
}) {
  const { way, to } = props;
  const words = `${way} student${to ? `: ${to.name}` : ''}`;
  return (
    <button
      type="button"
      className={css['step']}
      title={to ? words : undefined}
      aria-label={words}
      aria-disabled={!to} // not `disabled`, which would drop the keyboard's place at the end of the class
      onClick={() => to && props.onStep(to.id)}
    >
      {way === 'Next' ? '›' : '‹'}
    </button>
  );
}
