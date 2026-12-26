import { Segments } from '../../../ui/Segments.tsx';
import type { Cell } from '../../../data-api/marks.ts';
import { pickWindow } from '../../../data-api/readings.ts';
import { isRepeatPress } from '../../../ui/isRepeatPress.ts';
import { markPicked, statusPicked } from '../model/act.ts';
import type { GraderShown } from '../model/grader.ts';
import { LABELS } from '../model/labels.ts';
import { Benchmark } from './Benchmark.tsx';
import { Cards } from './Cards.tsx';
import { Drawn } from './Drawn.tsx';
import { GroupMembers, SeparateFrom } from './GroupMembers.tsx';
import { ReflectionCard } from './ReflectionCard.tsx';
import { ReportNote } from './ReportNote.tsx';
import { RevisionCard } from './RevisionCard.tsx';
import { Score } from './Score.tsx';
import type { Grading } from './useGrader.ts';
import css from './Work.module.css';

export interface WorkProps {
  readonly grading: Grading;
  readonly shown: GraderShown;
  /** Inside the page's edges. */
  readonly width: number;
  /** Each level's words show under it. */
  readonly hasWords: boolean;
}

/** What the work is graded on, under its name and the statuses. */
export function Work(props: WorkProps) {
  const { shown } = props;
  return (
    <>
      <Head {...props} />
      {shown.note && <div className={css['quiz']}>{props.grading.quizLine(shown.cell)}</div>}
      {shown.revision && <RevisionCard revision={shown.revision} />}
      {shown.reflections.map(reflection => (
        <ReflectionCard key={reflection.id} reflection={reflection} answers={props.grading.answers} />
      ))}
      {shown.separateFrom && (
        <SeparateFrom words={shown.separateFrom} studentId={shown.cell.studentId} grading={props.grading} />
      )}
      {shown.notHere ? (
        <p className={css['notHere']}>{shown.notHere}</p>
      ) : (
        <div className={css['graded']} data-locked={shown.isLocked || undefined}>
          <Graded {...props} />
        </div>
      )}
      {shown.group && <GroupMembers grading={props.grading} cell={shown.cell} group={shown.group} />}
      {shown.reportNote && (
        <ReportNote key={shown.cell.studentId} grading={props.grading} cell={shown.cell} note={shown.reportNote} />
      )}
    </>
  );
}

/** A group has no statuses, and keeps their room. */
function Head({ grading, shown }: WorkProps) {
  const { cell, benchmark, statuses } = shown;
  return (
    <div className={css['head']}>
      {benchmark ? (
        <div className={css['windows']}>
          <Segments
            label={LABELS.benchmarkWindow}
            kind="toggles"
            segments={benchmark.windows.map(({ key, name }) => ({ id: key, name }))}
            chosen={benchmark.window}
            onChoose={window => pickWindow(cell.assessmentId, window)}
          />
          <span className={css['noGrade']}>{LABELS.noGrade}</span>
        </div>
      ) : (
        <h2 className={css['heading']} title={shown.heading}>
          {shown.heading}
        </h2>
      )}
      {statuses.length > 0 && (
        <div className={css['statuses']}>
          <Segments
            label={LABELS.status}
            kind="toggles"
            segments={statuses.map(({ status, label }) => ({ id: status, name: label }))}
            chosen={statuses.find(({ isOn }) => isOn)?.status ?? 'none'}
            onChoose={(status, press) =>
              !isRepeatPress(press) && status !== 'none' && grading.tell(statusPicked(cell, status))
            }
          />
        </div>
      )}
    </div>
  );
}

function Graded(props: WorkProps) {
  const { grading, shown } = props;
  const { cell, isLocked, score, complete, benchmark } = shown;
  // Afresh for each student: a box's own Undo must not bring back what was typed for the last one.
  if (score) return <Score key={cell.studentId} grading={grading} shown={shown} score={score} />;
  if (benchmark) return <Benchmark key={cell.studentId} grading={grading} shown={shown} benchmark={benchmark} />;
  if (complete) return <Complete cell={cell} isLocked={isLocked} complete={complete} tell={grading.tell} />;
  return <Cards {...props} />;
}

interface CompleteProps {
  readonly cell: Cell;
  readonly isLocked: boolean;
  readonly complete: NonNullable<GraderShown['complete']>;
  readonly tell: Grading['tell'];
}

function Complete({ cell, isLocked, complete, tell }: CompleteProps) {
  const button = (is: 'complete' | 'incomplete', level: number) => (
    <button
      type="button"
      className={css['mark']}
      data-level={complete === is ? level : undefined}
      aria-pressed={complete === is}
      aria-disabled={isLocked}
      onClick={event => !isRepeatPress(event) && tell(markPicked(cell, is === 'complete'))}
    >
      <span className={css['sign']} data-level={level}>
        <Drawn name={is === 'complete' ? 'tick' : 'cross'} size={12} />
      </span>
      {LABELS[is]}
    </button>
  );
  return (
    <div className={css['box']}>
      <div>
        <h3 className={css['name']}>{LABELS.mark}</h3>
        <p className={css['hint']}>{LABELS.markHint}</p>
      </div>
      <div role="group" aria-label={LABELS.mark} className={css['marks']}>
        {button('complete', 3)}
        {button('incomplete', 1)}
      </div>
    </div>
  );
}
