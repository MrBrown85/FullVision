import { useEffect } from 'react';
import type { ReadingLevel } from '../../../../data-api/benchmark.ts';
import type { AssessmentId, StudentId } from '../../../../data-api/ids.ts';
import type { Status } from '../../../../data-api/marks.ts';
import type { ReadingField, WindowKey } from '../../../../data-api/readings.ts';
import { lookForReadings, pickWindow } from '../../../../data-api/readings.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { Segments } from '../../../../ui/Segments.tsx';
import { isRepeatPress } from '../../../../ui/isRepeatPress.ts';
import { statusPicked } from '../../model/act.ts';
import type { BenchmarkCard, ReadingRow } from '../../model/benchmark.ts';
import { numberLeft, readBenchmarkCard } from '../../model/benchmark.ts';
import { usePage } from '../pageContext.ts';
import { useTypedBox } from '../useTypedBox.ts';
import css from './Readings.module.css';

const HEADS = [
  'Student',
  'Words Correct',
  'Errors',
  'Accuracy',
  'ORF Level',
  'Correct',
  'Incorrect',
  'Adjusted',
  'Maze Level',
  'Status',
];

/** A reading benchmark's card: one window of the year, a row for each student, worked out as the numbers go in. */
export function Readings(props: { readonly assessmentId: AssessmentId; readonly students: readonly StudentId[] }) {
  const { assessmentId, students } = props;
  const { classId } = usePage();
  const card = useDoor(() => readBenchmarkCard(classId, assessmentId, students));
  useEffect(() => lookForReadings(classId), [classId]);
  if (!card) return null;
  return (
    <div className={css['card']} data-grading>
      <Top assessmentId={assessmentId} card={card} />
      <div className={css['scroll']}>
        <table className={css['table']}>
          <thead>
            <tr>
              {HEADS.map(head => (
                <th key={head} scope="col">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {card.rows.map(row => (
              <RowOf key={row.studentId} assessmentId={assessmentId} window={card.window} row={row} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Which window shows, how many are tested, and how many are at each level. */
const Top = ({ assessmentId, card }: { readonly assessmentId: AssessmentId; readonly card: BenchmarkCard }) => (
  <>
    <div className={css['bar']}>
      <Segments
        label="Benchmark window"
        kind="tabs"
        segments={card.windows.map(({ key, name }) => ({ id: key, name }))}
        chosen={card.window}
        onChoose={key => pickWindow(assessmentId, key)}
      />
      <span>{card.tested}</span>
      <span className={css['counts']}>Doesn’t count toward grades</span>
    </div>
    <div className={css['tallies']}>
      {card.tallies.map(({ name, counts }) => (
        <div key={name}>
          <b>{name}</b>
          {counts.map(({ count, ...level }) => (
            <span key={level.name}>
              <LevelChip level={level} /> <b>{count}</b>
            </span>
          ))}
        </div>
      ))}
      <p>{card.cuts}</p>
    </div>
  </>
);

/** The lowest level is 1, as the marks' colours are. */
const LevelChip = ({ level }: { readonly level: ReadingLevel }) => (
  <span className={css['level']} data-level={level.level}>
    {level.name}
  </span>
);

function RowOf(props: { readonly assessmentId: AssessmentId; readonly window: WindowKey; readonly row: ReadingRow }) {
  const { assessmentId, window, row } = props;
  const { classId, tell } = usePage();
  const { studentId, name, readings, isLocked } = row;
  const cell = { classId, assessmentId, studentId };
  const box = (field: ReadingField, spoken: string) => (
    <td>
      <NumberBox
        id={`${field}|${window}|${assessmentId}|${studentId}`}
        text={readings.numbers[field]}
        label={`${spoken}, ${name}`}
        isOff={isLocked}
        onLeave={text => tell(numberLeft(cell, window, field, text))}
      />
    </td>
  );
  return (
    <tr data-locked={isLocked || undefined}>
      <th scope="row">{name}</th>
      {box('orfWrc', 'Words correct')}
      {box('orfErrors', 'Errors')}
      <td>{readings.accuracy}</td>
      <td>{readings.fluency && <LevelChip level={readings.fluency} />}</td>
      {box('mazeCorrect', 'Maze correct')}
      {box('mazeIncorrect', 'Maze incorrect')}
      <td>{readings.adjusted}</td>
      <td>{readings.maze && <LevelChip level={readings.maze} />}</td>
      <td className={css['statuses']}>
        {(['excused', 'missing'] as const).map((status: Status) => (
          <button
            key={status}
            type="button"
            tabIndex={-1}
            aria-label={`${SHARED[status]}, ${name}`}
            aria-pressed={row.status === status}
            onClick={event => !isRepeatPress(event) && tell(statusPicked(cell, status))}
          >
            {SHARED[status]}
          </button>
        ))}
      </td>
    </tr>
  );
}

function NumberBox(props: {
  readonly id: string;
  readonly text: string;
  readonly label: string;
  readonly isOff: boolean;
  readonly onLeave: (text: string) => void;
}) {
  const box = useTypedBox(props.id, props.text, props.onLeave);
  return (
    <input
      className={css['number']}
      inputMode="numeric"
      autoComplete="off"
      aria-label={props.label}
      disabled={props.isOff}
      value={box.value}
      onChange={box.onChange}
      onBlur={box.onBlur}
      onKeyDown={({ key }) => key === 'Enter' && box.leave()}
    />
  );
}
