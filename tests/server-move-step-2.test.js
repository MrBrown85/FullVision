/**
 * Teacher work goes to the server, step 2: No School days (D), what Quiz Confirm wrote (G) and Suggested for Your
 * Bank (E). migrations/2026121602 to 2026121604 hold the server's side, tested in migrations/local-test/.
 *
 * For each: the one writer queues the right entry under the right key; a local id holds it back and both the entry
 * and the device's copy take the server's id; a read replaces the device's copy, but not while a write of that kind
 * waits; the first read on a device sends what the server lacks, once, as old as the server counts; Demo Mode sends
 * nothing and works from the same keys.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { settle } from './helpers/fake-supabase.js';
import { CID, ENR, UUID, openClass, setOnline, signIn, stored } from './helpers/signed-in-class.js';
import { PLAIN_CLASS_COPIES, storageRowOf } from '../shared/storage-kinds.ts';
import { deviceOnlyCounts } from '../shared/device-only-held.ts';
import { FV_AGED_RPCS } from '../shared/change-age.ts';
import { appSource } from './helpers/app-source.js';
import { markNoSchool, markSchool } from '../data-api/noSchool.ts';
import { ClassCopies } from '../shared/class-copies.ts';

const id = n => 'e0000000-0000-4000-8000-' + String(n).padStart(12, '0');
const AID = id(300); // '1.1 Causes of the War', scored on the first two competencies
const TAG = id(400);
const ENR2 = id(101);
const DAY = Date.UTC(2026, 11, 18) / 86400000; // Friday December 18, 2026, as the calendar counts days
const DAYS_180 = 180 * 86400000;
const STEP_2 = [
  'set_no_school_day',
  'note_quiz_written',
  'set_bank_offer',
  'set_bank_answer',
  'set_bank_review_status',
];
const read = key => JSON.parse(localStorage.getItem(key) || 'null');
const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let s;
let n = 0;
beforeEach(async () => {
  n += 1;
  s = signIn();
  await openClass(s.fake);
});
afterEach(() => s.signOut());

/* Demo Mode for one test: no server, the same code. */
function inDemoMode(fn) {
  const was = globalThis.isDemoMode;
  globalThis.isDemoMode = () => true;
  try {
    return fn();
  } finally {
    globalThis.isDemoMode = was;
  }
}

describe('the lists', () => {
  it('each new save is keyed and aged, and its function takes both from the day it is made', () => {
    const sql = ['2026121602_no_school_day', '2026121603_quiz_written_mark', '2026121604_bank_offer_and_review']
      .map(f => readFileSync('migrations/' + f + '.sql', 'utf-8'))
      .join('\n');
    STEP_2.forEach(name => {
      expect(FV_IDEMPOTENT_RPCS[name], name).toBe(true);
      expect(FV_AGED_RPCS[name], name).toBe(true);
      const made = new RegExp('CREATE OR REPLACE FUNCTION public\\.' + name + '\\(([^)]*)\\)').exec(sql);
      expect(made, name).not.toBeNull();
      expect(made[1]).toMatch(/p_idempotency_key uuid DEFAULT NULL::uuid, p_made_ms_ago bigint DEFAULT NULL::bigint$/);
    });
    // And no function of these files takes a key the list does not name.
    const keyed = [...sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([^)]*p_idempotency_key/g)].map(m => m[1]);
    expect(keyed.sort()).toEqual(STEP_2.slice().sort());
  });

  it('No School days and the quiz record are copies a cleanup never removes; the bank sheet stays under its key', () => {
    expect(storageRowOf('gb-assign-cal-noschool-' + CID)).toMatchObject({ kind: 'copy', part: 'assign-cal-noschool' });
    expect(storageRowOf('gb-quiz-written-' + CID)).toMatchObject({ kind: 'copy', part: 'quiz-written' });
    expect(PLAIN_CLASS_COPIES).not.toContain('assign-cal-noschool');
    expect(PLAIN_CLASS_COPIES).not.toContain('quiz-written');
    expect(storageRowOf('gb-bank-suggest:' + CID + ':term-1').kind).toBe('only-here');
    expect(storageRowOf('gb-bank-suggest-demo:sci8:term-1').kind).toBe('only-here');
    expect(storageRowOf('fv-sent-up:' + CID + ':noschool').kind).toBe('view');
  });
});

