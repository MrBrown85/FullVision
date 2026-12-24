import type { ReactNode } from 'react';
import type {
  FeedbackObservation,
  FeedbackPiece,
  FeedbackRow,
  FeedbackRubric,
} from '../../../data-api/reportFeedback.ts';
import { monthDay } from '../model/dates.ts';
import type { PrintedFeedback } from '../model/report.ts';
import css from './Cards.module.css';
import type { Cut } from './pieces.ts';
import { within } from './pieces.ts';

/** Which card it is: each piece's in their order, then the observations. */
export const cardCount = ({ pieces, observations }: PrintedFeedback): number =>
  pieces.length + Number(observations.length > 0);

/** One card, or as much of it as goes in a column. `type`: its rubric's, in pixels. */
export function Card(props: {
  readonly feedback: PrintedFeedback;
  readonly at: number;
  readonly cut: Cut;
  readonly type: number | undefined;
}) {
  const { feedback, at, cut, type } = props;
  const piece = feedback.pieces[at];
  return (
    <section
      className={css['card']}
      style={{ '--rubric-type': type === undefined ? undefined : `${type}px` }}
      data-card
    >
      {piece ? <PieceCard piece={piece} cut={cut} /> : <Observations of={feedback.observations} cut={cut} />}
    </section>
  );
}

const Bar = (props: {
  readonly title: string;
  readonly isContinued: boolean;
  readonly number?: number | null;
  readonly about?: string;
  readonly children?: ReactNode;
}) => (
  <header className={css['bar']}>
    <div>
      <h2 className={css['title']}>
        {props.number && <span className={css['number']}>{props.number}</span>}
        {props.title}
        {props.isContinued && ' (continued)'}
      </h2>
      {props.about && <p className={css['light']}>{props.about}</p>}
    </div>
    {props.children}
  </header>
);

function PieceCard({ piece, cut }: { readonly piece: PrintedFeedback['pieces'][number]; readonly cut: Cut }) {
  const { title, number, category, day, grade, status, rubric, kind } = piece;
  const isLast = cut.to >= (rubric?.rows.length ?? 0);
  return (
    <>
      <Bar
        title={title}
        number={number}
        about={[category, monthDay(day)].filter(Boolean).join(' · ')}
        isContinued={cut.from > 0}
      >
        <div className={css['marks']}>
          {grade && <span className={css['grade']}>{grade}</span>}
          {status && <span className={css['status']}>{status}</span>}
        </div>
      </Bar>
      {rubric && <Rubric rubric={rubric} cut={cut} />}
      {isLast && (
        <div data-under={rubric ? '' : undefined}>
          {kind === 'rubric' ? <Feedback of={piece.comment} /> : <Scored piece={piece} />}
          <Recording of={piece.recording} />
        </div>
      )}
    </>
  );
}

const Feedback = ({ of }: { readonly of: readonly string[] }) =>
  of.length > 0 && (
    <div className={css['feedback']}>
      {of.map((words, i) => (
        <p key={i}>
          {i === 0 && <b>Feedback </b>}
          {words}
        </p>
      ))}
    </div>
  );

/** Points or Complete work: its score in a box beside what was written. */
function Scored({ piece }: { readonly piece: FeedbackPiece }) {
  const { kind, score, outOf, percent, isComplete, comment } = piece;
  const box =
    kind === 'points' && score ? (
      <p className={css['score']}>
        <b>{score}</b> out of {outOf}
        <br />
        {percent && `${percent} · `}Points
      </p>
    ) : isComplete !== null ? (
      <p className={css['done']} data-on={isComplete || undefined}>
        <i>{isComplete && '✓'}</i>
        {isComplete ? 'Complete' : 'Incomplete'}
      </p>
    ) : null;
  if (!box) return <Feedback of={comment} />;
  return (
    <div className={css['split']}>
      {box}
      <Feedback of={comment} />
    </div>
  );
}

function Rubric({ rubric, cut }: { readonly rubric: FeedbackRubric; readonly cut: Cut }) {
  const { name, isSinglePoint, levels, rows } = rubric;
  const heads = isSinglePoint ? ['Work On', 'Proficient Standard', 'Went Beyond'] : levels;
  const looks = isSinglePoint ? [css['workOn'], css['standard']] : [];
  return (
    <table className={css['rubric']}>
      <thead>
        <tr>
          <th>
            <div data-words>{name}</div>
          </th>
          {heads.map((head, i) => (
            <th key={head} className={looks[i]}>
              <div data-words>{head}</div>
            </th>
          ))}
        </tr>
      </thead>
      {within(rows, cut).map((row, i) => (
        <tbody key={cut.from + i} data-cut>
          {isSinglePoint ? <Standard row={row} /> : <Levels row={row} />}
        </tbody>
      ))}
    </table>
  );
}

function Levels({ row }: { readonly row: FeedbackRow }) {
  return (
    <>
      <tr>
        <th>
          <div data-words>{row.name}</div>
        </th>
        {row.levels.map(({ words, checks, isChosen }, i) => (
          <td key={i} className={isChosen ? `${css['chosen']} ${css['ticked']}` : undefined}>
            {isChosen && <span className={css['mark']}>✓{row.plusMinus}</span>}
            <div data-words>{words}</div>
            {checks.length > 0 && (
              <div className={css['checks']}>
                {checks.map((check, at) => (
                  <div key={at} className={css['check']} data-on={check.isTicked || undefined}>
                    <i>{check.isTicked && '✓'}</i>
                    <div data-words>{check.words}</div>
                  </div>
                ))}
              </div>
            )}
          </td>
        ))}
      </tr>
      {row.comment && (
        <tr>
          <td className={css['note']} colSpan={row.levels.length + 1}>
            <b>Comment</b> {row.comment}
          </td>
        </tr>
      )}
    </>
  );
}

/** A single-point rubric's row. What to work on is the comment, so it has no row of its own. */
const Standard = ({ row }: { readonly row: FeedbackRow }) => (
  <tr>
    <th>
      <div data-words>{row.name}</div>
    </th>
    <td>
      <div data-words>{row.comment}</div>
    </td>
    <td className={row.levelName ? css['chosen'] : undefined}>
      {row.levelName && <b>{row.levelName}</b>}
      <div data-words>{row.standard}</div>
    </td>
    <td>
      <div data-words>{row.wentBeyond}</div>
    </td>
  </tr>
);

function Recording({ of }: { readonly of: FeedbackPiece['recording'] }) {
  if (!of) return null;
  const lines = (said: typeof of.comments) =>
    said.map(({ at, words, about }, i) => (
      <p key={i}>
        <b>{at}</b> {words} {about && <span className={css['light']}>{about}</span>}
      </p>
    ));
  return (
    <div className={css['recording']}>
      <b>{of.line}</b>
      {lines(of.comments)}
      {of.transcript.length > 0 && <b>Transcript</b>}
      {lines(of.transcript)}
    </div>
  );
}

const Observations = ({ of, cut }: { readonly of: readonly FeedbackObservation[]; readonly cut: Cut }) => (
  <>
    <Bar title="Observations" isContinued={cut.from > 0} />
    <div>
      {within(of, cut).map(({ id, day, text, tags }) => (
        <p key={id} className={css['observation']} data-cut>
          <b>{monthDay(day)}</b> {text} {tags.length > 0 && <span className={css['light']}>{tags.join(', ')}</span>}
        </p>
      ))}
    </div>
  </>
);
