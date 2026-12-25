import { readPieceFeedback } from '../../../data-api/pieceFeedback.ts';
import { useCalm } from '../../../data-api/useCalm.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { PieceRow as Piece } from '../model/pieces.ts';
import { Feedback } from './Feedback.tsx';
import { HandedIn } from './HandedIn.tsx';
import { Score, StatusPill } from './PieceMarks.tsx';
import css from './PieceRow.module.css';
import { useWays } from './ways.ts';

/** One piece of work as a row that opens in place. */
export function PieceRow(props: { readonly piece: Piece; readonly isOpen: boolean; readonly onToggle: () => void }) {
  const { piece, isOpen } = props;
  return (
    <div className={css['piece']} data-open={isOpen || undefined}>
      <button type="button" className={css['row']} aria-expanded={isOpen} onClick={props.onToggle}>
        <span className={css['main']}>
          <span className={css['title']}>
            {piece.title}
            <StatusPill status={piece.status} />
          </span>
          <span className={css['day']}>{piece.day}</span>
        </span>
        <Score score={piece.score} />
        <span className={css['arrow']} aria-hidden>
          ›
        </span>
      </button>
      {isOpen && <Inside piece={piece} />}
    </div>
  );
}

function Inside({ piece }: { readonly piece: Piece }) {
  const { classId, studentId, assessmentPage } = useWays();
  const { id, title, status, task, facts } = piece;
  const feedback = useCalm(() => readPieceFeedback(classId, studentId, id));
  const isBare = !task && status !== 'excused' && !feedback.comment && !feedback.rows.length;
  return (
    <div className={css['inside']}>
      <div className={css['parts']}>
        <div className={css['read']}>
          <Feedback feedback={feedback} />
          {task && (
            <div>
              <h4>{LABELS.theTask}</h4>
              <p>{task}</p>
            </div>
          )}
          {status === 'excused' && <p>{LABELS.excusedWhy}</p>}
          {isBare && <p className={css['day']}>{LABELS.nothingToRead}</p>}
        </div>
        <HandedIn id={id} title={title} />
        <dl className={css['facts']}>
          {facts.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </div>
      <footer className={css['teacher']}>
        <span>
          <Icon name="lock" /> {LABELS.onlyYou}
        </span>
        <a href={assessmentPage(id)}>
          {status === 'missing' ? LABELS.enterScoreInAssignments : LABELS.openInAssignments}
        </a>
      </footer>
    </div>
  );
}
