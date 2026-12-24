import type { PieceFeedback } from '../../../data-api/pieceFeedback.ts';
import { LABELS } from '../model/labels.ts';
import css from './Feedback.module.css';
import { LevelPill } from './LevelPill.tsx';

/** What the teacher gave and wrote on a piece, to read at a glance: the comment first, then each criterion. */
export function Feedback({ feedback }: { readonly feedback: PieceFeedback }) {
  const { comment, rows, isSinglePoint } = feedback;
  const hasWords = rows.some(row => row.comment || row.beyond);
  return (
    <>
      {comment && <p className={css['comment']}>{comment}</p>}
      {rows.length > 0 && (
        <ul className={css['rows']} data-words={hasWords || undefined}>
          {rows.map((row, at) => (
            <li key={at}>
              <span className={css['name']}>{row.name}</span>
              <span>{row.score && <LevelPill text={row.score} level={row.level} />}</span>
              {hasWords && <span className={css['words']}>{isSinglePoint ? <TwoNotes {...row} /> : row.comment}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** A Single-Point Rubric's. */
const TwoNotes = ({ comment, beyond }: PieceFeedback['rows'][number]) => (
  <>
    {beyond && (
      <span>
        <b>{LABELS.wentBeyond}</b> {beyond}
      </span>
    )}
    {comment && (
      <span>
        <b>{LABELS.workOn}</b> {comment}
      </span>
    )}
  </>
);
