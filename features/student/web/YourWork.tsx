import type { Ref } from 'react';
import type { AssessmentId } from '../../../data-api/ids.ts';
import { readPieceFeedback } from '../../../data-api/pieceFeedback.ts';
import { readHandedIn } from '../../../data-api/studentHandIns.ts';
import { useCalm } from '../../../data-api/useCalm.ts';
import { LABELS } from '../model/labels.ts';
import type { YourCompetencies } from '../model/overview.ts';
import { PIECE_FILTERS } from '../model/pieces.ts';
import type { OpenPiece } from '../model/yourWork.ts';
import { readYourWork } from '../model/yourWork.ts';
import { Feedback } from './Feedback.tsx';
import { HandedIn } from './HandedIn.tsx';
import { Score, StatusPill } from './PieceMarks.tsx';
import { ShowChips } from './ShowChips.tsx';
import type { OverviewView } from './useOverviewView.ts';
import { useWays } from './ways.ts';
import css from './YourWork.module.css';

/** Every piece, already open to read, and the chips that narrow it. */
export function YourWork(props: {
  readonly ref: Ref<HTMLElement>;
  readonly view: OverviewView;
  readonly competencies: YourCompetencies | null;
  readonly flashing: AssessmentId | null;
}) {
  const { view, competencies } = props;
  const { classId, studentId, isWhole } = useWays();
  const { filter, competency, narrow } = view;
  const work = useCalm(() => readYourWork(classId, studentId, filter, competency ?? ''));
  const name = competencies?.groups.flatMap(({ bars }) => bars).find(({ id }) => id === competency)?.name;
  return (
    <section ref={props.ref} className={css['work']}>
      <header className={css['head']}>
        <h3>{LABELS.allYourWork}</h3>
        <ShowChips chips={PIECE_FILTERS} chosen={filter} onChoose={to => narrow({ filter: to })} />
        {competency && (
          <button
            type="button"
            className={css['only']}
            aria-label={`Only ${name ?? LABELS.competency}: show all work`}
            onClick={() => narrow({ competency: null })}
          >
            {name ?? LABELS.competency} <span aria-hidden>✕</span>
          </button>
        )}
      </header>
      <div className={css['pieces']}>
        {work.map(piece => (
          <Piece key={piece.id} piece={piece} isFlashing={piece.id === props.flashing} />
        ))}
        {!work.length && isWhole && <p className={css['none']}>{LABELS.nothingHere}</p>}
      </div>
    </section>
  );
}

function Piece({ piece, isFlashing }: { readonly piece: OpenPiece; readonly isFlashing: boolean }) {
  const { classId, studentId, assessmentPage } = useWays();
  const { id, title, status, task } = piece;
  const isMissing = status === 'missing';
  const feedback = useCalm(() => readPieceFeedback(classId, studentId, id));
  const hasWork = useCalm(() => !isMissing && readHandedIn(classId, studentId, id) !== null);
  const isRead = Boolean(feedback.comment || feedback.rows.length || task);
  return (
    <article className={css['piece']} data-piece={id} data-flash={isFlashing || undefined}>
      <header className={css['about']}>
        <div className={css['title']}>
          <h4>
            {title}
            <StatusPill status={status} />
          </h4>
          <p>{piece.about}</p>
        </div>
        {/* The teacher's own: it shows when the piece is pointed at. */}
        <a className={css['open']} href={assessmentPage(id)}>
          {isMissing ? LABELS.enterScore : LABELS.openInAssignments}
        </a>
        <Score score={piece.score} gain={piece.gain} />
      </header>
      {(hasWork || isRead) && (
        <div className={css['body']} data-work={hasWork || undefined}>
          {hasWork && <HandedIn id={id} title={title} />}
          {isRead && (
            <div className={css['read']}>
              <Feedback feedback={feedback} />
              {task && <p className={css['task']}>{task}</p>}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
