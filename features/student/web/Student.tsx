import type { Key, ReactNode } from 'react';
import { useEffect } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import {
  keepLastTab,
  readLastTab,
  readStudentHeader,
  readTabCounts,
  watchForSent,
} from '../../../data-api/studentPage.ts';
import type { Student as OneStudent } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { neighbours } from '../model/header.ts';
import type { TabId } from '../model/tabs.ts';
import { openTab, tabsOf } from '../model/tabs.ts';
import { Header } from './Header.tsx';
import css from './Student.module.css';

/** One student: who they are, how they are doing, and a tab for each part of their record. */
export function Student(props: {
  readonly classId: ClassId;
  readonly student: OneStudent;
  /** The tab and the observation the link names, '' for none. */
  readonly link: { readonly tab: string; readonly observation: string };
  readonly dashboard: string;
  readonly commentsPage: string;
  readonly onTab: (tab: TabId) => void;
  readonly onStudent: (studentId: StudentId, tab: TabId) => void;
  readonly children: (tab: TabId) => ReactNode;
}) {
  const { classId, student, link, onTab } = props;
  const header = useDoor(() => readStudentHeader(classId, student.id));
  const counts = useDoor(() => readTabCounts(classId, student.id));
  const tab = openTab({ ...link, last: readLastTab(), hasWork: counts.work !== null });
  useEffect(() => watchForSent(classId), [classId, student.id, tab]);
  const tabs = tabsOf(counts, header);
  const choose = (chosen: Key) => {
    const id = tabs.find(each => each.id === chosen)?.id;
    if (!id || id === tab) return;
    keepLastTab(id);
    onTab(id);
  };
  return (
    <div className={css['page']}>
      <Bar {...props} onStep={id => props.onStudent(id, tab)} />
      <div className={css['scroll']}>
        <Header student={student} header={header} commentsPage={props.commentsPage} />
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

/** The way back to the Dashboard, and to the students either side. */
function Bar(props: {
  readonly classId: ClassId;
  readonly student: OneStudent;
  readonly dashboard: string;
  readonly onStep: (studentId: StudentId) => void;
}) {
  const { classId, student, onStep } = props;
  const { before, after } = neighbours(
    useDoor(() => readStudents(classId, 'lastName')),
    student.id,
  );
  return (
    <div className={css['bar']}>
      <nav aria-label="Breadcrumb" className={css['crumbs']}>
        <a href={props.dashboard}>Dashboard</a>
        <span aria-current="page">{student.name}</span>
      </nav>
      <Step way="Previous" to={before} onStep={onStep} />
      <Step way="Next" to={after} onStep={onStep} />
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
      disabled={!to}
      onClick={() => to && props.onStep(to.id)}
    >
      {way === 'Next' ? '›' : '‹'}
    </button>
  );
}
