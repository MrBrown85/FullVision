import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import type { RowId } from '../../../../data-api/ids.ts';
import { clock, MOST_MOMENTS } from '../../../../data-api/recordings.ts';
import { PickList } from '../../../../ui/PickList.tsx';
import { LABELS } from '../../model/labels.ts';
import { lastRow } from '../../model/moments.ts';
import type { Session } from './session.ts';
import { AudioIcon } from './AudioIcon.tsx';
import css from './Transport.module.css';
import { useSessionNow, useTime } from './useListening.ts';

/** A criterion a comment can be about. */
export interface Row {
  readonly rowId: RowId;
  readonly name: string;
}

interface Props {
  readonly session: Session;
  readonly total: string;
  readonly rows: readonly Row[];
  /** The time a comment is being added at, while its criterion is asked. */
  readonly asking: number | null;
  readonly onAsk: () => void;
  /** With the criterion, or null for none. */
  readonly onPick: (rowId: RowId | null) => void;
  readonly onClose: () => void;
}

const TimeNow = ({ session }: Pick<Props, 'session'>) => useTime(session, clock);
const CommentAt = ({ session }: Pick<Props, 'session'>) => useTime(session, at => `${LABELS.comment} at ${clock(at)}`);

/** Back, Play, Forward, the time, and a comment here. */
export function Transport(props: Props) {
  const { session, total, onAsk } = props;
  const { isPlaying, resumed, loop, moments } = useSessionNow(session, now => now, session.now());
  const comment = useRef<HTMLButtonElement>(null);
  const isLooping = loop !== null && loop.to !== null;
  return (
    <div className={css['transport']}>
      <Round name={LABELS.back10} onPress={() => session.jump(-1)}>
        <AudioIcon name="back" />
      </Round>
      <Round name={isPlaying ? LABELS.pause : LABELS.play} isMain onPress={session.toggle}>
        <AudioIcon name={isPlaying ? 'pause' : 'play'} size={22} />
      </Round>
      <Round name={LABELS.forward10} onPress={() => session.jump(1)}>
        <AudioIcon name="forward" />
      </Round>
      <span className={css['time']}>
        <TimeNow session={session} /> / {total}
      </span>
      {resumed !== null && <span className={css['resumed']}>{`Resumed at ${clock(resumed)}`}</span>}
      {isLooping && (
        <button type="button" className={css['loop']} aria-pressed="true" onClick={session.endLoop}>
          <AudioIcon name="loop" size={14} />
          {LABELS.loopOn}
        </button>
      )}
      {!session.isFirst && (
        <button
          ref={comment}
          type="button"
          className={css['comment']}
          disabled={moments.length >= MOST_MOMENTS}
          aria-expanded={props.asking !== null}
          onClick={onAsk}
        >
          <CommentAt session={session} />
        </button>
      )}
      {!session.isFirst && moments.length >= MOST_MOMENTS && (
        <p role="status" className={css['limit']}>
          {LABELS.momentsFull}
        </p>
      )}
      <Criteria {...props} onLeave={() => comment.current?.focus({ preventScroll: true })} />
    </div>
  );
}

/** Which criterion the comment is about: the one of the last tagged comment is lit. */
function Criteria(props: Props & { readonly onLeave: () => void }) {
  const { session, rows, asking, onPick, onClose, onLeave } = props;
  const menu = useRef<HTMLDivElement>(null);
  const isAsked = asking !== null;
  // Its key works with the recording scrolled away, under the pages.
  useEffect(() => {
    if (isAsked) menu.current?.firstElementChild?.scrollIntoView({ block: 'nearest' });
  }, [isAsked]);
  if (asking === null) return null;
  const last = lastRow(session.now().moments);
  const lines = [...rows, { rowId: null, name: LABELS.noCriterion }].map(({ rowId, name }) => ({
    id: rowId ?? 'none',
    seek: name,
    look: name,
    rowId,
    isChosen: rowId ? rowId === last : false,
  }));
  return (
    <div ref={menu} className={css['criteria']} data-keys="question">
      <PickList
        label={LABELS.tagCriterion}
        at={{ left: 0, top: 0 }}
        width={280}
        isMenu
        note={`${LABELS.comment} at ${clock(asking)} · ${LABELS.tagCriterion}`}
        groups={[{ name: null, lines }]}
        onPick={({ rowId }) => onPick(rowId)}
        onClose={isByKey => {
          onClose();
          if (isByKey) onLeave();
        }}
      />
    </div>
  );
}

const Round = (props: {
  readonly name: string;
  readonly isMain?: boolean;
  readonly onPress: () => void;
  readonly children: ReactNode;
}) => (
  <button
    type="button"
    className={css['round']}
    data-main={props.isMain || undefined}
    aria-label={props.name}
    title={props.name}
    onClick={props.onPress}
  >
    {props.children}
  </button>
);
