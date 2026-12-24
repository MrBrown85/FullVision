import type { ComponentProps, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { noteOpened, readClassesIn, readEveryClass } from '../../../data-api/classDetails.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { LABELS } from '../model/labels.ts';
import type { TabId } from '../model/tabs.ts';
import { classTabs, tabOf } from '../model/tabs.ts';
import { readClassHeader } from '../model/words.ts';
import { ClassActions } from './ClassActions.tsx';
import { ClassList } from './ClassList.tsx';
import css from './ClassSettings.module.css';
import { CompetenciesTab } from './CompetenciesTab.tsx';
import { DetailsTab } from './DetailsTab.tsx';
import { GradingTab } from './GradingTab.tsx';
import { NewClass } from './NewClass.tsx';
import { NotRead } from './NotRead.tsx';
import { ReflectTab } from './ReflectTab.tsx';
import { RestoreBox } from './RestoreBox.tsx';
import { StudentPageTab } from './StudentPageTab.tsx';
import { StudentsTab } from './StudentsTab.tsx';
import type { Looking, Say, TabProps } from './TabProps.ts';
import { TermsTab } from './TermsTab.tsx';

/** The tabs built here. The others say so, and open today's. */
const BUILT: Partial<Record<TabId, (props: TabProps) => ReactNode>> = {
  details: DetailsTab,
  students: StudentsTab,
  'student-page': StudentPageTab,
  questionnaires: ReflectTab,
  terms: TermsTab,
  grading: GradingTab,
  competencies: CompetenciesTab,
};

/** Those that take all the room there is. */
const WIDE: readonly TabId[] = ['students', 'student-page', 'grading', 'competencies'];

interface Props {
  readonly of: ClassDetails;
  readonly tab: TabId;
  readonly onGo: (classId: ClassId, tab: TabId) => void;
  readonly onOpenGradebook: (classId: ClassId) => void;
  readonly onOpenStudent: (classId: ClassId, studentId: StudentId) => void;
  readonly onGuard: TabProps['onGuard'];
  readonly onStep: TabProps['onStep'];
  readonly onNew: () => void;
  /** The class on screen was taken away again: back to the open one. */
  readonly onGone: () => void;
  readonly todayAt: (path: string, asks?: Readonly<Record<string, string>>) => string;
}

/** Class Settings, on one class. Looking at a class here opens it nowhere else. */
export function ClassSettings({ of, tab, onGo, todayAt, ...props }: Props) {
  const all = useDoor(() => String(readEveryClass().map(({ id }) => id)));
  // Again when the server's list brings a class this device didn't have.
  useEffect(() => {
    readClassesIn(of.id).catch(reportError);
  }, [of.id, all]);
  const today = todayAt('/dashboard', { manage: tab, class: of.id });
  useEffect(() => noteOpened(of.id), [of.id]);
  const [looking, onLook] = useState<Looking>({ find: '', order: 'lastName' });
  const [isRestoring, setIsRestoring] = useState(false);
  const { box, ask } = useQuestion();
  const { message, say } = useMessage();
  const open = (id: ClassId) => onGo(id, 'details');
  const onOpenStudent = (id: StudentId) => props.onOpenStudent(of.id, id);
  const onTab = (to: TabId) => onGo(of.id, to);
  const { onGuard, onStep } = props;
  const given = { of, today, looking, onLook, ask, say, onOpenStudent, onTab, onGuard, onStep };
  return (
    <div className={css['page']}>
      <ClassList
        chosen={of.id}
        onChoose={id => onGo(id, tab)}
        onNew={props.onNew}
        onRestore={() => setIsRestoring(true)}
      />
      <section className={css['class']} aria-labelledby="class-settings-name">
        <Head
          {...{ of, ask, say }}
          onOpenGradebook={props.onOpenGradebook}
          onGone={props.onGone}
          onStay={() => onGo(of.id, tab)}
          onOpen={open}
        />
        {of.students !== null && <ClassTabs key={of.firstId} tab={tab} {...given} />}
      </section>
      {isRestoring && (
        <RestoreBox onOpen={open} onRefused={props.onGone} say={say} onClose={() => setIsRestoring(false)} />
      )}
      {box}
      {message}
    </div>
  );
}

type HeadProps = ComponentProps<typeof ClassActions> & Pick<Props, 'onOpenGradebook'>;

/** The class's name and counts, and what can be done with it. */
function Head({ of, onOpenGradebook, ...acts }: HeadProps) {
  return (
    <header className={css['head']}>
      <div className={css['heading']}>
        <h1 id="class-settings-name" className={css['name']}>
          {of.name}
        </h1>
        {of.students === null ? <NotRead key={of.id} classId={of.id} problem={of.problem} /> : <Line of={of} />}
      </div>
      <div className={css['actions']}>
        <button type="button" className={css['button']} onClick={() => onOpenGradebook(of.id)}>
          {LABELS.openGradebook}
        </button>
        <ClassActions key={of.firstId} of={of} {...acts} />
      </div>
    </header>
  );
}

/** What was just done, at the foot of the page, with Undo when it can be taken back. */
function useMessage(): { readonly message: ReactNode; readonly say: Say } {
  const [said, setSaid] = useState<{ words: string; onUndo: (() => void) | undefined; turn: number } | null>(null);
  const say: Say = (words, onUndo) => setSaid(was => ({ words, onUndo, turn: (was?.turn ?? 0) + 1 }));
  const undo = said?.onUndo;
  const message = said && (
    <UndoMessage
      key={said.turn}
      words={said.words}
      onUndo={
        undo &&
        (() => {
          undo();
          setSaid(null);
        })
      }
      onGone={() => setSaid(null)}
    />
  );
  return { message, say };
}

/** New Class, beside the class list. */
export function NewClassPage(props: {
  readonly onChoose: (classId: ClassId) => void;
  readonly onMade: (classId: ClassId) => void;
  readonly onCancel: () => void;
  readonly step: 1 | 2;
  readonly onStep: (step: 1 | 2) => void;
}) {
  const { box, ask } = useQuestion();
  const { message, say } = useMessage();
  const [isRestoring, setIsRestoring] = useState(false);
  return (
    <div className={css['page']}>
      <ClassList chosen={null} onChoose={props.onChoose} onNew={() => {}} onRestore={() => setIsRestoring(true)} />
      <section className={css['class']} aria-label={LABELS.newClassName}>
        <NewClass {...props} ask={ask} say={say} />
      </section>
      {isRestoring && (
        <RestoreBox
          onOpen={props.onChoose}
          onRefused={props.onCancel}
          say={say}
          onClose={() => setIsRestoring(false)}
        />
      )}
      {box}
      {message}
    </div>
  );
}

function Line({ of }: { readonly of: ClassDetails }) {
  const line = useDoor(() => readClassHeader(of.id));
  return (
    <p className={css['line']}>
      {line}
      {of.archived && <span className={css['archived']}>{LABELS.archived}</span>}
    </p>
  );
}

function ClassTabs({ tab, ...given }: TabProps & { readonly tab: TabId }) {
  const Built = BUILT[tab];
  return (
    <Tabs selectedKey={tab} onSelectionChange={key => given.onTab(tabOf(key))}>
      <TabList className={css['tabs'] ?? ''} aria-label={LABELS.classSettings}>
        {classTabs().map(({ id, name }) => (
          <Tab key={id} id={id} className={css['tab'] ?? ''}>
            {name}
          </Tab>
        ))}
      </TabList>
      <TabPanel id={tab} className={css['panel'] ?? ''} data-wide={WIDE.includes(tab) || undefined}>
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
