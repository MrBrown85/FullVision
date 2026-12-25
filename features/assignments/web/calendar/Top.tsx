import type { ReactNode } from 'react';
import { dayOf, isoOf } from '../../../../data-api/dayNumbers.ts';
import { readLateWork } from '../../../../data-api/lateWork.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { ChoiceMenu } from '../../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../../ui/labels.ts';
import { DayBox } from '../bulk/cells.tsx';
import { monthName } from '../../model/calendar.ts';
import { lateChosen } from '../../model/calendarAct.ts';
import type { CalendarPiece } from '../../model/calendarLayout.ts';
import { monthMoved } from '../../model/calendarLayout.ts';
import type { MoveKind } from '../../model/calendarMoves.ts';
import { LABELS } from '../../model/labels.ts';
import { usePage } from '../pageContext.ts';
import type { MenuAt } from './Calendar.tsx';
import css from './Calendar.module.css';
import type { CalendarPage } from './useCalendar.ts';

interface Props {
  readonly page: CalendarPage;
  readonly onMenu: (menu: MenuAt) => void;
}

/** The month and the ways past it, then what was last done with its Undo, or the selected bar's fields. It stays in sight
    as the month scrolls while a bar is selected. */
export function Top({ page, onMenu }: Props) {
  const { month, piece, history } = page;
  const arrow = (by: -1 | 1) => {
    const name = monthName(monthMoved(month, by));
    return (
      <button type="button" className={css['arrow']} aria-label={name} title={name} onClick={() => page.step(by)}>
        {by < 0 ? '‹' : '›'}
      </button>
    );
  };
  return (
    <div className={css['top']} data-selected={piece !== null || undefined}>
      {arrow(-1)}
      <h2 className={css['month']} aria-live="polite">
        {page.shown.name}
      </h2>
      {arrow(1)}
      <button type="button" className={css['tinted']} data-go-today onClick={page.goToday}>
        {LABELS.today}
      </button>
      <span className={piece ? css['heard'] : css['said']} role="status">
        {history.words}
      </span>
      {history.canUndo && (
        <button
          type="button"
          className={css['tinted']}
          title={piece ? history.words : undefined}
          aria-label={SHARED.undo}
          onClick={history.undo}
        >
          <Icon name="undo" />
          {!piece && SHARED.undo}
        </button>
      )}
      {piece && <Fields key={piece.id} page={page} piece={piece} onMenu={onMenu} />}
    </div>
  );
}

const iso = (day: number | null) => (day === null || !Number.isFinite(day) ? '' : isoOf(day));

/** The selected bar's dates, to type what a drag would do. */
function Fields({ page, piece, onMenu }: Props & { readonly piece: CalendarPiece }) {
  const { ways } = usePage();
  const { id, title, a, d } = piece;
  const set = (kind: MoveKind, from: number) => (day: string) => {
    const to = dayOf(day);
    if (to !== null) page.move(piece, kind, to - from);
  };
  const setDue = (day: string) =>
    day ? set(d === null ? 'setDue' : 'due', d ?? a)(day) : page.move(piece, 'noDue', 0);
  return (
    <div className={css['fields']} role="group" aria-label={LABELS.selected}>
      <b className={css['fieldsTitle']} title={title}>
        {title || 'Untitled'}
      </b>
      <Named name={LABELS.assigned}>
        <DayBox id={`a|${id}`} label={LABELS.assigned} day={iso(a)} onLeave={set('assigned', a)} />
      </Named>
      <Named name={LABELS.due}>
        <DayBox id={`d|${id}`} label={LABELS.due} day={iso(d)} min={iso(a)} onLeave={setDue} />
      </Named>
      {piece.takesWork && d !== null && <Late page={page} piece={piece} />}
      <a className={css['tinted']} href={ways.editPage(id)}>
        {LABELS.open}
      </a>
      <button
        type="button"
        className={css['more']}
        aria-label={`More for ${title}`}
        aria-haspopup="menu"
        onClick={({ currentTarget }) => {
          const { left, bottom } = currentTarget.getBoundingClientRect();
          onMenu({ on: 'bar', piece, at: { x: left, y: bottom + 4 } });
        }}
      >
        <Icon name="more" />
      </button>
    </div>
  );
}

const Named = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <span className={css['field']}>
    <span>{name}</span>
    {children}
  </span>
);

/** Late Work, and its last day where it has one of its own. Until a Day… saves nothing until a day is given. */
function Late({ page, piece }: { readonly page: CalendarPage; readonly piece: CalendarPiece }) {
  const { classId } = usePage();
  const late = useDoor(() => readLateWork(classId)[piece.id] ?? null);
  const isGiving = page.givingDay === piece.id;
  if (!late?.late) return null;
  const isDay = late.late === 'until' || isGiving;
  return (
    <Named name={LABELS.lateWork}>
      <ChoiceMenu
        label={`${LABELS.lateWork}: ${late.fullWords}`}
        choices={late.choices}
        chosen={isGiving ? 'until' : late.late}
        onChoose={id =>
          id === 'until' && !late.until
            ? page.giveDay(piece.id)
            : page.history.push(lateChosen(classId, piece, id, late.until))
        }
        placement="bottom start"
        isBoxed
      >
        {isDay ? LABELS.until : late.words} <Icon name="chevronSmall" />
      </ChoiceMenu>
      {isDay && (
        <DayBox
          key={String(isGiving)}
          id={`u|${piece.id}`}
          label={LABELS.lastDay}
          day={late.until}
          min={isGiving ? iso(piece.d) : ''}
          isFirst={isGiving}
          onLeave={day => {
            page.giveDay(null);
            if (!day) return;
            // A last day on the due date, or before it, is none.
            const isNone = day <= iso(piece.d);
            page.history.push(lateChosen(classId, piece, isNone ? 'stop' : 'until', isNone ? '' : day));
          }}
        />
      )}
    </Named>
  );
}
