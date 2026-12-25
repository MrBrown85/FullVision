import { useEffect, useState } from 'react';
import { isoOf } from '../../../../data-api/dayNumbers.ts';
import type { Point } from '../../../../ui/PointMenu.tsx';
import type { CalendarPiece } from '../../model/calendarLayout.ts';
import { usePage } from '../pageContext.ts';
import { BarMenu } from './BarMenu.tsx';
import css from './Calendar.module.css';
import { DayMenu } from './DayMenu.tsx';
import { Foot } from './Foot.tsx';
import { Grid } from './Grid.tsx';
import { Top } from './Top.tsx';
import { barOf, useCalendar } from './useCalendar.ts';

/** What a menu is open on, and where. */
export type MenuAt =
  | { readonly on: 'bar'; readonly piece: CalendarPiece; readonly at: Point }
  | { readonly on: 'day'; readonly day: number; readonly at: Point };

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** A month of the class's assessments, each a bar from the day it is assigned to the day it is due. */
export function Calendar() {
  const { classId, ways } = usePage();
  const page = useCalendar();
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const makeNew = (from: number, to: number) => {
    const days = new URLSearchParams({ course: classId, assigned: isoOf(from), due: isoOf(to) });
    ways.go(`${ways.newPage.split('?')[0] ?? ''}?${days.toString()}`);
  };
  // The fields that come up over the month stay in sight, so a bar they would cover is brought out from under them.
  const selected = page.piece?.id;
  useEffect(() => {
    if (selected) barOf(selected)?.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
  }, [selected]);
  const close = () => setMenu(null);
  return (
    <div className={css['page']}>
      <Top page={page} onMenu={setMenu} />
      <Grid page={page} onMenu={setMenu} onNew={makeNew} />
      <Foot page={page} />
      {menu?.on === 'bar' && <BarMenu page={page} piece={menu.piece} at={menu.at} onClose={close} />}
      {menu?.on === 'day' && <DayMenu page={page} day={menu.day} at={menu.at} onNew={makeNew} onClose={close} />}
    </div>
  );
}
