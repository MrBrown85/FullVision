import { Icon } from '../../../ui/Icon.tsx';
import type { Card } from '../model/feed.ts';
import { LABELS } from '../model/labels.ts';
import css from './BulletinCard.module.css';
import type { TodayAt } from './Bulletins.tsx';

/** One bulletin: what it says, and what came of it. */
export function BulletinCard({ card, todayAt }: { readonly card: Card; readonly todayAt: TodayAt }) {
  const { id, kind, label, time, words, link, files } = card;
  return (
    <article id={id} className={css['card']} aria-label={`${label}, ${time}`}>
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
      {files.map(({ name, pages }, i) => (
        <a key={i} className={css['file']} href={todayAt('/bulletins', { open: id })} title={LABELS.openFile}>
          <b>{name}</b> {pages}
        </a>
      ))}
      <Foot card={card} todayAt={todayAt} />
    </article>
  );
}

/** Who has seen it, the reactions and the linked work, or why no student has it. */
function Foot({ card, todayAt }: { readonly card: Card; readonly todayAt: TodayAt }) {
  const { id, state, problem, seen, reactions, work } = card;
  return (
    <footer className={css['foot']}>
      {problem && <span data-state={state}>{problem}</span>}
      {seen && (
        <span className={css['seen']}>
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
        </span>
      )}
      {reactions && <span>{reactions}</span>}
      {seen && work && (
        <span className={css['work']}>
          {LABELS.linkedTo} <a href={todayAt('/assignments', { open: work.id })}>{work.title}</a>
        </span>
      )}
      {state === 'posted' && (
        <a className={css['change']} href={todayAt('/bulletins', { seen: id })}>
          {LABELS.change}
        </a>
      )}
      {state === 'stalled' && (
        <a className={css['change']} href={todayAt('/bulletins', { open: id })}>
          {LABELS.delete}
        </a>
      )}
    </footer>
  );
}
