import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { readAssessments } from '../../../data-api/assessments.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readClassAgain, readClassesIn } from '../../../data-api/classDetails.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { TabId } from '../model/tabs.ts';
import { TABS, tabOf } from '../model/tabs.ts';
import { classHeader } from '../model/words.ts';
import { ClassList } from './ClassList.tsx';
import css from './ClassSettings.module.css';
import { DetailsTab } from './DetailsTab.tsx';

/** What every tab is given. The class is read, and a new one starts the tab afresh. */
export interface TabProps {
  readonly of: ClassDetails;
  /** Today's Class Settings, on this class and tab. */
  readonly today: string;
}

/** The tabs built here. The others say so, and open today's. */
const BUILT: Partial<Record<TabId, (props: TabProps) => ReactNode>> = { details: DetailsTab };

interface Props {
  readonly of: ClassDetails;
  readonly tab: TabId;
  readonly onGo: (classId: ClassId, tab: TabId) => void;
  readonly onOpenGradebook: (classId: ClassId) => void;
  readonly todayAt: (path: string, asks?: Readonly<Record<string, string>>) => string;
}

/** Class Settings, on one class. Looking at a class here opens it nowhere else. */
export function ClassSettings({ of, tab, onGo, onOpenGradebook, todayAt }: Props) {
  useEffect(() => {
    readClassesIn(of.id).catch(reportError);
  }, [of.id]);
  const today = todayAt('/dashboard', { manage: tab, class: of.id });
  return (
    <div className={css['page']}>
      <ClassList chosen={of.id} onChoose={id => onGo(id, tab)} todayAt={todayAt} />
      <section className={css['class']} aria-labelledby="class-settings-name">
        <header className={css['head']}>
          <div className={css['heading']}>
            <h1 id="class-settings-name" className={css['name']}>
              {of.name}
            </h1>
            {of.students === null ? <NotRead of={of} /> : <Line of={of} />}
          </div>
          {of.archived ? (
            <a className={css['button']} href={todayAt('/gradebook', { course: of.id })}>
              Open Gradebook
            </a>
          ) : (
            <button type="button" className={css['button']} onClick={() => onOpenGradebook(of.id)}>
              Open Gradebook
            </button>
          )}
          {/* TEMPORARY until 2027-06-30: Class Actions' own menu takes the link's place. */}
          <a
            className={css['more']}
            href={today}
            aria-label="Class Actions"
            title="Class Actions, in Today’s FullVision"
          >
            <Icon name="more" />
          </a>
        </header>
        {of.students !== null && (
          <ClassTabs key={of.id} of={of} tab={tab} onTab={next => onGo(of.id, next)} today={today} />
        )}
      </section>
    </div>
  );
}

function Line({ of }: { readonly of: ClassDetails }) {
  const assessments = useDoor(() => readAssessments(of.id)).length;
  const { folders, loose } = useDoor(() => readCompetencies(of.id));
  const competencies = folders.reduce((sum, folder) => sum + folder.competencies.length, loose.length);
  return (
    <p className={css['line']}>
      {classHeader(of, assessments, competencies)}
      {of.archived && <span className={css['archived']}>Archived</span>}
    </p>
  );
}

function NotRead({ of }: { readonly of: ClassDetails }) {
  if (!of.problem)
    return (
      <p role="status" className={css['line']}>
        Loading this class…
      </p>
    );
  return (
    <div role="alert" className={css['problem']}>
      <p>{of.problem}</p>
      <button type="button" className={css['button']} onClick={() => void readClassAgain(of.id).catch(reportError)}>
        Try Again
      </button>
    </div>
  );
}

function ClassTabs({ tab, onTab, ...given }: TabProps & { readonly tab: TabId; readonly onTab: (tab: TabId) => void }) {
  const Built = BUILT[tab];
  return (
    <Tabs selectedKey={tab} onSelectionChange={key => onTab(tabOf(key))}>
      <TabList className={css['tabs'] ?? ''} aria-label="Class Settings">
        {TABS.map(({ id, name }) => (
          <Tab key={id} id={id} className={css['tab'] ?? ''}>
            {name}
          </Tab>
        ))}
      </TabList>
      <TabPanel id={tab} className={css['panel'] ?? ''}>
        {Built ? (
          <Built {...given} />
        ) : (
          <div className={css['card']}>
            <p>This tab isn’t in the new FullVision yet.</p>
            <a className={css['link']} href={given.today}>
              Open It in Today’s FullVision
            </a>
          </div>
        )}
      </TabPanel>
    </Tabs>
  );
}
