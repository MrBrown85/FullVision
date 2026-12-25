import type { ReactNode } from 'react';
import type { MomentId, RowId } from '../../../../data-api/ids.ts';
import type { Moment } from '../../../../data-api/recordings.ts';
import { clock, LONGEST_MOMENT } from '../../../../data-api/recordings.ts';
import { LABELS } from '../../model/labels.ts';
import { partAt, standsNow } from '../../model/moments.ts';
import { CommentBox } from '../CommentBox.tsx';
import { Drawn } from '../Drawn.tsx';
import css from './MomentList.module.css';
import type { Session } from './session.ts';
import { useSessionNow } from './useListening.ts';

interface Props {
  readonly session: Session;
  readonly nameOf: (rowId: RowId | null) => string;
  /** One just added: its box has the keyboard. */
  readonly newest: MomentId | null;
  /** Over them: "Comments on the Recording", or a link's "Comments at a Time". */
  readonly title: string;
  /** Under the title, before them. */
  readonly children?: ReactNode;
}

/** The comments in time order, those made on the first sending under a title of their own. */
export function MomentList(props: Props) {
  const { session, title, children } = props;
  const moments = useSessionNow(session, now => now.moments, []);
  const earlier = useSessionNow(session, now => now.earlier, []);
  const again = session.card?.again ?? null;
  const [before, own] = [
    moments.filter(({ id }) => earlier.includes(id)),
    moments.filter(({ id }) => !earlier.includes(id)),
  ];
  const list = (all: readonly Moment[]) => all.map(moment => <Line key={moment.id} {...props} moment={moment} />);
  return (
    <section className={css['comments']} aria-label={title}>
      {again && before.length > 0 && (
        <>
          <h3>{again.earlier}</h3>
          {list(before)}
        </>
      )}
      {(own.length > 0 || !before.length || children) && (
        <>
          <h3>{title}</h3>
          {children}
          {list(own)}
        </>
      )}
    </section>
  );
}

/** Where one made on the first sending falls now: "In Part 2, Redone". */
function placeNow({ recording, isFirst }: Session, at: number): string {
  const { first, parts } = recording;
  if (!first || isFirst) return '';
  const place = partAt(parts, at);
  const isSame = standsNow(first.parts, parts)[place] === 'same';
  return `In Part ${place + 1}, ${isSame ? LABELS.sameShort : LABELS.redone}`;
}

/** Its time plays from there. With no sound here it is only a time. */
function Line({ session, nameOf, newest, moment }: Props & { readonly moment: Moment }) {
  const { id, at, rowId, text } = moment;
  const [time, name, comments] = [clock(at), nameOf(rowId), session.comments];
  const isEarlier = useSessionNow(session, now => now.earlier.includes(id), false);
  const place = isEarlier ? placeNow(session, at) : '';
  return (
    <div className={css['line']} data-moment={id}>
      <button
        type="button"
        className={css['time']}
        aria-label={`Play from ${time}`}
        disabled={!session.card}
        onClick={() => session.go(at, true)}
      >
        {time}
      </button>
      {name && <span className={css['name']}>{name}</span>}
      <CommentBox
        box={{
          value: text,
          onChange: ({ target }) => comments.write(id, target.value),
          onBlur: () => comments.leave(id),
        }}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- the one the teacher has just added
        autoFocus={id === newest}
        maxLength={LONGEST_MOMENT}
        readOnly={session.isFirst}
        aria-label={`${LABELS.comment} at ${time}`}
        placeholder={`Your comment at ${time}`}
      />
      {text.length >= LONGEST_MOMENT && (
        <span role="status" className={css['limit']}>
          {LABELS.momentLong}
        </span>
      )}
      {place && <span className={css['name']}>{place}</span>}
      {!session.isFirst && (
        <button
          type="button"
          className={css['delete']}
          aria-label={`Delete the comment at ${time}`}
          title={LABELS.delete}
          onClick={() => comments.remove(id)}
        >
          <Drawn name="trash" />
        </button>
      )}
    </div>
  );
}
