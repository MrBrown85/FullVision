import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { readAssessments } from '../../../data-api/assessments.ts';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readClassesIn, readEveryClass } from '../../../data-api/classDetails.ts';
import { readCompetencies } from '../../../data-api/competencies.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readClassAgain } from '../../../data-api/readAgain.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../../../ui/labels.ts';
import { CLASS_NOT_READ } from '../../../data-api/notRead.ts';
import type { TabId } from '../model/tabs.ts';
import { TABS, tabOf } from '../model/tabs.ts';
import { classHeader } from '../model/words.ts';
import { ClassList } from './ClassList.tsx';
import css from './ClassSettings.module.css';
import { DetailsTab } from './DetailsTab.tsx';
import type { TabProps } from './TabProps.ts';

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
  const all = useDoor(() => String(readEveryClass().map(({ id }) => id)));
  // Again when the server's list brings a class this device didn't have.
  useEffect(() => {
    readClassesIn(of.id).catch(reportError);
  }, [of.id, all]);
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
            {of.students === null ? <NotRead key={of.id} of={of} /> : <Line of={of} />}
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
          <ClassTabs key={of.firstId} of={of} tab={tab} onTab={next => onGo(of.id, next)} today={today} />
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
  const [isTrying, setIsTrying] = useState(false);
  const readAgain = async () => {
    if (isTrying) return;
    setIsTrying(true);
    await readClassAgain(of.id).finally(() => setIsTrying(false));
  };
  if (!of.problem)
    return (
      <p role="status" className={css['line']}>
        Loading this class…
      </p>
    );
  const { title, hint } = CLASS_NOT_READ[of.problem];
  return (
    <div role="alert" className={css['problem']}>
      <div className={css['why']}>
        <p className={css['title']}>{title}</p>
        {hint && <p>{hint}</p>}
      </div>
      <button
        type="button"
        className={css['button']}
        aria-disabled={isTrying}
        onClick={() => void readAgain().catch(reportError)}
      >
        {isTrying ? LABELS.tryingAgain : LABELS.tryAgain}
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
      <TabPanel id={tab}>
        {Built ? (
          <Built {...given} />
        ) : (
          <Card title={TABS.find(({ id }) => id === tab)?.name ?? ''}>
            <p>This tab isn’t in the new FullVision yet.</p>
            <a className={css['link']} href={given.today}>
              Open It in Today’s FullVision
            </a>
          </Card>
        )}
      </TabPanel>
    </Tabs>
  );
}
