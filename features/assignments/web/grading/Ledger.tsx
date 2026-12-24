import type { ReactNode } from 'react';
import type { Scoring } from '../../../../data-api/assessments.ts';
import type { AssessmentId } from '../../../../data-api/ids.ts';
import type { Ledger as LedgerNow } from '../../../../data-api/ledger.ts';
import { readLedger } from '../../../../data-api/ledger.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import type { Unmarked } from '../../model/fill.ts';
import { askUnmarked, setUnmarked } from '../../model/fill.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import css from './Ledger.module.css';

/** Points or Complete/Incomplete work: how far marking has come over its rows, and for points how the scores stand. */
export function Ledger(props: {
  readonly assessmentId: AssessmentId;
  readonly scoring: Scoring;
  /** The class is on the page, so its counts and Set Unmarked are too. */
  readonly isClass: boolean;
  readonly children: ReactNode;
}) {
  const { assessmentId, scoring, isClass } = props;
  const { classId, openResults } = usePage();
  const ledger = useDoor(() => readLedger(classId, assessmentId));
  const results = (
    <button
      type="button"
      className={css['results']}
      onClick={event => openResults(assessmentId, event.currentTarget)}
      data-results={assessmentId}
    >
      {LABELS.classResults}
    </button>
  );
  const isPoints = scoring === 'points';
  const { figures } = ledger;
  return (
    <div className={css['ledger']} data-kind={scoring}>
      {isClass && (
        <Tally assessmentId={assessmentId} scoring={scoring} ledger={ledger} results={!isPoints && results} />
      )}
      {!isPoints && (
        <div className={css['headings']} aria-hidden="true">
          <span>{LABELS.student}</span>
          <span>{LABELS.mark}</span>
          <span>{LABELS.status}</span>
          <span>{LABELS.overallComment}</span>
        </div>
      )}
      {props.children}
      {isClass && figures && (
        <div className={css['figures']}>
          {results}
          {(['median', 'lowest', 'highest'] as const).map(each => (
            <span key={each}>
              {LABELS[each]} <b>{figures[each]}</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** "12 Marked, 5 Unmarked", and Set Unmarked. */
function Tally(props: {
  readonly assessmentId: AssessmentId;
  readonly scoring: Scoring;
  readonly ledger: LedgerNow;
  /** The way to Class Results, where it is not under the rows. */
  readonly results: ReactNode;
}) {
  const { marked, complete, incomplete, unmarked, figures } = props.ledger;
  return (
    <div className={css['tally']}>
      {props.scoring === 'points' ? (
        <Count of={marked} name={LABELS.marked} />
      ) : (
        <>
          <Count of={complete} name={LABELS.markComplete} />
          <Count of={incomplete} name={LABELS.markIncomplete} />
        </>
      )}
      <Count of={unmarked} name={LABELS.unmarked} />
      {figures && (
        <span>
          {LABELS.average} <b>{figures.average}</b>
        </span>
      )}
      {props.results}
      <SetUnmarked assessmentId={props.assessmentId} scoring={props.scoring} />
    </div>
  );
}

const Count = ({ of, name }: { readonly of: number; readonly name: string }) => (
  <span>
    <b>{of}</b> {name}
  </span>
);

/** Set Unmarked to Missing, or to Complete or full marks. Each asks first. */
function SetUnmarked({ assessmentId, scoring }: { readonly assessmentId: AssessmentId; readonly scoring: Scoring }) {
  const { classId, ask, tell } = usePage();
  const set = async (to: Unmarked) => {
    if (await ask(askUnmarked(classId, assessmentId, scoring, to)))
      tell(setUnmarked(classId, assessmentId, scoring, to));
  };
  return (
    <span className={css['sets']}>
      {(['missing', 'full'] as const).map(to => (
        <button key={to} type="button" className={css['set']} onClick={() => void set(to).catch(reportError)}>
          {askUnmarked(classId, assessmentId, scoring, to).title}
        </button>
      ))}
    </span>
  );
}
