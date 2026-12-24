import type { KeyboardEvent } from 'react';
import { useRef, useState } from 'react';
import type { ObservationId } from '../../../data-api/ids.ts';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { LABELS } from '../model/labels.ts';
import type { Timeline as Line, TimelineMark } from '../model/timeline.ts';
import css from './Timeline.module.css';
import { NOTE_TYPES } from '../model/words.ts';

declare module 'react' {
  interface CSSProperties {
    '--stack'?: number;
  }
}

/** Marks past this many on one day sit on the last. */
const HIGHEST = 3;
const GAP = 6;
const above: Place = (mark, card) => centredAt(mark.top - card.offsetHeight - GAP, mark, card);
const percent = (share: number) => `${share * 100}%`;

/** Every note the student has, along the year. It keeps its height with none, so the first one added moves nothing. */
export function Timeline(props: { readonly timeline: Line | null; readonly onNote: (id: ObservationId) => void }) {
  const { timeline } = props;
  return (
    <section className={css['timeline']}>
      <header className={css['head']}>
        <h3>{LABELS.allTime}</h3>
        <span>{timeline?.range ?? LABELS.noObservationsYet}</span>
        <span className={css['last']}>{timeline?.gaps.at(-1)?.full}</span>
      </header>
      <div className={css['box']}>
        <Track timeline={timeline} onNote={props.onNote} />
        {timeline && (
          <p className={css['key']} aria-hidden>
            {NOTE_TYPES.map(({ id, name }) => (
              <span key={id} data-type={id}>
                {name}
              </span>
            ))}
            <span>{LABELS.noType}</span>
            <span data-linked>{LABELS.assessment}</span>
            <span data-gap>{LABELS.longGap}</span>
          </p>
        )}
        {timeline?.dates && <p className={css['dates']}>{timeline.dates}</p>}
      </div>
    </section>
  );
}

function Track({ timeline, onNote }: Parameters<typeof Timeline>[0]) {
  const track = useRef<HTMLDivElement>(null);
  const move = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!by) return;
    const marks = [...(track.current?.querySelectorAll('button') ?? [])];
    const next = marks[marks.findIndex(mark => mark === document.activeElement) + by];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the arrow keys move between its marks
    <div
      ref={track}
      className={css['track']}
      role="group"
      aria-label={timeline ? `${LABELS.timeline}, ${timeline.range}` : undefined}
      onKeyDown={move}
    >
      {timeline?.gaps.map(({ from, to, words, full }) => (
        <span key={from} className={css['gap']} style={{ left: percent(from), width: percent(to - from) }} title={full}>
          <span>{words}</span>
        </span>
      ))}
      {timeline?.ticks.map(({ at, name }) => (
        <span key={at} className={css['tick']} style={{ left: percent(at) }} aria-hidden>
          <span>{name}</span>
        </span>
      ))}
      {timeline && (
        <span className={css['today']} style={{ left: percent(timeline.today) }} aria-hidden>
          <span>{LABELS.today}</span>
        </span>
      )}
      {timeline?.marks.map(mark => (
        <Mark key={mark.key} mark={mark} onPress={() => onNote(mark.id)} />
      ))}
    </div>
  );
}

function Mark({ mark, onPress }: { readonly mark: TimelineMark; readonly onPress: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [isPointedAt, setIsPointedAt] = useState(false);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={css['mark']}
        data-type={mark.type ?? undefined}
        data-linked={mark.isLinked || undefined}
        style={{ left: percent(mark.at), '--stack': Math.min(mark.stack, HIGHEST) }}
        aria-label={mark.said}
        onPointerEnter={() => setIsPointedAt(true)}
        onPointerLeave={() => setIsPointedAt(false)}
        onFocus={() => setIsPointedAt(true)}
        onBlur={() => setIsPointedAt(false)}
        onClick={onPress}
      />
      {isPointedAt && (
        <HoverCard
          look="tip"
          on={() => button.current}
          place={above}
          isGoneOnScroll
          onGone={() => setIsPointedAt(false)}
        >
          {mark.said}
        </HoverCard>
      )}
    </>
  );
}
