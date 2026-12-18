/**
 * The outbox says how long ago a change was made (the server move, step 1; the server's side is
 * migrations/2026121601_newer_change_wins.sql).
 *
 * Seven saves are in FV_AGED_RPCS (shared/change-age.ts). Each attempt of one sends p_made_ms_ago: this device's
 * clock now, less its clock when the change was made. The age is worked out at the send and never stored, so a
 * retry says more, and the stored payload stays as it was queued. A server without the migration answers "no such
 * function"; the save is sent again without the age, and the page stops adding it.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { FV_AGED_RPCS } from '../shared/change-age.ts';
import { CID, ENR, SEC, openClass, setOnline, signIn, stored } from './helpers/signed-in-class.js';

const SIX = [
  'upsert_goal',
  'upsert_reflection',
  'upsert_core_self_assessment',
  'save_report_config',
  'save_term_rating',
  'save_term_attendance',
  'update_course', // 2026121608: a class's settings
  'set_student_note',
];
const SAVES = {
  upsert_goal: () => window.v2.saveGoal(ENR, SEC, 'Read every day'),
  upsert_reflection: () => window.v2.saveReflection(ENR, SEC, 'I read more this term', 3),
  upsert_core_self_assessment: () => window.v2.saveCoreSelfAssessment(ENR, 'CT', 'T1', 3, 'I can explain', null),
  save_report_config: () => window.v2.saveReportConfig(CID, { header: { enabled: true } }, null),
  save_term_rating: () => window.v2.saveTermRating(ENR, 1, { narrativeHtml: '<p>A strong term</p>' }),
  save_term_attendance: () => window.v2.saveTermAttendance(ENR, 1, 2, 0),
  update_course: () => saveCourseConfig(CID, Object.assign({}, getCourseConfig(CID), { decayWeight: 0.2 })),
  set_student_note: () => window.v2.setStudentNote(ENR, 'Needs large print'),
};
// Marks (migrations/2026121801): the one-cell saves, which take no idempotency key.
const MARKS = [
  'upsert_score',
  'upsert_tag_score',
  'upsert_rubric_score',
  'clear_score',
  'set_score_status',
  'save_score_comment',
  'set_rubric_check',
  'clear_row_scores',
  'clear_column_scores',
];
const AID = 'e0000000-0000-4000-8000-000000000300';
const T0 = new Date('2026-12-16T17:00:00Z').getTime();

let s;
beforeEach(async () => {
  s = signIn();
  await openClass(s.fake);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});
afterEach(() => {
  vi.useRealTimers();
  s.signOut();
});

describe('the saves that take an age', () => {
  it('are the list, and no other', () => {
    // Step 2's five took the age from the day they were made (tests/server-move-step-2.test.js holds them to the SQL).
    const STEP_2 = [
      'set_no_school_day',
      'note_quiz_written',
      'set_bank_offer',
      'set_bank_answer',
      'set_bank_review_status',
    ];
    // Take Back (2026121701): the three Return calls and take_back_return, each sending its own key (not listed in
    // FV_IDEMPOTENT_RPCS, as return_grades never was). tests/take-back-data.test.js holds their shared slot.
    const RETURNS = ['return_grades', 'return_work', 'return_for_revision', 'take_back_return'];
    // Recently Deleted (migrations/2026121716): restore was made with the age; delete took it there.
    STEP_2.push('delete_assessment', 'restore_assessment');
    expect(Object.keys(FV_AGED_RPCS).sort()).toEqual(SIX.concat(STEP_2, RETURNS, MARKS).sort());
    SIX.concat(STEP_2).forEach(name => expect(FV_IDEMPOTENT_RPCS[name], name + ' is keyed').toBe(true));
  });

  it.each(SIX)('%s: sent with how long ago it was made, and stored without it', async name => {
    setOnline(false);
    SAVES[name]();
    await settle();
    const stored = JSON.stringify(window.v2Queue.queued(name)[0].payload);
    expect(stored).not.toContain('p_made_ms_ago');
    vi.setSystemTime(T0 + 90_000);
    s.fake.failNext(name, 1);
    await s.sendAll();
    // The answer was lost: the entry is still queued, exactly as it was.
    expect(JSON.stringify(window.v2Queue.queued(name)[0].payload)).toBe(stored);
    vi.setSystemTime(T0 + 3_690_000);
    await s.sendAll();
    await s.sendAll();
    const ages = s.callsTo(name).map(p => p.p_made_ms_ago);
    expect(ages[0]).toBe(90_000);
    // It grows between two attempts: the retry an hour later says an hour more.
    expect(ages[ages.length - 1]).toBe(3_690_000);
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });
  });

  it('a clock that went backwards sends 0, never a negative age', async () => {
    setOnline(false);
    SAVES.upsert_goal();
    await settle();
    vi.setSystemTime(T0 - 600_000);
    await s.sendAll();
    expect(s.callsTo('upsert_goal')[0].p_made_ms_ago).toBe(0);
  });

  it('a save not in the list carries none', async () => {
    _writeRpc('upsert_category', { p_id: null, p_course_id: CID, p_name: 'Tests', p_weight: 100, p_display_order: 0 });
    window.v2.saveSectionOverride(ENR, SEC, 3, 'Seen in class');
    await settle();
    await s.sendAll();
    const others = s.fake.calls.filter(c => !FV_AGED_RPCS[c.name] && c.params.p_idempotency_key);
    expect(others.length).toBeGreaterThan(0);
    s.fake.calls.forEach(c => {
      if (!FV_AGED_RPCS[c.name]) expect('p_made_ms_ago' in c.params, c.name).toBe(false);
    });
  });
});

describe('a mark (2026121801)', () => {
  it('saved offline on a laptop goes with how long ago it was made', async () => {
    setOnline(false);
    _writeRpc('upsert_score', { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 3 });
    _writeRpc('set_score_status', { p_enrollment_id: ENR, p_assessment_id: AID, p_status: 'LATE' });
    await settle();
    vi.setSystemTime(T0 + 7_200_000);
    setOnline(true);
    await s.sendAll();
    expect(s.callsTo('upsert_score').map(p => p.p_made_ms_ago)).toEqual([7_200_000]);
    expect(s.callsTo('set_score_status').map(p => p.p_made_ms_ago)).toEqual([7_200_000]);
  });

  it('a clear made just after a slow level of the same cell is placed after it', async () => {
    // Two endpoints, one cell: they share the slot, so the clear is never placed before the level it followed.
    const placed = [];
    s.fake.on('upsert_score', p => {
      vi.setSystemTime(Date.now() + 1_500);
      placed.push(['level', Date.now() - p.p_made_ms_ago]);
      vi.setSystemTime(Date.now() + 10);
      return { data: null, error: null };
    });
    s.fake.on('clear_score', p => {
      vi.setSystemTime(Date.now() + 10);
      placed.push(['clear', Date.now() - p.p_made_ms_ago]);
      vi.setSystemTime(Date.now() + 10);
      return { data: null, error: null };
    });
    setOnline(false);
    _writeRpc('upsert_score', { p_enrollment_id: ENR, p_assessment_id: AID, p_value: 3 });
    vi.setSystemTime(T0 + 200);
    _writeRpc('clear_score', { p_enrollment_id: ENR, p_assessment_id: AID });
    await settle();
    setOnline(true);
    await s.sendAll();
    await s.sendAll();
    expect(placed.map(p => p[0])).toEqual(['level', 'clear']);
    expect(placed[1][1]).toBeGreaterThanOrEqual(placed[0][1]);
  });
});

describe('a change made before now (a first send of something this device has held)', () => {
  it('is aged from the date it was made', async () => {
    setOnline(false);
    window.v2.saveTermRating(
      ENR,
      1,
      { narrativeHtml: '<p>Typed last week</p>' },
      { madeAt: new Date(T0 - 7 * 86_400_000).toISOString() },
    );
    await settle();
    expect(stored('save_term_rating')[0].made_at).toBe(new Date(T0 - 7 * 86_400_000).toISOString());
    await s.sendAll();
    expect(s.callsTo('save_term_rating')[0].p_made_ms_ago).toBe(7 * 86_400_000);
  });

  it.each([
    ['in the future', new Date(T0 + 86_400_000).toISOString()],
    ['not a date', 'last Tuesday'],
    ['missing', undefined],
  ])('a date %s is ignored: the save is aged from when it was queued', async (_, madeAt) => {
    setOnline(false);
    window.v2.saveTermRating(ENR, 1, { narrativeHtml: '<p>Now</p>' }, { madeAt });
    await settle();
    expect(stored('save_term_rating')[0].made_at).toBeUndefined();
    vi.setSystemTime(T0 + 5_000);
    await s.sendAll();
    expect(s.callsTo('save_term_rating')[0].p_made_ms_ago).toBe(5_000);
  });
});

describe('a server that does not take the age (the migration stopped, or not applied)', () => {
  const noSuchFunction = name => ({
    data: null,
    error: { code: 'PGRST202', message: 'Could not find the function public.' + name + '(…) in the schema cache' },
  });

  it('gets the save again without it, once, and no later save carries it', async () => {
    s.fake.on('upsert_goal', p => ('p_made_ms_ago' in p ? noSuchFunction('upsert_goal') : { data: 'g1', error: null }));
    SAVES.upsert_goal();
    await settle();
    await s.sendAll();
    const sent = s.callsTo('upsert_goal');
    expect(sent.map(p => 'p_made_ms_ago' in p)).toEqual([true, false]);
    // The same save: the same key and the same words.
    expect(sent[1].p_idempotency_key).toBe(sent[0].p_idempotency_key);
    expect(sent[1].p_body).toBe('Read every day');
    expect(window.v2Queue.stats()).toMatchObject({ queued: 0, deadLettered: 0 });

    SAVES.upsert_reflection();
    await settle();
    await s.sendAll();
    expect(s.callsTo('upsert_reflection').map(p => 'p_made_ms_ago' in p)).toEqual([false]);
  });

  it('any other error is the save’s own, and the age stays', async () => {
    s.fake.on('upsert_goal', (p, n) =>
      n === 1 ? { data: null, error: { code: '42501', message: 'not yours' } } : { data: 'g1', error: null },
    );
    SAVES.upsert_goal();
    await settle();
    await s.sendAll();
    expect(s.callsTo('upsert_goal')).toHaveLength(1);
    SAVES.upsert_reflection();
    await settle();
    await s.sendAll();
    expect('p_made_ms_ago' in s.callsTo('upsert_reflection')[0]).toBe(true);
  });
});

/* Issue 2772: the nightly live run saved a report layout twice in a row and the server kept the first. The server
   places a change at its clock when the request arrives, less the age; a first request slow to arrive is placed late,
   and a second made a moment after it could be placed before it and dropped as older. */
