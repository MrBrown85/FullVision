// @ts-check
/* student-records-sync.js — what Step 1 of the move to the server adds to a class load, for a student's goals,
   reflections and self-assessments, a class's report layout and its term ratings
   (migrations/2026121601_newer_change_wins.sql):

   - the two reads the class download does not carry (goal dates, self-assessments), inside the load;
   - the one-time set-aside of what this device holds and the server lacks. Nothing is deleted;
   - the sends for a class that was still being made on this device when the work was typed;
   - the first send of a report layout the server never got.

   A plain script's worth of code in a module: it reads shared/data.js and its neighbours through their globals, as
   they do each other, and gives the page one name. */
import { _persistFollowUpCreate, _persistObservationCreate } from './data-observations.ts';
import { DeadLeftovers } from './dead-leftovers.ts';
import { noteDeviceOnlyLayout } from './device-only-count.ts';
import type { Bag, Json } from './device-only-held.ts';

export type RecordField = 'goalDates' | 'coreSelf';

/** One of the two reads the class load makes (window.v2.listCourseGoalDates, listCourseCoreSelfAssessments). */
type RecordsRead = (cid: string) => Promise<RpcResult<'list_course_goal_dates' | 'list_course_core_self_assessments'>>;

/** The class's parts as this device kept them (shared/data.ts hands over its whole `userEdits`); a part the class
 * never had is absent. Each is keyed by student, then by what the part is kept under. */
export interface ReplayHeld {
  goals?: Record<string, Record<string, unknown>>;
  reflections?: Record<string, Record<string, unknown>>;
  coreSelf?: Record<string, Record<string, Record<string, import('../types/strict/L5-29').CoreSelfEntry>>>;
  overrides?: Record<string, Record<string, DataSectionOverride>>;
  observations?: Record<string, FvObservation[]>;
  flags?: Record<string, boolean>;
  termRatings?: Record<string, Record<string, ReplayRating>>;
  reportConfig?: Record<string, unknown> | null;
}

/** A term rating as far as replay reads it; the rest goes to the server as it is. */
interface ReplayRating {
  modified?: string | null;
  absences?: number | null;
  lates?: number | null;
  [field: string]: unknown;
}

/** The window.v2 calls replay makes. */
interface ReplayApi extends Pick<
  V2Api,
  'saveCoreSelfAssessment' | 'saveSectionOverride' | 'saveTermRating' | 'saveTermAttendance'
> {
  saveGoal(sid: string, sec: string, text: unknown): unknown;
  saveReflection(sid: string, sec: string, text: unknown, confidence: unknown): unknown;
}

/**@param depth how far below the student one entry is */
async function _readStudentRecords(cid: string, field: RecordField, read: RecordsRead | undefined, depth: number) {
  try {
    const res = read && (await read(cid));
    if (!res || res.error) return;
    // A save still waiting is not in this answer: keep the copy, and read again once the outbox is empty.
    if (_hasUnsentWrites()) return void _handleExternalCourseUpdate(cid, 'student-records');
    const data = _rpcObject(res.data !== undefined ? res.data : res) || {};
    _setAsideServerLacks(cid, field, data, depth);
    const before = JSON.stringify(field === 'coreSelf' ? getCoreSelf(cid) : getGoalDates(cid));
    _persistLoadedField(cid, field, data);
    // A refresh redraws the page when the class's version moved; these two do not move it, so they say so here.
    const now = JSON.stringify(field === 'coreSelf' ? getCoreSelf(cid) : getGoalDates(cid));
    if (now !== before && _refreshState[cid]) _refreshState[cid].records = true;
  } catch (e) {
    console.warn('The read of ' + field + ' failed for ' + cid + ':', e);
  }
}
/* Once for each class on this device, before the first answer replaces the copy: every entry this device holds
   that the answer lacks (never sent, refused, or under a student's old local id) is moved to
   gb-core-self-held-<class> or gb-goal-dates-held-<class>. Shown nowhere and never sent; counted each day
   (shared/device-only-held.js). Nothing is deleted. */
function _setAsideServerLacks(cid: string, field: RecordField, server: Bag, depth: number) {
  const key = (field === 'coreSelf' ? 'gb-core-self-held-' : 'gb-goal-dates-held-') + cid;
  if (_refreshMustSkip(cid, field) || localStorage.getItem(key) !== null) return;
  /**
   *@returns what `theirs` lacks
   */
  const lacks = (mine: Json | undefined, theirs: Json | undefined, left: number): Json | undefined => {
    if (!left) return theirs === undefined ? mine : undefined;
    const out: Bag = {};
    Object.keys(mine || {}).forEach(k => {
      const v = lacks((mine as Bag)[k], ((theirs || {}) as Bag)[k], left - 1);
      if (v !== undefined) out[k] = v;
    });
    return Object.keys(out).length ? out : undefined;
  };
  const mine = field === 'coreSelf' ? getCoreSelf(cid) : getGoalDates(cid);
  _safeLSSet(key, JSON.stringify(lacks(mine, server, depth + 1) || {}));
}

