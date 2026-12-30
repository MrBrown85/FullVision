import type { KeyboardEvent, MouseEvent } from 'react';
import type { Point } from '../../../../ui/PointMenu.tsx';
import { pointUnder } from '../../../../ui/pointUnder.ts';
import type { CalendarDay } from '../../model/calendar.ts';
import { closeOf } from '../../model/calendar.ts';
import type { CalendarPiece, Lanes, WeekRows } from '../../model/calendarLayout.ts';
import { lanesOf, ROWS, trackIn, weekRows } from '../../model/calendarLayout.ts';
import { moved, tagOf } from '../../model/calendarMoves.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import { Bar, Track } from './Bar.tsx';
import type { MenuAt } from './Calendar.tsx';
import css from './Calendar.module.css';
import type { CalendarPage } from './useCalendar.ts';
import { barOf } from './useCalendar.ts';
import type { DragDays } from './useDragDays.ts';
import { useDragDays } from './useDragDays.ts';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKS = [0, 1, 2, 3, 4, 5];

interface Props {
  readonly page: CalendarPage;
  readonly onMenu: (menu: MenuAt) => void;
  /** Days drawn over for a new assessment. */
  readonly onNew: (from: number, to: number) => void;
}

/** The six weeks. While a bar is dragged it shows where it would land, its old place stays outlined, and no other moves. */
export function Grid({ page, onMenu, onNew }: Props) {
  const { classId } = usePage();
  const { shown, piece: selected, select } = page;
  const drag = useDragDays({ onMove: page.move, onDraw: onNew });
  const held = drag.dragging?.what === 'piece' ? drag.dragging : null;
  const to = held && moved(held.piece, held.kind, held.by);
  const lifted = held && to ? { ...held.piece, ...to, close: closeOf(classId, to, held.piece.takesWork) } : null;
  const pieces = lifted ? shown.pieces.map(each => (each.id === lifted.id ? lifted : each)) : shown.pieces;
  const had = lifted ? lanesOf(shown.pieces, shown.grid.start) : {};
  const letGo = (event: MouseEvent | KeyboardEvent) => {
    if ('key' in event && event.key !== 'Escape') return;
    if (!drag.isClick() || !selected) return;
    const id = selected.id;
    select(null);
    if ('key' in event) barOf(id)?.focus();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape and a press on an empty day let the bar go
    <div className={css['grid']} data-dragging={drag.dragging !== null || undefined} onClick={letGo} onKeyDown={letGo}>
      <div className={css['names']} aria-hidden="true">
        {DAYS.map(name => (
          <span key={name}>{name}</span>
        ))}
      </div>
      {WEEKS.map(at => (
        <Week
          key={at}
          start={shown.grid.start + at * 7}
          page={page}
          pieces={pieces}
          lifted={lifted}
          ghost={held?.piece ?? null}
          had={had}
          drag={drag}
          onMenu={onMenu}
        />
      ))}
      {held && to && (
        <span className={css['pill']} aria-hidden="true" style={{ left: drag.at.x + 12, top: drag.at.y + 16 }}>
          {tagOf(held.kind, to)}
        </span>
      )}
    </div>
  );
}

export interface WeekProps {
  /** Its Sunday. */
  readonly start: number;
  readonly page: CalendarPage;
  readonly pieces: readonly CalendarPiece[];
  /** The one being dragged, where it would land, and where it was. */
  readonly lifted: CalendarPiece | null;
  readonly ghost: CalendarPiece | null;
  readonly had: Lanes;
  readonly drag: DragDays;
  readonly onMenu: (menu: MenuAt) => void;
}

function Week(props: WeekProps) {
  const { start, page, pieces, lifted, ghost, had, drag } = props;
  const { shown, openWeeks, toggleWeek } = page;
  const isOpen = openWeeks.includes(start);
  const week = weekRows(pieces, start, isOpen, lifted?.id ?? null, had);
  const was = ghost && weekRows([ghost], start, true, ghost.id, had).placed[0];
  const more = week.hidden ? `+ ${week.hidden} More` : isOpen && week.rows > ROWS ? LABELS.showLess : '';
  const days = shown.days.filter(({ day }) => day >= start && day <= start + 6);
  const drawn = drag.dragging?.what === 'days' ? drag.dragging : null;
  return (
    <div className={css['week']} data-more={more !== '' || undefined} style={{ '--rows': String(week.rows) }}>
      <div className={css['days']} {...drag.handlers(null)}>
        {days.map(day => (
          <Day
            key={day.day}
            day={day}
            isDrawn={drawn !== null && day.day >= drawn.from && day.day <= drawn.to}
            onMenu={props.onMenu}
          />
        ))}
      </div>
      <div className={css['lanes']}>
        {was && <Bar {...props} placed={{ ...was, lane: had[`${was.piece.id}:${start}`] ?? was.lane }} isGhost />}
        {week.placed.map(placed => (
          <Bar key={placed.piece.id} {...props} placed={placed} />
        ))}
        <TrackOf {...props} week={week} />
      </div>
      {more && (
        <button type="button" className={css['open']} aria-expanded={isOpen} onClick={() => toggleWeek(start)}>
          {more}
        </button>
      )}
    </div>
  );
}

/** The selected or dragged piece's long late work, past the day drawn, along the foot of its row. */
function TrackOf(props: WeekProps & { readonly week: WeekRows }) {
  const { start, page, lifted, week, pieces } = props;
  const piece = lifted ?? page.piece;
  const span = piece && trackIn(piece, start, page.shown.grid.end);
  if (!piece || !span) return null;
  const here = week.placed.find(placed => placed.piece.id === piece.id);
  const lane = here?.lane ?? lanesOf(pieces, page.shown.grid.start)[`${piece.id}:${start - 7}`] ?? 0;
  const hasEnd = here !== undefined && piece.close !== null && here.from <= piece.close && piece.close <= here.to;
  return <Track {...props} piece={piece} span={span} lane={Math.min(lane, week.rows - 1)} hasHandle={!hasEnd} />;
}

/** A day. A school day's number is a button that opens its menu, as a right-click on its empty part does. */
function Day(props: { readonly day: CalendarDay; readonly isDrawn: boolean; readonly onMenu: (menu: MenuAt) => void }) {
  const { day, isDrawn, onMenu } = props;
  const open = (at: Point) => onMenu({ on: 'day', day: day.day, at });
  return (
    <div
      className={css['day']}
      data-day={day.day}
      data-weekend={day.isWeekend || undefined}
      data-outside={day.isOutside || undefined}
      data-today={day.isToday || undefined}
      data-off={day.isNoSchool || undefined}
      data-term={day.termEnds !== '' || undefined}
      data-drawn={isDrawn || undefined}
      onContextMenu={event => {
        if (day.isWeekend) return;
        event.preventDefault();
        open({ x: event.clientX, y: event.clientY });
      }}
    >
      {day.isWeekend ? (
        <span className={css['number']} aria-label={day.isToday ? day.spoken : undefined}>
          {day.number}
        </span>
      ) : (
        <button
          type="button"
          className={css['number']}
          aria-label={day.spoken}
          aria-haspopup="menu"
          onPointerDown={event => event.stopPropagation()}
          onClick={event => {
            event.stopPropagation();
            open(pointUnder(event.currentTarget));
          }}
        >
          {day.number}
        </button>
      )}
      {day.isNoSchool && <span className={css['flag']}>{LABELS.noSchool}</span>}
      {day.termEnds && (
        <span className={css['flag']} title={day.termEnds}>
          {day.termEnds}
        </span>
      )}
    </div>
  );
}
