/* The server of step 2's browser specs: e2e/newer-wins-server.js with the three tables step 2 adds, each settled
   as its migration settles it (migrations/2026121602 to 2026121604). Tests only.

   - No School days: one row a class and day; the newer change wins; School Is On keeps the row, emptied; a piece
     the class does not have is left out of the moves; a change moves the class's version.
   - What Quiz Confirm wrote: one row a quiz, student and target; the newer note wins; no version moves.
   - Suggested for Your Bank: a student's sentences (newer approval wins), each answer by its own time, and the
     sheet's status, where Done stays done.
   It also keeps each piece's dates (update_assessment), which helpers.js mockAuth keeps device by device, so one
   device's moved date reaches the other; and it answers a quiz's tries with none. */
import { CLASS, UUID, makeServer } from './newer-wins-server.js';

const CAP = 180 * 86_400_000;
export const TAG = CLASS.sections[0].replace(/7(\d\d)$/, '8$1');
export const PIECES = [
  { id: 'a0000000-0000-4000-8000-000000000301', title: 'Lab Report' },
  { id: 'a0000000-0000-4000-8000-000000000302', title: 'Field Notes' },
];

/** @param {string} due the day both pieces are due, YYYY-MM-DD
 *  @param {boolean} [studentPage] the class's student page is on, as a class with quizzes has it */
export function makeStep2Server(due, studentPage) {
  const base = makeServer(CLASS);
  const db = Object.assign(base.db, {
    days: {}, // date → { off, moves, at }
    written: {}, // quiz → "student|target" → { mark, at }
    offers: {}, // "student|report" → { name, items, at, answers: { item: { a, at } } }
    reviews: {}, // report → { status, done, at }
    pieces: Object.fromEntries(PIECES.map(p => [p.id, { date_assigned: due, due_date: due }])),
    step2: [], // every step 2 write, in the order it arrived
  });
  const when = p => Date.now() - (p.p_made_ms_ago == null || p.p_made_ms_ago < 0 ? 0 : Math.min(p.p_made_ms_ago, CAP));
  const offer = p =>
    (db.offers[p.p_enrollment_id + '|' + p.p_term_key] ||= { name: '', items: null, at: -Infinity, answers: {} });

  const writes = {
    update_assessment(p) {
      const patch = p.p_patch || {};
      ['date_assigned', 'due_date'].forEach(k => k in patch && db.pieces[p.p_id] && (db.pieces[p.p_id][k] = patch[k]));
      db.version += 1;
    },
    set_no_school_day(p, at) {
      if (p.p_assessment_ids.length !== p.p_moves.length) return { code: '22023', message: 'one piece for each move' };
      const held = db.days[p.p_day];
      if (held && at < held.at) return;
      const moves = p.p_moves.map((m, i) => ({ ...m, aid: p.p_assessment_ids[i] })).filter(m => db.pieces[m.aid]);
      db.days[p.p_day] = { off: p.p_is_off, moves: p.p_is_off ? moves : [], at };
      db.version += 1;
    },
    note_quiz_written(p, at) {
      const quiz = (db.written[p.p_assessment_id] ||= {});
      const inClass = db.students.map(st => st.enrollment_id);
      p.p_cells
        .filter(c => inClass.includes(c.enrollment_id))
        .forEach(c => {
          const key = c.enrollment_id + '|' + c.target;
          if (!quiz[key] || at >= quiz[key].at) quiz[key] = { mark: c.mark, at };
        });
    },
    set_bank_offer(p, at) {
      const row = offer(p);
      if (at >= row.at) Object.assign(row, { name: p.p_student_name, items: p.p_items, at });
    },
    set_bank_answer(p, at) {
      const row = offer(p);
      if (!row.answers[p.p_item] || at >= row.answers[p.p_item].at) row.answers[p.p_item] = { a: p.p_answer, at };
    },
    set_bank_review_status(p, at) {
      const row = (db.reviews[p.p_term_key] ||= { status: null, done: false, at: -Infinity });
      const done = row.done || p.p_status === 'done';
      if (at >= row.at) Object.assign(row, { status: p.p_status, at });
      row.done = done;
    },
  };
  const lists = {
    list_no_school_days: () =>
      Object.fromEntries(
        Object.entries(db.days)
          .filter(([, d]) => d.off)
          .map(([day, d]) => [day, d.moves]),
      ),
    list_quiz_written: p =>
      Object.fromEntries(
        Object.entries(db.written[p.p_assessment_id] || {})
          .filter(([, c]) => c.mark)
          .map(([k, c]) => [k, c.mark]),
      ),
    list_quiz_tries: () => ({ students: [] }),
    list_bank_review(p) {
      const out = { by: {}, decided: {}, status: null, done: false };
      Object.entries(db.offers).forEach(([key, row]) => {
        const [sid, term] = key.split('|');
        if (term !== p.p_term_key) return;
        if (row.items) out.by[sid] = { name: row.name, items: row.items };
        Object.entries(row.answers).forEach(([item, e]) => (out.decided[sid + ':' + item] = e.a));
      });
      return Object.assign(
        out,
        db.reviews[p.p_term_key]
          ? { status: db.reviews[p.p_term_key].status, done: db.reviews[p.p_term_key].done }
          : {},
      );
    },
  };

  function handle(name, p) {
    p = p || {};
    if (lists[name]) return { res: { data: lists[name](p), error: null } };
    if (!writes[name]) {
      const out = base.handle(name, p);
      if (out.bundle) out.bundle.pieces = db.pieces;
      if (out.bundle && studentPage) out.bundle.course = { student_page_enabled: true, return_grades: 'on_save' };
      return out;
    }
    if (name !== 'update_assessment') db.step2.push({ name, params: p });
    if (p.p_idempotency_key && p.p_idempotency_key in db.answers) return { res: { data: null, error: null } };
    // No local id reaches the database (rule 6): refused, as a uuid column refuses it.
    const ids = [p.p_course_id, p.p_enrollment_id, p.p_assessment_id, p.p_id]
      .concat(
        p.p_assessment_ids || [],
        (p.p_cells || []).map(c => c.enrollment_id),
      )
      .filter(id => id != null && !UUID.test(id));
    if (ids.length) {
      db.refused.push(name + ' ' + ids[0]);
      return {
        res: { data: null, error: { code: '22P02', message: 'invalid input syntax for type uuid: "' + ids[0] + '"' } },
      };
    }
    const error = writes[name](p, when(p));
    if (error) return { res: { data: null, error } };
    if (p.p_idempotency_key) db.answers[p.p_idempotency_key] = null;
    return { res: { data: null, error: null } };
  }
  return { db, handle, sent: name => db.step2.filter(c => c.name === name).map(c => c.params) };
}

