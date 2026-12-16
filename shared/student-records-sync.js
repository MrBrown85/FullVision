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
import { DeadLeftovers } from './dead-leftovers.js';
import { noteDeviceOnlyLayout } from './device-only-count.js';

/** @typedef {'goalDates' | 'coreSelf'} RecordField */

/** @param {string} cid @param {RecordField} field @param {((cid: string) => Promise<any>) | undefined} read
 *  @param {number} depth how far below the student one entry is */
async function _readStudentRecords(cid, field, read, depth) {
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
/** @param {string} cid @param {RecordField} field @param {Record<string, any>} server @param {number} depth */
function _setAsideServerLacks(cid, field, server, depth) {
  const key = (field === 'coreSelf' ? 'gb-core-self-held-' : 'gb-goal-dates-held-') + cid;
  if (_refreshMustSkip(cid, field) || localStorage.getItem(key) !== null) return;
  /** @param {any} mine @param {any} theirs @param {number} left @returns {any} what `theirs` lacks */
  const lacks = (mine, theirs, left) => {
    if (!left) return theirs === undefined ? mine : undefined;
    /** @type {Record<string, any>} */
    const out = {};
    Object.keys(mine || {}).forEach(k => {
      const v = lacks(mine[k], (theirs || {})[k], left - 1);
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
   * @param {string} cid @returns {Promise<unknown>} */
  reads(cid) {
    if (!_useSupabase || !_isUuid(cid) || !window.v2) return Promise.resolve();
    if (_refreshState[cid]) _refreshState[cid].records = false;
    return Promise.all([
      _readStudentRecords(cid, 'goalDates', window.v2.listCourseGoalDates, 1),
      _readStudentRecords(cid, 'coreSelf', window.v2.listCourseCoreSelfAssessments, 2),
    ]);
  },

  /** The last step of a class load that went through the class download (shared/data.js, _initClassData): the two
   * reads, while the load's snapshot still protects an edit made meanwhile. The older load reads them itself
   * (shared/data-profile-summaries.js). @param {string} cid @returns {Promise<unknown> | undefined} */
  afterLoad(cid) {
    DeadLeftovers.classStarters(); // the teacher's starters are the server's now: a class's own old list can go
    return _classBundleEnabled() && !_loadError[cid] ? StudentRecordsSync.reads(cid) : undefined;
  },

  /** A class made on this device has reached the server: what was saved in it while its create waited is sent,
   * each behind its student's (and its section's) own save (shared/data.js, _moveCourseDataLocalToCanonical).
   * Level overrides and observations are not sent here.
   * @param {string} cid @param {Record<string, any>} held the class's parts, as this device kept them */
  replay(cid, held) {
    if (!_writesEnabled() || !window.v2) return;
    try {
      const v2 = /** @type {Record<string, (...args: any[]) => any>} */ (window.v2);
      /** @param {any} map @param {(a: string, b: string, value: any) => void} fn */
      const each = (map, fn) =>
        Object.keys(map || {}).forEach(a => Object.keys(map[a] || {}).forEach(b => fn(a, b, map[a][b])));
      each(held.goals, (sid, sec, text) => text && v2.saveGoal(sid, sec, text));
      each(held.reflections, (sid, sec, r) => r && v2.saveReflection(sid, sec, r.text, r.confidence || null));
      each(held.coreSelf, (sid, term, cores) =>
        Object.keys(cores || {}).forEach(core => {
          const e = cores[core] || {};
          v2.saveCoreSelfAssessment(sid, core, term, e.level, e.text, e.goal);
        }),
      );
      Object.keys(held.flags || {}).forEach(
        sid => held.flags[sid] && _isSendableId(sid) && setEnrollmentFlag(sid, true),
      );
      each(held.termRatings, (sid, termId, rating) => {
        const t = _termNumber(termId);
        if (!rating || !(t >= 1 && t <= 6) || !_isSendableId(sid)) return;
        const patch = _termRatingPatch(rating);
        if (Object.keys(patch).length) v2.saveTermRating(sid, t, patch, { madeAt: rating.modified });
        if (rating.absences != null || rating.lates != null)
          v2.saveTermAttendance(sid, t, rating.absences, rating.lates);
      });
      if (held.reportConfig) saveReportConfig(cid, held.reportConfig);
    } catch (e) {
      console.warn('Sending what a new class held failed for ' + cid + ':', e);
    }
  },

  /** A class download answered with no layout, and this device has one that no save is carrying: it is sent, once
   * for the class on this device (the note is a view key, fv-sent-up:<class>:report-config). A layout has no date
   * of its own, so this is the only case it is sent in. The note is written once the outbox holds the save: a save
   * the outbox refused (it is full) leaves none, and the next load tries again. @param {string} cid */
  sendLayout(cid) {
    const sent = 'fv-sent-up:' + cid + ':report-config';
    if (!noteDeviceOnlyLayout(cid) || localStorage.getItem(sent)) return;
    saveReportConfig(cid, getReportConfig(cid));
    const q = window.v2Queue;
    const held =
      !q || q.queued('save_report_config').some((/** @type {any} */ e) => !!e.payload && e.payload.p_course_id === cid);
    if (held) _safeLSSet(sent, '1');
  },
};

// The bridge: shared/data.js and the tests read it as a global.
Object.assign(window, { StudentRecordsSync });
