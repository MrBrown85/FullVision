import type { ReactNode } from 'react';
import { readPicker } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { openClass } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { GradingStart } from '../../../data-api/work.ts';
import { lookForWork } from '../../../data-api/work.ts';
import { Picker } from '../../../ui/Picker.tsx';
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
  /** Opens a page of this app without loading it again. */
  readonly onOpen: (href: string) => void;
  readonly onGrade: (start: GradingStart, card: HTMLElement) => void;
}

export function Dashboard(props: Props) {
  const { classId, ways } = props;
  const page = useDashboard(classId);
  return (
    <div className={css['page']}>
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
      {hasPicker && (
        <Picker
          label="Select course"
          choices={classes}
          chosen={classId}
          onChoose={id => {
            openClass(id).catch(reportError);
          }}
        />
      )}
      <a className={css['settings']} href={ways.settings}>
        {LABELS.classSettings}
      </a>
    </div>
  );
}

function Cards({ classId, ways, page, onOpen, onGrade }: Props & { readonly page: ReturnType<typeof useDashboard> }) {
  const { average, toGrade, missingLate } = page;
  const { students, assessments } = missingLate;
  const missingWay = students.length ? ways.narrowedTo(students, assessments) : ways.gradebook;
  const start = toGrade?.start;
  return (
    <section className={css['cards']} aria-label={LABELS.glance}>
      <Card title={LABELS.classAverage} says={average} href={ways.gradebook} onPress={() => onOpen(ways.gradebook)} />
      {toGrade?.load === 'ready' && (
        <Card
          title={LABELS.toGrade}
          says={toGrade}
          href={ways.toGrade}
          onPress={start ? card => onGrade(start, card) : null}
        />
      )}
      {toGrade && toGrade.load !== 'ready' && (
        <CardText title={LABELS.toGrade} text={toGrade.load === 'failed' ? LABELS.notLoaded : LABELS.loading}>
          {toGrade.load === 'failed' && (
            <button
              type="button"
              className={css['again']}
              onClick={() => {
                lookForWork(classId).catch(reportError);
              }}
            >
              {LABELS.tryAgain}
            </button>
          )}
        </CardText>
      )}
      <Card title={LABELS.missingAndLate} says={missingLate} href={missingWay} onPress={() => onOpen(missingWay)} />
    </section>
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
