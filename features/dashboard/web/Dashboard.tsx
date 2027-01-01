import type { ReactNode } from 'react';
import { useState } from 'react';
import { readEveryQuestion } from '../../../data-api/asking.ts';
import { readPicker } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { lookForWork } from '../../../data-api/work.ts';
import { ClassPicker } from '../../../ui/ClassPicker.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import hidden from '../../../ui/Hidden.module.css';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { firstWaiting } from '../model/inbox.ts';
import { LABELS } from '../model/labels.ts';
import { OldPhotos } from './OldPhotos.tsx';
import { QuestionsCard } from './Questions.tsx';
import { Card, CardText, ReportCard } from './Card.tsx';
import css from './Dashboard.module.css';
import type { RowActs } from './MiddleRow.tsx';
import { MiddleRow } from './MiddleRow.tsx';
import { Students } from './Students.tsx';
import type { CompetenciesOpen } from './useCompetenciesOpen.ts';
import { useCompetenciesOpen } from './useCompetenciesOpen.ts';
import { useDashboard } from './useDashboard.ts';
import type { PicksKept } from './usePicks.ts';

/** Where the page leads. The app knows the addresses. */
export interface Ways {
  readonly gradebook: string;
  readonly narrowedTo: (students: readonly StudentId[], assessments: readonly AssessmentId[]) => string;
  readonly toGrade: string;
  readonly toReturn: string;
  readonly settings: string;
  readonly settingsOf: (id: ClassId) => string;
  readonly addStudents: string;
  readonly writeComments: string;
  readonly student: (id: StudentId, tab?: string) => string;
  readonly assignments: string;
  readonly assignment: (id: AssessmentId) => string;
  /** The work on one assessment, side by side; and the groups asking to work together on it. */
  readonly workWall: (id: AssessmentId) => string;
  /** The same, on the grades waiting to be returned. */
  readonly returnWall: (id: AssessmentId) => string;
  readonly groups: (id: AssessmentId) => string;
  readonly quiz: (id: AssessmentId) => string;
  /** The Gradebook on one competency, and on these students when there are any. */
  readonly onCompetency: (id: CompetencyId, students: readonly StudentId[]) => string;
  readonly newAssessment: (competency: string) => string;
  /** At one bulletin, at who has seen it, or with the box open: `open`, `seen` and `write`. */
  readonly bulletins: (asks: Readonly<Record<string, string>>) => string;
  readonly studentPageSettings: string;
}

interface Props extends PicksKept, RowActs {
  readonly classId: ClassId;
  /** The class menu: only while the student list, which has one, is shut. */
  readonly hasPicker: boolean;
  readonly ways: Ways;
}

type Page = ReturnType<typeof useDashboard>;

export function Dashboard(props: Props) {
  const { classId, ways } = props;
  const page = useDashboard(classId);
  const competencies = useCompetenciesOpen();
  return (
    <div className={css['page']}>
      <h1 className={hidden['heard']}>{LABELS.dashboard}</h1>
      <Toolbar {...props} competencies={page.problem ? null : competencies} />
      <div className={css['parts']}>
        <OldPhotos classId={classId} settingsOf={ways.settingsOf} />
        {page.problem ? (
          <Box title={page.problem} text={page.problemText}>
            {page.canTryAgain && (
              <button type="button" className={css['main']} onClick={trySavingAgain}>
                {SHARED.tryAgain}
              </button>
            )}
          </Box>
        ) : (
          <Cards {...props} page={page} />
        )}
        {page.hasNoStudents && (
          <Box title={LABELS.noStudents} text={LABELS.howToAdd}>
            <a className={css['main']} href={ways.addStudents}>
              {LABELS.addStudents}
            </a>
          </Box>
        )}
        {!page.problem && <MiddleRow {...props} competencies={competencies} />}
        {!page.problem && !page.toGrade?.hasInbox && <Asked {...props} />}
        {page.hasStudents && (
          <Students classId={classId} picks={props.picks} pick={props.pick} studentPage={ways.student} />
        )}
      </div>
    </div>
  );
}

