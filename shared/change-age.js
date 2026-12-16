// @ts-check
/* change-age.js — the outbox tells the server how long ago a change was made, so the newer change wins whichever
   device reaches the server last (migrations/2026121601_newer_change_wins.sql).

   An age, not a date: the device's clock at the send less its clock at the change, so a clock that is wrong by a
   fixed amount cancels out, and the server's own clock is the only one that orders changes. The age is worked out
   at each attempt and never stored, so a retry an hour later says an hour more. shared/offline-queue.js calls both
   functions; nothing else does. */

/* Save functions that take `p_made_ms_ago`. Add one only after the migration that gives it the parameter is live:
   PostgREST finds a function by its argument names, so a name the server lacks is "no such function". */
export const FV_AGED_RPCS = /** @type {Record<string, boolean>} */ ({
  upsert_goal: true,
  upsert_reflection: true,
  upsert_core_self_assessment: true,
  save_report_config: true,
  save_term_rating: true,
  save_term_attendance: true,
  // Step 2 (migrations/2026121602 to 2026121604): each new function took the age from its first day (BORN_AGED).
  set_no_school_day: true,
  note_quiz_written: true,
  set_bank_offer: true,
  set_bank_answer: true,
  set_bank_review_status: true,
  update_course: true, // 2026121608: a class's settings, setting by setting
  set_student_note: true,
});

/* Step 2's functions never had a form without the age, so they always go with it: a first send that went without
   one would land as made now and beat every newer row. */
const BORN_AGED = /^(set_no_school_day|note_quiz_written|set_bank_(offer|answer|review_status))$/;

export const ChangeAge = {
  /** The server answered that it has no function taking the age (2026121601 stopped, or not there): for the rest
   * of this page the saves go without it, and are settled by arrival as before. */
  refused: false,

  /** What an entry keeps as made_at: the caller's date for the change, when it is a readable date not later than
   * now (a first send of something this device has held for weeks). Otherwise nothing, and created_at stands in.
   * @param {{ sendOptions?: { madeAt?: string | null } } | null | undefined} opts */
  madeAt(opts) {
    const when = opts && opts.sendOptions && opts.sendOptions.madeAt;
    const at = when ? Date.parse(when) : NaN;
    return at <= Date.now() ? new Date(at).toISOString() : undefined;
  },

  /** Sends one entry, with its age when its function takes one. The age goes on a copy: the stored payload stays as
   * it was queued, so the same write asked again still compares like with like.
   * @template R
   * @param {{ endpoint: string, created_at: string, made_at?: string }} entry
   * @param {Record<string, unknown>} payload what would be sent without an age
   * @param {unknown} options
   * @param {(endpoint: string, payload: any, options: any) => Promise<R>} send
   * @returns {Promise<R>} */
  async send(entry, payload, options, send) {
    const born = BORN_AGED.test(entry.endpoint);
    if ((ChangeAge.refused && !born) || !FV_AGED_RPCS[entry.endpoint]) return send(entry.endpoint, payload, options);
    const age = Math.max(0, Date.now() - Date.parse(entry.made_at || entry.created_at)) || 0;
    const res = await send(entry.endpoint, Object.assign({}, payload, { p_made_ms_ago: age }), options);
    const error = /** @type {{ error?: { code?: string, message?: string } | null } | null} */ (res)?.error;
    if (
      !error ||
      born ||
      !/PGRST202|could not find the function/i.test((error.code || '') + ' ' + (error.message || ''))
    ) {
      return res;
    }
    ChangeAge.refused = true;
    return send(entry.endpoint, payload, options);
  },
};

// The bridge: tests that run the outbox's text read it as a global.
Object.assign(window, { ChangeAge });
