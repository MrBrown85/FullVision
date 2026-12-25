import type { ClassId } from '../../../data-api/ids.ts';
import { Icon } from '../../../ui/Icon.tsx';
import type { BulletinShown } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import css from './BulletinCard.module.css';
import type { Ways } from './Bulletins.tsx';
import type { CardActions } from './CardMenu.tsx';
import { CardMenu } from './CardMenu.tsx';
import { FileShown } from './Pictures.tsx';
import { SeenPanel } from './SeenPanel.tsx';

interface Props {
  readonly classId: ClassId;
  readonly card: BulletinShown;
  readonly ways: Ways;
  readonly on: CardActions;
  /** The list of who has seen it shows. */
  readonly isSeenOpen: boolean;
  readonly onSeen: () => void;
  /** What went wrong with it, until something else is done to it. */
  readonly problem: string;
  readonly onProblem: (why: string) => void;
  /** A link has just led to it. */
  readonly isArrived: boolean;
}

/** One bulletin: what it says, and what came of it. */
export function BulletinCard(props: Props) {
  const { classId, card, isSeenOpen } = props;
  const { bulletin, label, time, files } = card;
  const { id, key, kind, words, link } = bulletin;
  return (
    <article
      id={id}
      data-key={key}
      className={css['card']}
      aria-label={`${label}, ${time}`}
      tabIndex={-1}
      data-arrived={props.isArrived || undefined}
    >
      <header className={css['head']}>
        <span className={css['kind']} data-kind={kind}>
          {label}
        </span>
        <time className={css['time']}>{time}</time>
      </header>
      {words && <p className={css['words']}>{words}</p>}
      {link && (
        <a className={css['link']} href={link.href} target="_blank" rel="noopener noreferrer">
          <Icon name="link" />
          <span className={css['about']}>
            <span>{link.name}</span>
            <span>{link.site}</span>
            <span>{LABELS.linkAsks}</span>
          </span>
        </a>
      )}
      {files.map(file => (
        <FileShown key={file.id} classId={classId} bulletinId={id} file={file} />
      ))}
      <Foot {...props} />
      {props.problem && (
        <p role="status" className={css['problem']}>
          {props.problem}
        </p>
      )}
      {isSeenOpen && bulletin.seen && (
        <SeenPanel
          classId={classId}
          bulletin={bulletin}
          settingsPage={props.ways.settings}
          onProblem={props.onProblem}
        />
      )}
    </article>
  );
}

/** Who has seen it, the reactions and the linked work, or why no student has it. Then its menu. */
function Foot({ card, ways, on, isSeenOpen, onSeen }: Props) {
  const { bulletin, problem } = card;
  const { state, seen, reactions, work } = bulletin;
  return (
    <footer className={css['foot']}>
      {problem && <span data-state={state}>{problem}</span>}
      {bulletin.takeBackKey && (
        <button type="button" className={css['act']} onClick={() => on.takeBack(bulletin)}>
          {LABELS.takeBack}
        </button>
      )}
      {seen && (
        <button type="button" data-part="seen" className={css['seen']} aria-expanded={isSeenOpen} onClick={onSeen}>
          <span>
            {seen.words}
            {seen.notSeen && (
              <>
                {' · '}
                <b>{seen.notSeen}</b>
              </>
            )}
          </span>
          <span className={css['bar']} style={{ backgroundSize: `${seen.percent}% 100%` }} />
        </button>
      )}
      {reactions && <span>{reactions}</span>}
      {work && (
        <span className={css['work']}>
          {LABELS.linkedTo} <a href={ways.assessment(work.id)}>{work.title}</a>
        </span>
      )}
      <CardMenu bulletin={bulletin} on={on} />
    </footer>
  );
}
