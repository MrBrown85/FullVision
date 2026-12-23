import type { ReactNode } from 'react';
import { Fragment, useEffect, useRef } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import type { AverageCard, Dashboard, MissingLateCard, CardNote } from '../model/dashboard.ts';
import css from './Card.module.css';

type Says = AverageCard | MissingLateCard | NonNullable<Dashboard['toGrade']>;

/** A number that opens its page. A plain press goes to `onPress`, where there is one; ⌘ or a middle click opens the link
    in a tab of its own. */
export function Card(props: {
  readonly title: string;
  readonly says: Says;
  readonly href: string;
  readonly onPress: ((card: HTMLElement) => void) | null;
  /** The teacher was on it before it was drawn: back from its page, or from Try Again. */
  readonly takesFocus: boolean;
}) {
  const { says, onPress, takesFocus } = props;
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    // Not from anything they have gone on to.
    if (takesFocus && document.activeElement === document.body) link.current?.focus({ preventScroll: true });
  }, [takesFocus]);
  return (
    <a
      ref={link}
      className={css['link']}
      href={props.href}
      aria-label={says.spoken || undefined}
      onClick={event => {
        if (!onPress || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onPress(event.currentTarget);
      }}
    >
      <span className={css['title']}>
        {props.title}
        <Icon name="next" />
      </span>
      <span className={css['value']}>
        {says.value}
        {'word' in says && says.word && (
          <span className={css['word']} data-level={says.level}>
            {says.word}
          </span>
        )}
      </span>
      {says.notes.length > 0 && <Notes notes={says.notes} />}
    </a>
  );
}

const Notes = ({ notes }: { readonly notes: readonly CardNote[] }) => (
  <span className={css['notes']}>
    {notes.map(({ count, words, isOld }, i) => (
      <Fragment key={words}>
        {i > 0 && ' · '}
        <span className={css['note']} data-old={isOld}>
          {count !== null && <b>{count} </b>}
          {words}
        </span>
      </Fragment>
    ))}
  </span>
);

/** The same card with no number to give: what it says instead, and what to do about it. */
export const CardText = (props: { readonly title: string; readonly text: string; readonly children: ReactNode }) => (
  <div className={css['plain']} role="status">
    <span className={css['title']}>{props.title}</span>
    <span className={css['said']}>{props.text}</span>
    {props.children}
  </div>
);