/** The class's two pieces on a device, once, both due on `due`: the device's own copy, which the class download
 *  then keeps in step with the server's dates. Call it after seedClass. */
export async function seedPieces(page, due) {
  await page.addInitScript(
    ([cid, pieces, tag, day]) => {
      localStorage.setItem('fv-build-assignCalendar', '1');
      if (localStorage.getItem('e2e-step-2-seeded')) return;
      localStorage.setItem('e2e-step-2-seeded', '1');
      localStorage.setItem(
        'gb-assessments-' + cid,
        JSON.stringify(
          pieces.map(p => ({ id: p.id, title: p.title, type: 'summative', date: day, dueDate: day, tagIds: [tag] })),
        ),
      );
    },
    [CLASS.cid, PIECES, TAG, due],
  );
}

/** A weekday in the middle of this month, so the calendar shows it whenever the spec runs: its date, the calendar's
 *  number for it (days since 1970-01-01), and the next school day. */
export function midMonthWeekday() {
  const now = new Date();
  let ms = Date.UTC(now.getFullYear(), now.getMonth(), 14);
  while (new Date(ms).getUTCDay() !== 3) ms += 86_400_000; // a Wednesday: the next school day is the Thursday
  const iso = t => new Date(t).toISOString().slice(0, 10);
  return { date: iso(ms), day: ms / 86_400_000, next: iso(ms + 86_400_000) };
}

export const sentAll = (page, expect) =>
  expect.poll(() => page.evaluate(() => window.v2Queue.stats().queued), { timeout: 30_000 }).toBe(0);
