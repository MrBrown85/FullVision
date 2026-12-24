import type { ReactNode } from 'react';
import { Fragment, useEffect, useRef } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import type { AverageCard, BandShown, CardNote, Dashboard, MissingLateCard } from '../model/dashboard.ts';
import type { NextReportCard } from '../model/nextReport.ts';
import { LABELS } from '../model/labels.ts';
import css from './Card.module.css';

type Says = AverageCard | MissingLateCard | NonNullable<Dashboard['toGrade']>;

/** The card the teacher left the page by, until they are back. */
let leftBy = '';

/** Puts the keyboard on a card that is drawn where the teacher already was. */
function useFocus(title: string, isWanted = false) {
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const isBack = leftBy === title;
    if (isBack) leftBy = '';
    // Not from anything they have gone on to.
    if ((isWanted || isBack) && document.activeElement === document.body) link.current?.focus({ preventScroll: true });
  }, [isWanted, title]);
  return link;
}

/** A number that opens its page. A plain press goes to `onPress`, where there is one; ⌘ or a middle click opens the link
    in a tab of its own. */
export function Card(props: {
  readonly title: string;
  readonly says: Says;
  readonly href: string;
  readonly onPress?: ((card: HTMLElement) => void) | null;
  /** Try Again, which the teacher was on, has given way to it. */
  readonly takesFocus?: boolean;
  /** Said under it, in the same box. */
  readonly children?: ReactNode;
}) {
  const { title, says, onPress, takesFocus, children } = props;
  const link = useFocus(title, takesFocus);
  const card = (
    <a
      ref={link}
      className={css[children ? 'lines' : 'link']}
      href={props.href}
      aria-label={says.spoken || undefined}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!onPress) leftBy = title;
        else {
          event.preventDefault();
          onPress(event.currentTarget);
        }
      }}
    >
      <span className={css['title']}>
        {title}
        <Icon name="next" />
      </span>
      <Figures says={says} />
    </a>
  );
  if (!children) return card;
  return (
    <div className={css['inside']}>
      {card}
      {children}
    </div>
  );
}

const Figures = ({ says }: { readonly says: Says }) => (
  <>
    <span className={css['value']}>
      {says.value}
      {'word' in says && says.word && (
        <span className={css['word']} data-level={says.level}>
          {says.word}
        </span>
      )}
    </span>
    {'change' in says && says.change && (
      <span className={css['change']} data-up={says.change.isUp || undefined}>
        {says.change.text} Since {says.change.since}
      </span>
    )}
    {'bands' in says && says.bands.length > 0 && <Bands bands={says.bands} />}
    {says.notes.length > 0 && <Notes notes={says.notes} />}
  </>
);

/** How many are at each level, as a bar and as counts. Resting on a part of the bar lists its students. */
const Bands = ({ bands }: { readonly bands: readonly BandShown[] }) => (
  <>
    <span className={css['bar']}>
      {bands.map(({ level, name, students }) => (
        <span key={name} className={css['band']} data-level={level} style={{ flexGrow: students.length }}>
          <span className={css['names']} aria-hidden="true">
            <b>{name}</b>
            {students.map((student, i) => (
              <span key={i}>{student}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
    <span className={css['notes']}>
      {bands.map(({ name, students }, i) => (
        <Fragment key={name}>
          {i > 0 && ' · '}
          <span className={css['note']}>
            <b>{students.length}</b> {name}
          </span>
        </Fragment>
      ))}
    </span>
  </>
);

/** The next report: how many of its comments are approved, and when it ends. It opens Write Comments. */
export const ReportCard = ({ says, href }: { readonly says: NextReportCard; readonly href: string }) => (
  <a className={css['link']} href={href} aria-label={says.spoken}>
    <span className={css['title']}>
      {LABELS.nextReport}
      <Icon name="next" />
    </span>
    <span className={css['value']}>
      {says.value}
      {says.after && <span className={css['word']}>{says.after}</span>}
    </span>
    <span className={css['bar']} data-track="">
      <span className={css['done']} style={{ width: `${says.fill}%` }} />
    </span>
    <span className={css['notes']}>
      <b className={css[says.day ? 'report' : 'noReport']}>
        {says.name}
        {says.day && ' · '}
      </b>
      {says.ends}
      <span className={css['weekday']}>{says.weekday}</span>
      {says.day}
    </span>
  </a>
);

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