describe('two saves of one record from this device, the first slow to reach the server', () => {
  /** A server that places each change at its clock less the age and keeps only the newer (2026121601). The first
   * request takes `slowFirstMs` to arrive, the rest 10 ms; each answer takes 10 ms back. */
  function placingServer(name, slowFirstMs) {
    const held = { at: null, value: null };
    const place = p => {
      const at = Date.now() - p.p_made_ms_ago;
      if (held.at === null || at >= held.at) Object.assign(held, { at, value: p });
    };
    s.fake.on(name, (p, n) => {
      vi.setSystemTime(Date.now() + (n === 1 ? slowFirstMs : 10));
      place(p);
      vi.setSystemTime(Date.now() + 10);
      return { data: null, error: null };
    });
    return held;
  }

  it('the later one is kept when both waited for the connection', async () => {
    const held = placingServer('save_report_config', 400);
    setOnline(false);
    window.v2.saveReportConfig(CID, { showComment: true, showAttendance: false }, null);
    vi.setSystemTime(T0 + 5);
    window.v2.saveReportConfig(CID, { showComment: false, showHabits: true }, null);
    await settle();
    await s.sendAll();
    await s.sendAll();
    expect(s.callsTo('save_report_config')).toHaveLength(2);
    expect(held.value.p_blocks_config).toEqual({ showComment: false, showHabits: true });
  });

  it('the later one is kept when it was made while the first was on its way', async () => {
    const held = { at: null, value: null };
    /** @type {() => void} */
    let answerFirst = () => {};
    s.fake.on('save_report_config', (p, n) => {
      const place = () => {
        const at = Date.now() - p.p_made_ms_ago;
        if (held.at === null || at >= held.at) Object.assign(held, { at, value: p });
      };
      if (n === 1) return new Promise(resolve => (answerFirst = () => resolve({ data: null, error: null })));
      vi.setSystemTime(Date.now() + 10);
      place();
      vi.setSystemTime(Date.now() + 10);
      return { data: null, error: null };
    });
    window.v2.saveReportConfig(CID, { showComment: true, showAttendance: false }, null);
    await settle();
    const first = s.callsTo('save_report_config')[0];
    vi.setSystemTime(T0 + 5);
    window.v2.saveReportConfig(CID, { showComment: false, showHabits: true }, null);
    await settle();
    // The first arrives 400 ms after it left, and is placed then; its answer is back 10 ms later.
    vi.setSystemTime(T0 + 400);
    Object.assign(held, { at: Date.now() - first.p_made_ms_ago, value: first });
    vi.setSystemTime(T0 + 410);
    answerFirst();
    await settle();
    await s.sendAll();
    expect(s.callsTo('save_report_config')).toHaveLength(2);
    expect(held.value.p_blocks_config).toEqual({ showComment: false, showHabits: true });
  });

  it('a clear made just after a slow save is kept', async () => {
    const held = placingServer('upsert_core_self_assessment', 1_500);
    setOnline(false);
    window.v2.saveCoreSelfAssessment(ENR, 'COM', 'T1', 3, 'I explain my thinking', null);
    vi.setSystemTime(T0 + 200);
    window.v2.saveCoreSelfAssessment(ENR, 'COM', 'T1', null, null, null);
    await settle();
    await s.sendAll();
    await s.sendAll();
    expect(s.callsTo('upsert_core_self_assessment')).toHaveLength(2);
    expect(held.value).toMatchObject({ p_level: null, p_body: null, p_goal: null });
  });

  it('an older change sent after a newer one is not moved forward past it', async () => {
    // A change held on this device since last week, sent after this morning's save of the same record: it stays
    // a week old, and the server keeps the newer one.
    const held = placingServer('save_term_rating', 400);
    window.v2.saveTermRating(ENR, 1, { narrativeHtml: '<p>This morning</p>' });
    await settle();
    await s.sendAll();
    window.v2.saveTermRating(
      ENR,
      1,
      { narrativeHtml: '<p>Typed last week</p>' },
      { madeAt: new Date(T0 - 7 * 86_400_000).toISOString() },
    );
    await settle();
    await s.sendAll();
    const ages = s.callsTo('save_term_rating').map(p => p.p_made_ms_ago);
    expect(ages).toHaveLength(2);
    expect(ages[1]).toBeGreaterThanOrEqual(7 * 86_400_000);
    expect(held.value.p_payload.narrative_html).toBe('<p>This morning</p>');
  });
});
