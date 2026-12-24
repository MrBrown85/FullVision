import type { MouseEvent } from 'react';
import { useEffect, useRef } from 'react';
import type { RowId } from '../../../../data-api/ids.ts';
import type { Moment } from '../../../../data-api/recordings.ts';
import { clock } from '../../../../data-api/recordings.ts';
import { PREVIEW } from '../../model/listening.ts';
import { startOf } from '../../model/moments.ts';
import type { RecordingCard } from '../../model/recording.ts';
import { LABELS } from '../../model/labels.ts';
import type { Session } from './session.ts';
import { useSessionNow } from './useListening.ts';
import css from './Wave.module.css';

const percent = (share: number): string => `${Math.min(1, Math.max(0, share)) * 100}%`;

/** How far it has played, moved at every frame with nothing drawn again. */
function usePlayhead(session: Session, length: number) {
  const wave = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = () => wave.current?.style.setProperty('--played', percent(length ? session.time() / length : 0));
    move();
    return session.times(move);
  }, [session, length]);
  return wave;
}

interface Props {
  readonly session: Session;
  readonly card: RecordingCard;
  readonly nameOf: (rowId: RowId | null) => string;
}

/** The recording's sound, drawn: a click moves there. Over it, a pin for each comment, and under it the times. */
export function Wave({ session, card, nameOf }: Props) {
  const { length, parts, ticks } = card;
  const wave = usePlayhead(session, length);
  const moments = useSessionNow(session, now => now.moments, []);
  const loop = useSessionNow(session, now => now.loop, null);
  const onClick = ({ currentTarget, clientX }: MouseEvent) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    if (width) session.go(((clientX - left) / width) * length, false);
  };
  return (
    <>
      <div ref={wave} className={css['wave']} data-many={card.list ? '' : undefined}>
        {/* oxlint-disable-next-line click-events-have-key-events, no-static-element-interactions -- , and . move it, and
            so do the buttons under it */}
        <div className={css['sound']} onClick={onClick}>
          <Bars card={card} />
          <Bars card={card} isPlayed />
          {loop && loop.to !== null && (
            <div
              className={css['loop']}
              style={{ left: percent(loop.from / length), width: percent((loop.to - loop.from) / length) }}
            />
          )}
          {parts.slice(1).map(({ id }, i) => (
            <span key={id} className={css['edge']} style={{ left: percent(startOf(parts, i + 1) / length) }} />
          ))}
        </div>
        {moments.map(moment => (
          <Pin key={moment.id} session={session} moment={moment} length={length} name={nameOf(moment.rowId)} />
        ))}
      </div>
      <div className={css['ticks']} aria-hidden="true">
        {ticks.map(({ at, words }) => (
          <span key={at} style={{ left: percent(at) }} data-end={at === 0 ? 'first' : at === 1 ? 'last' : undefined}>
            {words}
          </span>
        ))}
      </div>
    </>
  );
}

const Bars = ({ card, isPlayed }: { readonly card: RecordingCard; readonly isPlayed?: boolean }) => (
  <div className={css['bars']} data-played={isPlayed || undefined} aria-hidden="true">
    {card.bars.map(({ height, colour }, i) => (
      <span key={i} style={{ height: `${height}%`, ...(colour && { '--bar': colour }) }} />
    ))}
  </div>
);

/** A press plays from there. Rested on, it plays a few seconds of it, then goes back. */
function Pin(props: {
  readonly session: Session;
  readonly moment: Moment;
  readonly length: number;
  readonly name: string;
}) {
  const { session, moment, length, name } = props;
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const time = clock(moment.at);
  const leave = () => clearTimeout(rest.current);
  useEffect(() => leave, []);
  return (
    <button
      type="button"
      className={css['pin']}
      style={{ left: percent(moment.at / length) }}
      aria-label={[`${LABELS.comment} at ${time}`, name].filter(Boolean).join(', ')}
      onPointerEnter={() => {
        rest.current = setTimeout(() => session.preview(moment.at), PREVIEW.rest);
      }}
      onPointerLeave={leave}
      onClick={() => {
        leave();
        session.go(moment.at, true);
      }}
    >
      {[time, name].filter(Boolean).join(' · ')}
    </button>
  );
}
