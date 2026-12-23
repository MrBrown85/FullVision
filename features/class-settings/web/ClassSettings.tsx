import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { readAssessmentCount } from '../../../data-api/assessments.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readClassesIn, readEveryClass } from '../../../data-api/classDetails.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { TabId } from '../model/tabs.ts';
import { classTabs, tabOf } from '../model/tabs.ts';
import { classHeader } from '../model/words.ts';
import { ClassList } from './ClassList.tsx';
import css from './ClassSettings.module.css';
import { DetailsTab } from './DetailsTab.tsx';
import { NotRead } from './NotRead.tsx';
import { StudentsTab } from './StudentsTab.tsx';
import type { Looking, TabProps } from './TabProps.ts';

/** The tabs built here. The others say so, and open today's. */
const BUILT: Partial<Record<TabId, (props: TabProps) => ReactNode>> = { details: DetailsTab, students: StudentsTab };

interface Props {
  readonly of: ClassDetails;
  readonly tab: TabId;
  readonly onGo: (classId: ClassId, tab: TabId) => void;
  readonly onOpenGradebook: (classId: ClassId) => void;
  readonly todayAt: (path: string, asks?: Readonly<Record<string, string>>) => string;
}

/** Class Settings, on one class. Looking at a class here opens it nowhere else. */
export function ClassSettings({ of, tab, onGo, onOpenGradebook, todayAt }: Props) {
  const all = useDoor(() => String(readEveryClass().map(({ id }) => id)));
  // Again when the server's list brings a class this device didn't have.
  useEffect(() => {
    readClassesIn(of.id).catch(reportError);
  }, [of.id, all]);
  const today = todayAt('/dashboard', { manage: tab, class: of.id });
  const [looking, onLook] = useState<Looking>({ find: '', order: 'lastName' });
  return (
    <div className={css['page']}>
      <ClassList chosen={of.id} onChoose={id => onGo(id, tab)} todayAt={todayAt} />
      <section className={css['class']} aria-labelledby="class-settings-name">
        <header className={css['head']}>
          <div className={css['heading']}>
            <h1 id="class-settings-name" className={css['name']}>
              {of.name}
            </h1>
            {of.students === null ? <NotRead key={of.id} classId={of.id} problem={of.problem} /> : <Line of={of} />}
          </div>
          <div className={css['actions']}>
            {of.archived ? (
              <a className={css['button']} href={todayAt('/gradebook', { course: of.id })}>
                {LABELS.openGradebook}
              </a>
            ) : (
              <button type="button" className={css['button']} onClick={() => onOpenGradebook(of.id)}>
                {LABELS.openGradebook}
              </button>
            )}
            {/* TEMPORARY until 2027-06-30: Class Actions' own menu takes the link's place. */}
            <a className={css['more']} href={today} aria-label={LABELS.classActions} title={LABELS.classActionsTip}>
              <Icon name="more" />
            </a>
          </div>
        </header>
        {of.students !== null && (
          <ClassTabs key={of.firstId} {...{ of, tab, today, looking, onLook }} onTab={next => onGo(of.id, next)} />
        )}
      </section>
    </div>
  );
}

function Line({ of }: { readonly of: ClassDetails }) {
  const state = useDoor(() => readClassState(of.id));
  const assessments = useDoor(() => readAssessmentCount(of.id));
  const { folders, loose } = useDoor(() => readCompetencies(of.id));
  const competencies = folders.reduce((sum, folder) => sum + folder.competencies.length, loose.length);
  return (
    <p className={css['line']}>
      {classHeader(of, state, assessments, competencies)}
      {of.archived && <span className={css['archived']}>{LABELS.archived}</span>}
    </p>
  );
}

function ClassTabs({ tab, onTab, ...given }: TabProps & { readonly tab: TabId; readonly onTab: (tab: TabId) => void }) {
  const Built = BUILT[tab];
  return (
    <Tabs selectedKey={tab} onSelectionChange={key => onTab(tabOf(key))}>
      <TabList className={css['tabs'] ?? ''} aria-label={LABELS.classSettings}>
        {classTabs().map(({ id, name }) => (
          <Tab key={id} id={id} className={css['tab'] ?? ''}>
            {name}
          </Tab>
        ))}
      </TabList>
      <TabPanel id={tab} className={css['panel'] ?? ''} data-wide={tab === 'students' || undefined}>
        {Built ? (
          <Built {...given} />
        ) : (
          <Card title={classTabs().find(({ id }) => id === tab)?.name ?? ''}>
            <p>{LABELS.notBuilt}</p>
            <a className={css['link']} href={given.today}>
              {LABELS.openInToday}
            </a>
          </Card>
        )}
      </TabPanel>
    </Tabs>
  );
}
