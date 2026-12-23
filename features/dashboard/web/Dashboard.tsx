import type { ReactNode } from 'react';
import { useState } from 'react';
import { readPicker } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { GradingStart } from '../../../data-api/work.ts';
import { lookForWork } from '../../../data-api/work.ts';
import { ClassPicker } from '../../../ui/ClassPicker.tsx';
import hidden from '../../../ui/Hidden.module.css';
import { LABELS } from '../model/labels.ts';
import { Card, CardText } from './Card.tsx';
import css from './Dashboard.module.css';
import { useDashboard } from './useDashboard.ts';

/** Where the page leads. The app knows the addresses. */
export interface Ways {
  readonly gradebook: string;
  readonly narrowedTo: (students: readonly StudentId[], assessments: readonly AssessmentId[]) => string;
  readonly toGrade: string;
  readonly settings: string;
  readonly addStudents: string;
  readonly today: string;
}

interface Props {
  readonly classId: ClassId;
  /** The class menu: only while the student list, which has one, is shut. */
  readonly hasPicker: boolean;
  readonly ways: Ways;
  /** Opens a page of this app without loading it again. `card` is `lastCard` when they come back. */
  readonly onOpen: (href: string, card: string) => void;
  readonly lastCard: string | undefined;
  readonly onGrade: (start: GradingStart, card: HTMLElement) => void;
}

type Page = ReturnType<typeof useDashboard>;

export function Dashboard(props: Props) {
  const { classId, ways } = props;
  const page = useDashboard(classId);
  return (
    <div className={css['page']}>
      <h1 className={hidden['heard']}>{LABELS.dashboard}</h1>
      <Toolbar {...props} />
      <div className={css['parts']}>
        {page.problem ? <Box title={page.problem} /> : <Cards {...props} page={page} />}
        {!page.problem && !page.hasStudents && (
          <Box title={LABELS.noStudents} text={LABELS.howToAdd}>
            <a className={css['main']} href={ways.addStudents}>
              {LABELS.addStudents}
            </a>
          </Box>
        )}
        <p className={css['elsewhere']}>
          {LABELS.elsewhere} <a href={ways.today}>{LABELS.openToday}</a>
        </p>
      </div>
    </div>
  );
}

function Toolbar({ classId, hasPicker, ways }: Props) {
  const classes = useDoor(() => readPicker(classId));
  return (
    <div className={css['bar']}>
      {hasPicker && <ClassPicker classes={classes} chosen={classId} open={openClass} />}
      <a className={css['settings']} href={ways.settings}>
        {LABELS.classSettings}
      </a>
    </div>
  );
}

function Cards({ classId, ways, page, onOpen, onGrade, lastCard }: Props & { readonly page: Page }) {
  const { average, toGrade, missingLate } = page;
  const { students, assessments } = missingLate;
  const missingWay = students.length ? ways.narrowedTo(students, assessments) : ways.gradebook;
  const opens = (title: string, href: string) => ({
    title,
    href,
    onPress: () => onOpen(href, title),
    takesFocus: lastCard === title,
  });
  return (
    <section className={css['cards']} aria-label={LABELS.glance}>
      <Card {...opens(LABELS.classAverage, ways.gradebook)} says={average} />
      {toGrade && <WorkCard classId={classId} says={toGrade} href={ways.toGrade} onGrade={onGrade} />}
      <Card {...opens(LABELS.missingAndLate, missingWay)} says={missingLate} />
    </section>
  );
}

/** To Grade: its number, or that the work is loading or didn't load. */
function WorkCard(props: {
  readonly classId: ClassId;
  readonly says: NonNullable<Page['toGrade']>;
  readonly href: string;
  readonly onGrade: Props['onGrade'];
}) {
  const { load, start } = props.says;
  // Try Again stays while it reads, and the card it brings takes its place.
  const [isAgain, setIsAgain] = useState(false);
  const isReading = load === 'reading';
  if (load === 'ready')
    return (
      <Card
        title={LABELS.toGrade}
        says={props.says}
        href={props.href}
        onPress={start && (card => props.onGrade(start, card))}
        takesFocus={isAgain}
      />
    );
  const readAgain = () => {
    if (isReading) return;
    setIsAgain(true);
    lookForWork(props.classId).catch(reportError);
  };
  return (
    <CardText title={LABELS.toGrade} text={isReading ? LABELS.loading : LABELS.notLoaded}>
      {(isAgain || !isReading) && (
        <button type="button" className={css['again']} aria-disabled={isReading} onClick={readAgain}>
          {LABELS.tryAgain}
        </button>
      )}
    </CardText>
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