describe('D: No School days', () => {
  const KEY = 'gb-assign-cal-noschool-' + CID;
  const dates = d => ({ a: DAY - 7, d, late: 'keep', until: null });
  const MOVE = { aid: AID, from: dates(DAY), to: dates(DAY + 3) }; // due Friday the 18th, moved to Monday the 21st
  const kept = () => ClassCopies.parsed('assign-cal-noschool', CID, {});
  // One piece is due that Friday. Marking the day moves it.
  beforeEach(() => {
    saveAssessments(
      CID,
      getAssessments(CID).map(a => (a.id === AID ? { ...a, date: '2026-12-11', dueDate: '2026-12-18' } : a)),
    );
  });
  const days = (answer = {}) => s.fake.on('list_no_school_days', () => ({ data: answer, error: null }));
  const readDays = () =>
    new Promise(done => NoSchoolDays.readDays(CID, true, () => done(true)).then(() => done(false)));

  it('marking a day queues its date, its pieces and its moves, under the day’s key; School Is On empties it', async () => {
    markNoSchool([CID], DAY);
    expect(read(KEY)).toEqual({ [DAY]: [MOVE] });
    const entry = stored('set_no_school_day')[0];
    expect(entry.key).toBe('noschool:' + CID + ':' + DAY);
    expect(entry.payload).toMatchObject({
      p_course_id: CID,
      p_day: '2026-12-18',
      p_is_off: true,
      p_assessment_ids: [AID],
      p_moves: [MOVE],
    });
    markSchool(CID, DAY);
    expect(localStorage.getItem(KEY)).toBeNull();
    await s.sendAll();
    const sent = s.callsTo('set_no_school_day');
    expect(sent.map(p => [p.p_is_off, p.p_assessment_ids, p.p_moves])).toEqual([
      [true, [AID], [MOVE]],
      [false, [], []],
    ]);
    sent.forEach(p => {
      expect(p.p_idempotency_key).toMatch(UUID);
      expect(p.p_made_ms_ago).toBeGreaterThanOrEqual(0);
    });
    expect(sent[0].p_idempotency_key).not.toBe(sent[1].p_idempotency_key);
  });

  it('a piece made offline holds the day back; the entry and the device’s copy take its server id', async () => {
    const local = 'aLOCALPIECE' + n;
    setOnline(false);
    saveAssessments(
      CID,
      getAssessments(CID)
        .map(a => (a.id === AID ? { ...a, dueDate: '2026-12-17' } : a))
        .concat([
          {
            id: local,
            title: 'Made Offline',
            tagIds: [TAG],
            type: 'summative',
            date: '2026-12-11',
            dueDate: '2026-12-18',
          },
        ]),
    );
    await settle();
    markNoSchool([CID], DAY);
    expect(stored('set_no_school_day')[0].blocked_on).toEqual([local]);
    await s.sendAll();
    await s.sendAll();
    const made = getAssessments(CID).find(a => a.title === 'Made Offline').id;
    expect(made).toMatch(UUID);
    expect(s.callsTo('set_no_school_day')[0].p_assessment_ids).toEqual([made]);
    // The page hears fv:id-rekeyed when the piece lands (the tests' document carries no events: the listener is called).
    expect(appSource('shared/data-no-school.ts')).toContain(
      "document.addEventListener('fv:id-rekeyed', _noSchoolRekeyed);",
    );
    _noSchoolRekeyed({ detail: { cid: CID, kind: 'assessment', from: local, to: made } });
    expect(read(KEY)[DAY][0].aid).toBe(made);
    expect(kept()[DAY][0].from).toEqual(MOVE.from);
  });

  it('a read replaces the device’s copy, by the calendar’s day number, and says it changed', async () => {
    localStorage.setItem('fv-sent-up:' + CID + ':noschool', '1');
    put(KEY, { [DAY + 1]: [] });
    days({ '2026-12-18': [MOVE] });
    expect(await readDays()).toBe(true);
    expect(kept()).toEqual({ [DAY]: [MOVE] });
    expect(await readDays()).toBe(false); // the same answer: nothing to redraw
    days({});
    expect(await readDays()).toBe(true);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('a read is skipped while a day’s save waits, offline, and when it fails', async () => {
    localStorage.setItem('fv-sent-up:' + CID + ':noschool', '1');
    days({});
    setOnline(false);
    markNoSchool([CID], DAY);
    expect(await readDays()).toBe(false);
    expect(s.callsTo('list_no_school_days')).toHaveLength(0); // offline: not asked
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    expect(await readDays()).toBe(false); // asked, and the save still waits
    expect(s.callsTo('list_no_school_days')).toHaveLength(1);
    expect(read(KEY)).toEqual({ [DAY]: [MOVE] });
    await s.sendAll();
    s.fake.on('list_no_school_days', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
    expect(await readDays()).toBe(false);
    expect(read(KEY)).toEqual({ [DAY]: [MOVE] });
  });

  it('the first read sends each day the server lacks, once, as old as the server counts', async () => {
    put(KEY, { [DAY]: [MOVE], [DAY + 3]: [] });
    days({ '2026-12-18': [MOVE] });
    await readDays();
    await s.sendAll();
    const sent = s.callsTo('set_no_school_day');
    expect(sent.map(p => p.p_day)).toEqual(['2026-12-21']);
    expect(sent[0].p_made_ms_ago).toBeGreaterThan(DAYS_180);
    expect(localStorage.getItem('fv-sent-up:' + CID + ':noschool')).toBe('1');
    expect(Object.keys(read(KEY))).toEqual([String(DAY), String(DAY + 3)]); // not replaced in the pass that sent
    days({ '2026-12-18': [MOVE] }); // another device has since put school back on the 21st
    await readDays();
    await s.sendAll();
    expect(s.callsTo('set_no_school_day')).toHaveLength(1);
    expect(Object.keys(read(KEY))).toEqual([String(DAY)]);
  });

  it('the first read leaves out a move whose piece has no server id, and sends the rest of the day', async () => {
    const LOCAL = { aid: 'cgone0local', from: { a: DAY, d: DAY }, to: { a: DAY, d: DAY + 3 } };
    put(KEY, { [DAY]: [LOCAL, MOVE] });
    days({});
    await readDays();
    await s.sendAll();
    const sent = s.callsTo('set_no_school_day');
    expect(sent).toHaveLength(1);
    expect(sent[0].p_assessment_ids).toEqual([AID]);
    expect(sent[0].p_moves).toEqual([MOVE]);
  });

  it('a read that a save landed during is thrown away', async () => {
    localStorage.setItem('fv-sent-up:' + CID + ':noschool', '1');
    let answer;
    s.fake.on('list_no_school_days', () => new Promise(done => (answer = done)));
    setOnline(false);
    markNoSchool([CID], DAY);
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    const reading = readDays();
    await settle();
    await s.sendAll(); // the save lands while the list is in the air
    answer({ data: {}, error: null }); // what the server held before it
    expect(await reading).toBe(false);
    expect(read(KEY)).toEqual({ [DAY]: [MOVE] });
  });

  it('after a failed read, a redraw does not ask again within the minute', async () => {
    s.fake.on('list_no_school_days', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
    await NoSchoolDays.readDays(CID, true, () => {});
    await NoSchoolDays.readDays(CID, false, () => {});
    expect(s.callsTo('list_no_school_days')).toHaveLength(1);
  });

  it('a step 2 save keeps its age after the page has stopped sending ages to the older saves', async () => {
    ChangeAge.refused = true;
    try {
      markNoSchool([CID], DAY);
      await s.sendAll();
    } finally {
      ChangeAge.refused = false;
    }
    expect(s.callsTo('set_no_school_day')[0].p_made_ms_ago).toBeGreaterThanOrEqual(0);
  });

  it('Demo Mode keeps the day under the same key and sends nothing', async () => {
    await s.sendAll(); // the piece's own dates
    s.fake.calls.length = 0;
    const was = globalThis.isDemoMode;
    globalThis.isDemoMode = () => true;
    try {
      markNoSchool([CID], DAY);
      expect(kept()).toEqual({ [DAY]: [MOVE] });
      expect(await readDays()).toBe(false);
      await settle(); // the piece's new date is saved a moment after
    } finally {
      globalThis.isDemoMode = was;
    }
    await s.sendAll();
    expect(stored('set_no_school_day')).toEqual([]);
    expect(s.fake.calls).toEqual([]);
  });

  it('a day already sent up is no longer counted as only here', () => {
    put(KEY, { [DAY]: [MOVE] });
    expect(deviceOnlyCounts().held['D days']).toBe(1);
    localStorage.setItem('fv-sent-up:' + CID + ':noschool', '1');
    expect(deviceOnlyCounts().held['D days']).toBe(0);
  });
});

describe('G: what Quiz Confirm wrote', () => {
  const KEY = 'gb-quiz-written-' + CID;
  const A = ENR + '|' + TAG;
  const B = ENR2 + '|' + TAG;
  const written = (answer = {}) => s.fake.on('list_quiz_written', () => ({ data: answer, error: null }));
  const noted = () => s.callsTo('note_quiz_written').map(p => p.p_cells);
  const sentMark = () => localStorage.setItem('fv-sent-up:' + CID + ':quiz-written:' + AID, '1');

  it('only the cells that changed are sent, a cell taken away as null, keyed to the quiz', async () => {
    QuizTries.setWritten(CID, AID, { [A]: { score: 4, mod: 0, sugg: 4 }, [B]: { score: 2, mod: 0, sugg: 2 } });
    expect(stored('note_quiz_written')[0].key).toBe('id:' + AID);
    QuizTries.setWritten(CID, AID, { [A]: { score: 4, mod: 0, sugg: 4 }, ['sLOCAL|' + TAG]: { score: 1, mod: 0 } });
    QuizTries.setWritten(CID, AID, { [A]: { score: 4, mod: 0, sugg: 4 }, ['sLOCAL|' + TAG]: { score: 1, mod: 0 } });
    await s.sendAll();
    expect(noted()).toEqual([
      [
        { enrollment_id: ENR, target: TAG, mark: { score: 4, mod: 0, sugg: 4 } },
        { enrollment_id: ENR2, target: TAG, mark: { score: 2, mod: 0, sugg: 2 } },
      ],
      // The second Confirm: one cell gone; a student with no server id is not sent; the third changed nothing.
      [{ enrollment_id: ENR2, target: TAG, mark: null }],
    ]);
    expect(s.callsTo('note_quiz_written')[0]).toMatchObject({ p_assessment_id: AID });
    expect(s.callsTo('note_quiz_written')[0].p_idempotency_key).toMatch(UUID);
    expect(QuizTries.written(CID, AID)[A]).toEqual({ score: 4, mod: 0, sugg: 4 });
  });

  it('Undo back to no record sends every cell as null; a deleted quiz’s record goes from this device and sends nothing', async () => {
    QuizTries.setWritten(CID, AID, { [A]: { score: 4, mod: 0 } });
    QuizTries.setWritten(CID, AID, {});
    await s.sendAll();
    expect(noted()[1]).toEqual([{ enrollment_id: ENR, target: TAG, mark: null }]);
    QuizTries.setWritten(CID, AID, { [A]: { score: 4, mod: 0 } });
    await s.sendAll();
    forgetQuiz(CID, AID);
    await s.sendAll();
    expect(noted()).toHaveLength(3);
    expect(QuizTries.written(CID, AID)).toEqual({});
  });

  it('a read replaces the device’s record of that quiz, and no other', async () => {
    sentMark();
    put(KEY, { [AID]: { [A]: { score: 1, mod: 0 } }, other: { x: { score: 2, mod: 0 } } });
    written({ [B]: { score: 3, mod: 1, sugg: 3 } });
    await QuizWritten.readRecord(CID, AID, AID);
    expect(read(KEY)).toEqual({ [AID]: { [B]: { score: 3, mod: 1, sugg: 3 } }, other: { x: { score: 2, mod: 0 } } });
    expect(s.callsTo('list_quiz_written')).toEqual([{ p_assessment_id: AID }]);
    expect(stored('note_quiz_written')).toEqual([]);
  });

  it('a read is skipped while a note for the quiz waits', async () => {
    sentMark();
    written({});
    setOnline(false);
    QuizTries.setWritten(CID, AID, { [A]: { score: 4, mod: 0 } });
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    await QuizWritten.readRecord(CID, AID, AID);
    expect(QuizTries.written(CID, AID)).toEqual({ [A]: { score: 4, mod: 0 } });
    await s.sendAll();
    await QuizWritten.readRecord(CID, AID, AID);
    expect(QuizTries.written(CID, AID)).toEqual({});
  });

  it('the first read sends each cell the server lacks, once, as old as the server counts', async () => {
    put(KEY, { [AID]: { [A]: { score: 4, mod: 0, sugg: 4 }, [B]: { score: 1, mod: 0, sugg: 1 } } });
    written({ [B]: { score: 2, mod: 0, sugg: 2 } });
    await QuizWritten.readRecord(CID, AID, AID);
    await s.sendAll();
    expect(noted()).toEqual([[{ enrollment_id: ENR, target: TAG, mark: { score: 4, mod: 0, sugg: 4 } }]]);
    expect(s.callsTo('note_quiz_written')[0].p_made_ms_ago).toBeGreaterThan(DAYS_180);
    expect(localStorage.getItem('fv-sent-up:' + CID + ':quiz-written:' + AID)).toBe('1');
    // Once: the next read sends nothing, and takes the server's record.
    written({ [A]: { score: 4, mod: 0, sugg: 4 } });
    await QuizWritten.readRecord(CID, AID, AID);
    await s.sendAll();
    expect(noted()).toHaveLength(1);
    expect(QuizTries.written(CID, AID)).toEqual({ [A]: { score: 4, mod: 0, sugg: 4 } });
    expect(deviceOnlyCounts().held['G quizzes']).toBe(0);
  });

  it('the first read sends nothing the server already has, and takes its record', async () => {
    put(KEY, { [AID]: { [A]: { score: 4, mod: 0, sugg: 4 } } });
    written({ [A]: { score: 3, mod: 0, sugg: 3 } });
    await QuizWritten.readRecord(CID, AID, AID);
    await s.sendAll();
    expect(noted()).toEqual([]);
    expect(QuizTries.written(CID, AID)).toEqual({ [A]: { score: 3, mod: 0, sugg: 3 } });
  });

  it('Demo Mode keeps the record under the same key and sends nothing', async () => {
    inDemoMode(() => QuizTries.setWritten('sci8', 'quiz1', { 'st1|points': { score: 7, mod: 0 } }));
    expect(read('gb-quiz-written-sci8')).toEqual({ quiz1: { 'st1|points': { score: 7, mod: 0 } } });
    await inDemoMode(() => QuizWritten.readRecord('sci8', 'quiz1', 'quiz1'));
    await s.sendAll();
    expect(stored('note_quiz_written')).toEqual([]);
    expect(s.fake.calls).toEqual([]);
  });
});

describe('E: Suggested for Your Bank', () => {
  const TERM = 'term-1';
  const KEY = 'gb-bank-suggest:' + CID + ':' + TERM;
  const ITEMS = [{ text: 'Amara explains her thinking.' }, { text: 'She reads every day.' }];
  const EMPTY = { by: {}, decided: {}, status: null, done: false };
  const sheet = answer =>
    s.fake.on('list_bank_review', () => ({ data: Object.assign({}, EMPTY, answer), error: null }));
  const sentMark = () => localStorage.setItem('fv-sent-up:' + CID + ':bank:' + TERM, '1');
  const names = () => s.fake.calls.map(c => c.name).filter(name => /^set_bank/.test(name));

  it('an approval, an answer and the status each queue their own save, in order behind the student’s offer', async () => {
    PersonalBank.noteApproved(CID, TERM, ENR, 'Amara Osei', ITEMS);
    PersonalBank.decide(CID, TERM, ENR + ':1', 'kept');
    PersonalBank.setStatus(CID, TERM, 'later');
    expect(stored('set_bank_offer')[0].key).toBe('bank:' + ENR + ':' + TERM);
    expect(stored('set_bank_answer')[0].key).toBe('bank:' + ENR + ':' + TERM);
    expect(read(KEY)).toEqual({
      by: { [ENR]: { name: 'Amara Osei', items: ITEMS } },
      decided: { [ENR + ':1']: 'kept' },
      status: 'later',
    });
    await s.sendAll();
    expect(s.callsTo('set_bank_offer')[0]).toMatchObject({
      p_enrollment_id: ENR,
      p_term_key: TERM,
      p_student_name: 'Amara Osei',
      p_items: ITEMS,
    });
    expect(s.callsTo('set_bank_answer')[0]).toMatchObject({
      p_enrollment_id: ENR,
      p_term_key: TERM,
      p_item: 1,
      p_answer: 'kept',
    });
    expect(s.callsTo('set_bank_review_status')[0]).toMatchObject({
      p_course_id: CID,
      p_term_key: TERM,
      p_status: 'later',
    });
    expect(names().indexOf('set_bank_offer')).toBeLessThan(names().indexOf('set_bank_answer'));
    STEP_2.slice(2).forEach(name => {
      expect(s.callsTo(name)[0].p_idempotency_key, name).toMatch(UUID);
      expect(s.callsTo(name)[0].p_made_ms_ago, name).toBeGreaterThanOrEqual(0);
    });
  });

  it('a student added offline holds the offer and the answer; the entries, and "by" and "decided" here, take the server id', async () => {
    const local = 'sLOCALBANK' + n;
    setOnline(false);
    saveStudents(CID, getStudents(CID).concat([{ id: local, firstName: 'Ann', lastName: 'Lee', designations: [] }]));
    await settle();
    PersonalBank.noteApproved(CID, TERM, local, 'Ann Lee', ITEMS);
    PersonalBank.decide(CID, TERM, local + ':0', 'skipped');
    PersonalBank.noteApproved(CID, 'term-2', local, 'Ann Lee', ITEMS.slice(0, 1));
    expect(stored('set_bank_offer')[0].blocked_on).toEqual([local]);
    expect(stored('set_bank_answer')[0].blocked_on).toEqual([local]);
    await s.sendAll();
    await s.sendAll();
    const sid = getStudents(CID).find(st => st.firstName === 'Ann').id;
    expect(sid).toMatch(UUID);
    expect(s.callsTo('set_bank_offer').map(p => p.p_enrollment_id)).toEqual([sid, sid]);
    expect(s.callsTo('set_bank_answer')[0]).toMatchObject({ p_enrollment_id: sid, p_item: 0, p_answer: 'skipped' });
    expect(appSource('shared/data-bank-review.ts')).toContain(
      "document.addEventListener('fv:id-rekeyed', _bankReviewRekeyed);",
    );
    _bankReviewRekeyed({ detail: { cid: CID, kind: 'student', from: local, to: sid } });
    expect(read(KEY)).toEqual({
      by: { [sid]: { name: 'Ann Lee', items: ITEMS } },
      decided: { [sid + ':0']: 'skipped' },
    });
    expect(Object.keys(read('gb-bank-suggest:' + CID + ':term-2').by)).toEqual([sid]);
    expect(PersonalBank.hasNote(CID, TERM, sid)).toBe(true);
  });

  it('a read replaces the device’s sheet; what is under a student with no server id stays', async () => {
    sentMark();
    put(KEY, {
      by: { [ENR]: { name: 'Old', items: [] }, sOLD1: { name: 'Mo', items: ITEMS } },
      decided: { 'sOLD1:0': 'kept' },
    });
    sheet({
      by: { [ENR2]: { name: 'Ben Carter', items: ITEMS } },
      decided: { [ENR2 + ':0']: 'kept' },
      status: 'later',
    });
    await BankReview.readSheet(CID, TERM);
    expect(read(KEY)).toEqual({
      by: { [ENR2]: { name: 'Ben Carter', items: ITEMS }, sOLD1: { name: 'Mo', items: ITEMS } },
      decided: { [ENR2 + ':0']: 'kept', 'sOLD1:0': 'kept' },
      status: 'later',
    });
    expect(s.callsTo('list_bank_review')).toEqual([{ p_course_id: CID, p_term_key: TERM }]);
    expect(names()).toEqual([]);
    // Sent up: only what is under the student with no server id is still counted as only here.
    expect(deviceOnlyCounts().held).toMatchObject({ 'E reports': 1, 'E offered': 2, 'E answers': 1 });
  });

  it('a read is skipped while an answer waits', async () => {
    sentMark();
    sheet({});
    setOnline(false);
    PersonalBank.noteApproved(CID, TERM, ENR, 'Amara Osei', ITEMS);
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    await BankReview.readSheet(CID, TERM);
    expect(PersonalBank.hasNote(CID, TERM, ENR)).toBe(true);
    await s.sendAll();
    await BankReview.readSheet(CID, TERM);
    expect(PersonalBank.hasNote(CID, TERM, ENR)).toBe(false);
  });

  it('the first read sends the offers, the answers and the status the server lacks, once, as old as the server counts', async () => {
    put(KEY, {
      by: {
        [ENR]: { name: 'Amara Osei', items: ITEMS },
        [ENR2]: { name: 'Ben Carter', items: ITEMS },
        sOLD1: { name: 'Mo', items: [] },
      },
      decided: { [ENR + ':0']: 'kept', [ENR2 + ':1']: 'skipped', 'sOLD1:0': 'kept' },
      status: 'later',
      done: true,
    });
    sheet({ by: { [ENR]: { name: 'Amara Osei', items: ITEMS } }, decided: { [ENR + ':0']: 'skipped' } });
    await BankReview.readSheet(CID, TERM);
    await s.sendAll();
    expect(s.callsTo('set_bank_offer').map(p => p.p_enrollment_id)).toEqual([ENR2]);
    expect(s.callsTo('set_bank_answer').map(p => [p.p_enrollment_id, p.p_item, p.p_answer])).toEqual([
      [ENR2, 1, 'skipped'],
    ]);
    // Done first, then Later: the server ends with the status Later and Done still done, as this device has it.
    expect(s.callsTo('set_bank_review_status').map(p => p.p_status)).toEqual(['done', 'later']);
    names().forEach((name, i) =>
      expect(s.fake.calls.filter(c => /^set_bank/.test(c.name))[i].params.p_made_ms_ago).toBeGreaterThan(DAYS_180),
    );
    expect(Object.keys(read(KEY).by)).toHaveLength(3); // nothing removed from this device in the pass that sent
    sheet({ by: {}, decided: {} });
    await BankReview.readSheet(CID, TERM);
    await s.sendAll();
    expect(names()).toHaveLength(4);
  });

  it('Done stays done: after a later Later on this device, and when the server says so', async () => {
    PersonalBank.setStatus(CID, TERM, 'done');
    PersonalBank.setStatus(CID, TERM, 'later');
    expect(read(KEY)).toMatchObject({ status: 'later', done: true });
    expect(PersonalBank.shouldOffer(CID, TERM, true)).toBe(false);
    await s.sendAll();
    sentMark();
    localStorage.removeItem(KEY);
    sheet({ status: 'later', done: true });
    await BankReview.readSheet(CID, TERM);
    expect(PersonalBank.shouldOffer(CID, TERM, true)).toBe(false);
    expect(PersonalBank.shouldOffer(CID, 'term-2', true)).toBe(true);
  });

  it('the sheet is offered only after the one read made when the questionnaire opens has answered or failed', async () => {
    sentMark();
    let answer;
    s.fake.on('list_bank_review', () => new Promise(done => (answer = done)));
    const ran = [];
    PersonalBank.whenRead(CID, TERM, () => ran.push('first'));
    PersonalBank.whenRead(CID, TERM, () => ran.push('second'));
    await settle();
    expect(ran).toEqual([]);
    answer({ data: Object.assign({}, EMPTY, { done: true }), error: null });
    await settle();
    expect(ran).toEqual(['first', 'second']);
    expect(PersonalBank.shouldOffer(CID, TERM, true)).toBe(false);
    PersonalBank.whenRead(CID, TERM, () => ran.push('third'));
    await settle();
    expect(ran).toEqual(['first', 'second', 'third']);
    expect(s.callsTo('list_bank_review')).toHaveLength(1);
    // A failed read still lets the sheet be offered, from this device's copy.
    s.fake.on('list_bank_review', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
    PersonalBank.whenRead(CID, 'term-2', () => ran.push('failed'));
    await settle();
    expect(ran).toContain('failed');
  });

  it('Demo Mode keeps its own key, reads nothing and sends nothing', async () => {
    const ran = [];
    inDemoMode(() => {
      PersonalBank.noteApproved('sci8', TERM, 'st1', 'Sam', ITEMS);
      PersonalBank.decide('sci8', TERM, 'st1:0', 'kept');
      PersonalBank.setStatus('sci8', TERM, 'done');
      PersonalBank.whenRead('sci8', TERM, () => ran.push('at once'));
      expect(PersonalBank.shouldOffer('sci8', TERM, true)).toBe(false);
    });
    expect(ran).toEqual(['at once']);
    expect(read('gb-bank-suggest-demo:sci8:' + TERM)).toMatchObject({ decided: { 'st1:0': 'kept' }, done: true });
    await s.sendAll();
    expect(names()).toEqual([]);
    expect(s.fake.calls).toEqual([]);
  });
});