export const StudentRecordsSync = {
  /** Goal dates and self-assessments are not in the class download: each has its own small read, part of every
   * class load that reached the server, so an edit made while a read is in the air is kept (_persistLoadedField).
   * A failed read leaves this device's copy as it is.
   **/
  reads(cid: string): Promise<unknown> {
    if (!_useSupabase || !_isUuid(cid) || !window.v2) return Promise.resolve();
    if (_refreshState[cid]) _refreshState[cid].records = false;
    return Promise.all([
      _readStudentRecords(cid, 'goalDates', window.v2.listCourseGoalDates, 1),
      _readStudentRecords(cid, 'coreSelf', window.v2.listCourseCoreSelfAssessments, 2),
    ]);
  },

  /** The last step of a class load that went through the class download (shared/data.js, _initClassData): the two
   * reads, while the load's snapshot still protects an edit made meanwhile. The older load reads them itself
   * (shared/data-profile-summaries.js).*/
  afterLoad(cid: string): Promise<unknown> | undefined {
    DeadLeftovers.classStarters(cid); // a class's own old starters go once the server's list holds them
    return _classBundleEnabled() && !_loadError[cid] ? StudentRecordsSync.reads(cid) : undefined;
  },

  /** A class made on this device has reached the server: what was saved in it while its create waited is sent,
   * each behind its student's (and its section's) own save (shared/data.js, _moveCourseDataLocalToCanonical).
   *@param held the class's parts, as this device kept them */
  replay(cid: string, held: ReplayHeld) {
    if (!_writesEnabled() || !window.v2) return;
    try {
      const v2 = window.v2 as V2Api & ReplayApi;
      const each = <V>(
        map: Record<string, Record<string, V>> | undefined,
        fn: (a: string, b: string, value: V) => void,
      ) => Object.keys(map || {}).forEach(a => Object.keys(map![a] || {}).forEach(b => fn(a, b, map![a][b])));
      each(held.goals, (sid, sec, text) => text && v2.saveGoal(sid, sec, text));
      each(
        held.reflections,
        (sid, sec, r) =>
          r &&
          v2.saveReflection(sid, sec, (r as { text: string }).text, (r as { confidence?: number }).confidence || null),
      );
      each(held.coreSelf, (sid, term, cores) =>
        Object.keys(cores || {}).forEach(core => {
          const e = cores[core] || {};
          v2.saveCoreSelfAssessment(sid, core, term, e.level, e.text!, e.goal!);
        }),
      );
      each(
        held.overrides,
        (sid, sec, o) => o && Number(o.level) > 0 && v2.saveSectionOverride(sid, sec, Number(o.level), o.reason || ''),
      );
      // An observation with a server id is there already. Its follow-ups wait behind it.
      Object.keys(held.observations || {}).forEach(sid =>
        (held.observations![sid] || []).forEach(ob => {
          if (!ob || _isUuid(ob.id)) return;
          _persistObservationCreate(cid, sid, ob);
          (ob.followUps || []).forEach(f => f && !_isUuid(f.id) && _persistFollowUpCreate(cid, ob.id, f));
        }),
      );
      Object.keys(held.flags || {}).forEach(
        sid => held.flags![sid] && _isSendableId(sid) && setEnrollmentFlag(sid, true),
      );
      each(held.termRatings, (sid, termId, rating) => {
        const t = _termNumber(termId);
        if (!rating || !(t >= 1 && t <= 6) || !_isSendableId(sid)) return;
        const patch = _termRatingPatch(rating);
        if (Object.keys(patch).length) v2.saveTermRating(sid, t, patch, { madeAt: rating.modified });
        if (rating.absences != null || rating.lates != null)
          v2.saveTermAttendance(sid, t, rating.absences as number | null, rating.lates as number | null);
      });
      if (held.reportConfig) saveReportConfig(cid, held.reportConfig);
    } catch (e) {
      console.warn('Sending what a new class held failed for ' + cid + ':', e);
    }
  },

  /** A class download answered with no layout, and this device has one that no save is carrying: it is sent, once
   * for the class on this device (the note is a view key, fv-sent-up:<class>:report-config). A layout has no date
   * of its own, so this is the only case it is sent in. The note is written once the outbox holds the save: a save
   * the outbox refused (it is full) leaves none, and the next load tries again.*/
  sendLayout(cid: string) {
    const sent = 'fv-sent-up:' + cid + ':report-config';
    if (!noteDeviceOnlyLayout(cid) || localStorage.getItem(sent)) return;
    saveReportConfig(cid, getReportConfig(cid));
    const q = window.v2Queue;
    const held =
      !q || q.queued('save_report_config').some((e: QueuedCopy) => !!e.payload && e.payload.p_course_id === cid);
    if (held) _safeLSSet(sent, '1');
  },
};

// The bridge: shared/data.js and the tests read it as a global.
Object.assign(window, { StudentRecordsSync });
