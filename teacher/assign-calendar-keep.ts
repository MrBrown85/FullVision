// @ts-check
/* ── assign-calendar-keep.js — what the calendar keeps on the device (B3) ──
   Per class, in localStorage, sent nowhere but the No School days (docs/plans/assignments-calendar-plan.md,
   section B, Show and hide; No School This Day):

   - gb-assign-cal-hidden-pieces-<class>: the pieces hidden from the calendar
     (Hide From Calendar), by id;
   - gb-assign-cal-nodue-<class>: '1' while the pieces with no due date are
     hidden (the foot's No Due Date);
   - gb-assign-cal-noschool-<class>: the No School days, each with what it
     moved ({ day: [{ aid, from, to }] }, dates as days), so School Is On This
     Day can move back what still sits where the day put it. This one is a
     copy of the server's (shared/data-no-school.js).

   The 'gb-' keys are wiped at sign-out with the class's other device data.
   The modules hidden in the foot are AssignCalendar.hiddenModules. */
import { ClassCopies } from '../shared/class-copies.ts';
import { NoSchoolDays } from '../shared/data-no-school.ts';

import type { Dates, SavedDates } from './assign-calendar-rules.ts';
/** One piece's move across a No School day: its id and where it started and ended. */
export interface CalendarSkip {
  aid: string;
  from: SavedDates;
  to: Dates;
}
export const AssignCalendarKeep = (function () {
  'use strict';

  function _read(key: string) {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch (e) {
      return null;
    }
  }
  /**
   *@param value empty or null removes it
   */
  function _write(key: string, value: string[] | number | null) {
    try {
      var empty =
        value == null ||
        (Array.isArray(value) && !value.length) ||
        (typeof value === 'object' && !Object.keys(value).length);
      if (empty) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* a private window keeps it for this page only */
    }
  }

  /* ── Hidden pieces ─────────────────────────────────────── */
  function hiddenPieces(cid: string): string[] {
    var v = _read('gb-assign-cal-hidden-pieces-' + cid);
    return Array.isArray(v) ? v.map(String) : [];
  }
  function setHiddenPieces(cid: string, ids: string[]) {
    _write('gb-assign-cal-hidden-pieces-' + cid, ids);
  }

  /* ── No Due Date ───────────────────────────────────────── */
  function undatedHidden(cid: string) {
    return _read('gb-assign-cal-nodue-' + cid) === 1;
  }
  function setUndatedHidden(cid: string, hidden: boolean) {
    _write('gb-assign-cal-nodue-' + cid, hidden ? 1 : null);
  }

  /* ── No School days ────────────────────────────────────── */
  function noSchool(cid: string): Record<string, CalendarSkip[]> {
    var v = ClassCopies.parsed<Record<string, CalendarSkip[]> | null>('assign-cal-noschool', cid, null);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  }
  /* The one writer: the device's copy, then the server (shared/data-no-school.js; nothing in Demo Mode). */
  /**
   *@param moved null: School Is On
   */
  function setNoSchool(cid: string, day: number, moved: CalendarSkip[] | null) {
    var all = noSchool(cid);
    if (moved) all[String(day)] = moved;
    else delete all[String(day)];
    if (Object.keys(all).length) ClassCopies.trySet('assign-cal-noschool', cid, JSON.stringify(all));
    else ClassCopies.remove('assign-cal-noschool', cid);
    NoSchoolDays.saveDay(cid, day, moved);
  }

  return {
    hiddenPieces: hiddenPieces,
    setHiddenPieces: setHiddenPieces,
    undatedHidden: undatedHidden,
    setUndatedHidden: setUndatedHidden,
    noSchool: noSchool,
    setNoSchool: setNoSchool,
  };
})();

window.AssignCalendarKeep = AssignCalendarKeep; // bridge until the classic files that read it import it