function Toolbar(props: Props & { readonly competencies: CompetenciesOpen | null }) {
  const { classId, hasPicker, ways, competencies } = props;
  const classes = useDoor(() => readPicker(classId));
  return (
    <div className={css['bar']}>
      {hasPicker && <ClassPicker classes={classes} chosen={classId} open={openClass} />}
      <a className={css['settings']} href={ways.settings}>
        {LABELS.classSettings}
      </a>
      {competencies && !competencies.isOpen && (
        <button
          ref={competencies.shower}
          type="button"
          className={css['show']}
          title={LABELS.showCompetencies}
          onClick={competencies.show}
        >
          {LABELS.competencies}
          <span className={css['side']}>
            <Icon name="sidebar" />
          </span>
        </button>
      )}
    </div>
  );
}

function Cards({ classId, ways, page, onGrade, onQuiz }: Props & { readonly page: Page }) {
  const { average, toGrade, missingLate } = page;
  const { students, assessments } = missingLate;
  const missingWay = students.length ? ways.narrowedTo(students, assessments) : ways.gradebook;
  return (
    <section className={css['cards']} aria-label={LABELS.glance}>
      <Card title={LABELS.classAverage} says={average} href={ways.gradebook} />
      {toGrade && <WorkCard classId={classId} says={toGrade} href={ways.toGrade} onGrade={onGrade} onQuiz={onQuiz} />}
      <Card title={LABELS.missingAndLate} says={missingLate} href={missingWay} />
      <ReportCard says={page.nextReport} href={ways.writeComments} />
    </section>
  );
}

/** The keyboard was on the button this one stands in for. Not from anything they have gone on to. */
const keepFocus = (button: HTMLButtonElement | null): void => {
  if (document.activeElement === document.body) button?.focus({ preventScroll: true });
};

/** Brings the Inbox into view, with a ring round it for a moment. */
function showInbox(): void {
  const inbox = document.querySelector<HTMLElement>('[data-inbox]');
  inbox?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  inbox?.focus({ preventScroll: true });
  inbox?.animate([{ boxShadow: '0 0 0 3px var(--active)' }, { boxShadow: '0 0 0 3px var(--active)' }], 700);
}

/** What students ask, in a class with no Inbox to say so. */
function Asked({ classId, onAnswer }: Props) {
  const questions = useDoor(() => readEveryQuestion(classId));
  return <QuestionsCard questions={questions} onAnswer={onAnswer} />;
}

interface WorkProps extends Pick<Props, 'classId' | 'onGrade' | 'onQuiz'> {
  readonly says: NonNullable<Page['toGrade']>;
  readonly href: string;
}

/** Starts grading what waits. With nothing to grade it shows where what is left to return is. */
function gradeWaiting({ classId, onGrade, onQuiz }: WorkProps, card: HTMLElement): void {
  const first = firstWaiting(classId);
  if (!first) showInbox();
  else if ('quiz' in first) onQuiz(first.quiz);
  else onGrade(first, card);
}

/** To Grade: its number, or that the work is loading or didn't load. */
function WorkCard(props: WorkProps) {
  const { load, hasInbox } = props.says;
  // Try Again stays while it reads, and the card it brings takes its place.
  const [isAgain, setIsAgain] = useState(false);
  const isReading = load === 'reading';
  const again = (isAgain || !isReading) && (
    <button
      ref={isAgain ? keepFocus : null}
      type="button"
      className={css['again']}
      aria-disabled={isReading}
      onClick={() => {
        if (isReading) return;
        setIsAgain(true);
        lookForWork(props.classId).catch(reportError);
      }}
    >
      {LABELS.tryAgain}
    </button>
  );
  if (load === 'reading' || load === 'failed')
    return (
      <CardText title={LABELS.toGrade} text={isReading ? LABELS.loading : LABELS.notLoaded}>
        {again}
      </CardText>
    );
  return (
    // Drawn again when the last answers come, so the keyboard goes from Try Again to it.
    <Card
      key={String(load === 'partial')}
      title={LABELS.toGrade}
      says={props.says}
      href={props.href}
      onPress={hasInbox ? card => gradeWaiting(props, card) : null}
      takesFocus={isAgain}
    >
      {(load === 'partial' || load === 'more') && (
        <p className={load === 'more' ? `${css['some']} ${css['more']}` : css['some']} role="status">
          {load === 'more' ? LABELS.loading : LABELS.someNotLoaded} {load === 'partial' && again}
        </p>
      )}
    </Card>
  );
}

function Box({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <section className={css['box']}>
      <h2 className={css['title']}>{title}</h2>
      {text && <p className={css['text']}>{text}</p>}
      {children}
    </section>
  );
}
