import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { shortDayWords, weekday } from '../../../../data-api/dayNumbers.ts';
import { lateWords, spokenOf } from '../../model/calendar.ts';
import type { CalendarPiece, Placed } from '../../model/calendarLayout.ts';
import { dueEndOf, shapeOf } from '../../model/calendarLayout.ts';
import type { MoveKind } from '../../model/calendarMoves.ts';
import { LABELS } from '../../model/labels.ts';
import css from './Calendar.module.css';
import type { WeekProps } from './Grid.tsx';

declare module 'react' {
  interface CSSProperties {
    '--rows'?: string;
    '--bar'?: string | undefined;
  }
}

/** The columns a bar over these days repeats inside itself, so its parts and handles line up with the days. */
const columnsOf = (from: number, to: number): string =>
  Array.from({ length: to - from + 1 }, (_, at) =>
    [0, 6].includes(weekday(from + at)) ? 'var(--weekend)' : 'minmax(0, 1fr)',
  ).join(' ');

const placeOf = (week: number, lane: number, from: number, to: number, colour: string): CSSProperties => ({
  gridColumn: `${from - week + 1} / ${to - week + 2}`,
  gridRow: lane + 1,
  gridTemplateColumns: columnsOf(from, to),
  '--bar': colour || undefined,
});

/** One piece in one week: a button that selects it, and drags to move every date. Selected, it has handles. */
export function Bar(props: WeekProps & { readonly placed: Placed; readonly isGhost?: boolean }) {
  const { start, page, isGhost } = props;
  const { piece, lane, from, to } = props.placed;
  const style = placeOf(start, lane, from, to, piece.colour);
  if (isGhost) return <span className={css['ghost']} style={style} />;
  const isSelected = page.piece?.id === piece.id;
  return (
    <div
      className={css['piece']}
      style={style}
      data-selected={isSelected || undefined}
      data-lifted={props.lifted?.id === piece.id || undefined}
    >
      <BarButton {...props} isSelected={isSelected} />
      {isSelected && <Handles {...props} piece={piece} from={from} to={to} />}
    </div>
  );
}

function BarButton(props: WeekProps & { readonly placed: Placed; readonly isSelected: boolean }) {
  const { start, page, drag, onMenu } = props;
  const { piece, from, to } = props.placed;
  const { parts, isStart, end } = shapeOf(piece, start, page.shown.grid.end);
  const menu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const { left, bottom } = event.currentTarget.getBoundingClientRect();
    // Shift and F10, or the menu key, give no place of their own.
    const isByKey = event.clientX === 0 && event.clientY === 0;
    page.select(piece.id);
    event.currentTarget.focus({ preventScroll: true });
    onMenu({ on: 'bar', piece, at: isByKey ? { x: left, y: bottom } : { x: event.clientX, y: event.clientY } });
  };
  return (
    <button
      type="button"
      className={css['bar']}
      style={{ gridTemplateColumns: columnsOf(from, to) }}
      data-bar={piece.id}
      data-start={isStart || undefined}
      data-end={end}
      aria-pressed={props.isSelected}
      aria-label={spokenOf(piece)}
      title={(piece.title || 'Untitled') + lateWords(piece)}
      {...drag.handlers({ piece, kind: 'move' })}
      onClick={event => {
        event.stopPropagation();
        if (drag.isClick()) page.select(piece.id);
      }}
      onContextMenu={menu}
    >
      {parts.map(part => (
        <span
          key={part.kind}
          className={css[part.kind]}
          style={{ gridColumn: `${part.from - from + 1} / ${part.to - from + 2}` }}
        />
      ))}
      <span className={css['title']}>
        {piece.isDraft && <span className={css['draft']}>{LABELS.draft}</span>}
        <span>{piece.title || 'Untitled'}</span>
      </span>
    </button>
  );
}

interface Handle {
  readonly kind: MoveKind;
  readonly day: number;
  readonly words: string;
}

function handlesOf(piece: CalendarPiece, from: number, to: number, gridEnd: number): readonly Handle[] {
  const { a, d, close, late, takesWork } = piece;
  const isHere = (day: number | null): day is number => day !== null && day >= from && day <= to;
  const assigned = isHere(a)
    ? [{ kind: 'assigned' as const, day: a, words: `${LABELS.assigned} ${shortDayWords(a)}` }]
    : [];
  if (d === null)
    return to === gridEnd ? [...assigned, { kind: 'setDue', day: to, words: LABELS.setDueHandle }] : assigned;
  const isLate = takesWork && isHere(close) && close > dueEndOf(piece);
  const lateName = late === 'term' ? 'End of Term' : LABELS.until;
  return [
    ...assigned,
    ...(isHere(d) ? [{ kind: 'due' as const, day: d, words: `${LABELS.due} ${shortDayWords(d)}` }] : []),
    ...(isLate ? [{ kind: 'until' as const, day: close, words: `${lateName} ${shortDayWords(close)}` }] : []),
  ];
}

/** Each moves one date: by dragging it, or a day at a time with Left and Right, and it keeps the keyboard. */
function Handles(
  props: WeekProps & {
    readonly piece: CalendarPiece;
    readonly from: number;
    readonly to: number;
    readonly only?: MoveKind;
  },
) {
  const { page, piece, from, to, drag, start } = props;
  const all = handlesOf(piece, from, to, page.shown.grid.end);
  const press = (kind: MoveKind) => (event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    // From nowhere, Right is the day after it was assigned, and Left that day itself.
    page.move(piece, kind, kind === 'setDue' ? Math.max(0, by) : by);
    // Past a week's edge it is drawn again in the next week, so the keyboard is given back.
    const now = kind === 'setDue' ? 'due' : kind;
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        document.querySelector<HTMLElement>(`[data-selected] [data-kind="${now}"]`)?.focus();
    });
  };
  return all
    .filter(({ kind }) => !props.only || kind === props.only)
    .map(({ kind, day, words }) => (
      <button
        key={kind}
        type="button"
        className={css['handle']}
        data-kind={kind}
        data-edge={(kind === 'assigned' ? day === start : day === start + 6) || undefined}
        style={{ gridColumn: day - from + 1 }}
        aria-label={kind === 'setDue' ? words : `${words}, Left or Right Arrow to move it`}
        {...drag.handlers({ piece, kind })}
        onClick={event => event.stopPropagation()}
        onKeyDown={press(kind)}
      >
        <span className={css['tag']}>{words}</span>
      </button>
    ));
}

/** A dashed line to the real last day of long late work, with its handle at the end. */
export function Track(
  props: WeekProps & {
    readonly piece: CalendarPiece;
    readonly span: readonly [number, number];
    readonly lane: number;
    readonly hasHandle: boolean;
  },
) {
  const { piece, span, lane, start } = props;
  const [from, to] = span;
  return (
    <div className={css['track']} style={placeOf(start, lane, from, to, piece.colour)}>
      <span className={css['trackLine']} />
      {props.hasHandle && <Handles {...props} from={from} to={to} only="until" />}
    </div>
  );
}
