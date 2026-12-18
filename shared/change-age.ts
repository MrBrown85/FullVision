// @ts-check
/* change-age.js — the outbox tells the server how long ago a change was made, so the newer change wins whichever
   device reaches the server last (migrations/2026121601_newer_change_wins.sql).

   An age, not a date: the device's clock at the send less its clock at the change, so a clock that is wrong by a
   fixed amount cancels out, and the server's own clock is the only one that orders changes. The age is worked out
   at each attempt and never stored, so a retry an hour later says an hour more. shared/offline-queue.js calls both
   functions; nothing else does.

   The server places a change at its own clock when the request reaches it, less the age. So a request that is slow to
   arrive (a token refresh, a new connection, a slow network) is placed later than it was made, by the time it took.
   Two saves of one record from this device go one after the other (the outbox's key); if the first was slow, the
   second, made a moment later, could be placed before it and the server would keep the first (issue 2772). So each
   send is placed no earlier than the latest time the server can have placed this device's last send of the same
   record, when the change was made after that one: the age sent is never more than the time since then. */

/* Save functions that take `p_made_ms_ago`. Add one only after the migration that gives it the parameter is live:
   PostgREST finds a function by its argument names, so a name the server lacks is "no such function". */
export const FV_AGED_RPCS = {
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
  // Take Back (migrations/2026121701): the three Return calls took the age, and take_back_return was born with it.
  return_grades: true,
  return_work: true,
  return_for_revision: true,
  take_back_return: true,
  // 2026121716: Recently Deleted. A delete and a restore of one piece share one slot (SLOT_OF).
  delete_assessment: true,
  restore_assessment: true,
  // 2026121801: marks. Each part of a cell (its score, status, Overall Comment, a criterion, a competency, a check box)
  // keeps its own time, and a Clear (of a cell, a row or a column) keeps one for what it cleared.
  upsert_score: true,
  upsert_tag_score: true,
  upsert_rubric_score: true,
  clear_score: true,
  set_score_status: true,
  save_score_comment: true,
  set_rubric_check: true,
  clear_row_scores: true,
  clear_column_scores: true,
} as Record<string, boolean>;

/* Step 2's functions never had a form without the age, so they always go with it: a first send that went without
   one would land as made now and beat every newer row. */
const BORN_AGED =
  /^(set_no_school_day|note_quiz_written|set_bank_(offer|answer|review_status)|take_back_return|restore_assessment)$/;

/* Calls that change one thing more than one way share one slot per record, so a send of one is placed no earlier than
   this device's last send of another: a Return a second after a slow Take Back of one cell (Take Back's plan, section
   6), a Restore a second after a slow Delete of one piece (Recently Deleted's plan, section 4), a mark a second after
   a slow Clear of its cell. */
const SLOT_OF = {
  return_grades: 'return',
  return_work: 'return',
  return_for_revision: 'return',
  take_back_return: 'return',
  delete_assessment: 'assessment deleted',
  restore_assessment: 'assessment deleted',
  // A mark a second after a slow Clear of the same cell, or a criterion a second after a slow level (2026121801).
  upsert_score: 'mark',
  upsert_tag_score: 'mark',
  upsert_rubric_score: 'mark',
  clear_score: 'mark',
  set_score_status: 'mark',
  save_score_comment: 'mark',
  set_rubric_check: 'mark',
} as Record<string, string>;

export const ChangeAge = {
  /** The server answered that it has no function taking the age (2026121601 stopped, or not there): for the rest
   * of this page the saves go without it, and are settled by arrival as before. */
  refused: false,

  /** For each record this page has sent an aged save of (the function and the outbox's key): when the change sent
   * last was made, and the latest time the server can have placed it, both by this device's clock. The server places
   * a send before it answers, so that is the answer's time less the age the send carried.
   * @type {Map<string, { made: number, by: number }>} */
  placed: new Map(),

  /** What an entry keeps as made_at: the caller's date for the change, when it is a readable date not later than
   * now (a first send of something this device has held for weeks). Otherwise nothing, and created_at stands in.
   **/
  madeAt(opts: { sendOptions?: { madeAt?: string | null } } | null | undefined) {
    const when = opts && opts.sendOptions && opts.sendOptions.madeAt;
    const at = when ? Date.parse(when) : NaN;
    return at <= Date.now() ? new Date(at).toISOString() : undefined;
  },

  /** Sends one entry, with its age when its function takes one. The age goes on a copy: the stored payload stays as
   * it was queued, so the same write asked again still compares like with like.
   *@param payload what would be sent without an age
   **/
  async send<R>(
    entry: { endpoint: string; created_at: string; made_at?: string; key?: string | null },
    payload: Record<string, unknown>,
    options: QueueSendOptions,
    send: (endpoint: string, payload: Record<string, unknown>, options: QueueSendOptions) => Promise<R>,
  ): Promise<R> {
    const born = BORN_AGED.test(entry.endpoint);
    if ((ChangeAge.refused && !born) || !FV_AGED_RPCS[entry.endpoint]) return send(entry.endpoint, payload, options);
    const made = Date.parse(entry.made_at || entry.created_at);
    const slot = entry.key ? (SLOT_OF[entry.endpoint] || entry.endpoint) + ' ' + entry.key : null;
    const last = slot ? ChangeAge.placed.get(slot) : undefined;
    const sentAt = Date.now();
    let age = Math.max(0, sentAt - made) || 0;
    // Made after the last send of this record: placed no earlier than that one can have been.
    if (last && made >= last.made) age = Math.max(0, Math.min(age, sentAt - last.by));
    let res;
    try {
      res = await send(entry.endpoint, Object.assign({}, payload, { p_made_ms_ago: age }), options);
    } finally {
      // Kept whatever the answer: a send whose answer was lost may still have landed.
      if (slot && isFinite(made)) {
        const by = Date.now() - age;
        ChangeAge.placed.set(slot, {
          made: Math.max(made, last ? last.made : made),
          by: Math.max(by, last ? last.by : by),
        });
      }
    }
    const error = (res as { error?: { code?: string; message?: string } | null } | null)?.error;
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
