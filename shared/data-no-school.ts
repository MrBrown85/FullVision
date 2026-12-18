// @ts-check
/* data-no-school.js — a class's No School days on the server (migrations/2026121602_no_school_day.sql), so a day
   is shaded on every device and School Is On This Day works from any of them. The device's copy stays where it
   was (gb-assign-cal-noschool-<class>: { "<day>": [{ aid, from, to }] }, days counted from 1970-01-01);
   teacher/assign-calendar-keep.js is its one writer and calls `saveDay` after each change. */
import { ClassCopies } from './class-copies.ts';
import { OLDEST, firstSend, readPart, sendChange, writeWaits } from './server-copy.ts';

const PART = 'assign-cal-noschool';
const iso = (day: number | string) => new Date(Number(day) * 86400000).toISOString().slice(0, 10);
const _readAt: Record<string, number | undefined> = {};
const _failedAt: Record<string, number | undefined> = {};

export const NoSchoolDays = {
  /** One day's change. The pieces go as their own argument, so one made offline holds the entry back and is
   * re-keyed when it lands; the server writes each id into its move. A class still being made sends nothing: its
   * days go at the calendar's first read.
   *@param moved null: School Is On
   * */
  saveDay(cid: string, day: number, moved: { aid: string }[] | null, madeAt?: string) {
    if (!_isUuid(cid)) return;
    // A piece with no server id, and none on its way, cannot be named there: its move stays on this device.
    const moves = (moved || []).filter(m => _isSendableId(m.aid));
    sendChange(
      'set_no_school_day',
      {
        p_course_id: cid,
        p_day: iso(day),
        p_is_off: !!moved,
        p_assessment_ids: moves.map(m => m.aid),
        p_moves: moves,
      },
      'noschool:' + cid + ':' + day,
      madeAt!,
    );
  },

  /** Reads the class's days, when the calendar opens (`opened`) or the class's version has moved since the last
   * read, and calls `changed` if the device's copy is not what it was. The first read for a class on this device
   * first sends each day the answer lacks.*/
  async readDays(cid: string, opened: boolean, changed: () => void) {
    const version = _classVersion[cid] || 0;
    if (!_isUuid(cid) || (!opened && (_readAt[cid] === version || Date.now() - (_failedAt[cid] || 0) < 60000))) return;
    _readAt[cid] = version;
    const server = await readPart('list_no_school_days', { p_course_id: cid });
    if (!server) return void ((_readAt[cid] = undefined), (_failedAt[cid] = Date.now()));
    const mine = ClassCopies.parsed<Record<string, { aid: string }[]>>(PART, cid, {});
    if (firstSend(cid + ':noschool')) {
      Object.keys(mine).forEach(day => server[iso(day)] || NoSchoolDays.saveDay(cid, Number(day), mine[day], OLDEST));
    }
    if (writeWaits(['set_no_school_day'], p => p.p_course_id === cid)) return;
    const next: Record<string, unknown> = {};
    Object.keys(server).forEach(date => (next[String(Date.parse(date) / 86400000)] = server[date]));
    const text = JSON.stringify(next);
    if (text === JSON.stringify(mine)) return;
    if (text === '{}') ClassCopies.remove(PART, cid);
    else ClassCopies.trySet(PART, cid, text);
    changed();
  },
};

/* A piece made offline got its server id: the copy's moves name it by the new one. */
export function _noSchoolRekeyed(e: Event) {
  const d = (e as CustomEvent).detail || {};
  const all = d.kind === 'assessment' ? ClassCopies.parsed(PART, d.cid, null) : null;
  if (!all) return;
  const text = JSON.stringify(all, (k, v) => (k === 'aid' && v === d.from ? d.to : v));
  if (text !== JSON.stringify(all)) ClassCopies.trySet(PART, d.cid, text);
}
document.addEventListener('fv:id-rekeyed', _noSchoolRekeyed);
