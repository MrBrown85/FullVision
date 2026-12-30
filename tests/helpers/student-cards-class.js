/**
 * A class with student cards, in Demo Mode and signed in, for tests/student-cards-demo.test.js and
 * tests/student-cards-signed-in.test.js. Signed in, the real teacher-cards handler answers over a stand-in database
 * (fake-teacher-cards.js).
 */
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { U, clearClass, seedClass, serverSaysStudentPageOn, signIn } from './pin-save-paths.js';
import { fakeTeacherCards, fetchFrom } from './fake-teacher-cards.js';
import { notAdded } from './kept-secret.js';

export const CID = 'c-cards';
export const LIVE = U(1);
export const ON = { student_page_enabled: true, return_grades: 'on_return' };
export const LETTER = '[ABCDEFGHJKMNPQRTUVWXYZ2346789]';
export const CODE = new RegExp('^' + LETTER + '{4}-' + LETTER + '{4}$');
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TOKEN = 'teacher-access-token-0123456789';
export const FN_URL = 'https://sb.test/functions/v1/teacher-cards?forceFunctionRegion=ca-central-1';

export const STUDENTS = [
  { id: 's1', firstName: 'Jordan', lastName: 'Abel', dateOfBirth: '2012-03-04' },
  { id: 's2', firstName: 'Avery', lastName: 'Byrne', studentNumber: '1234567' },
  { id: 's3', firstName: 'Noor', lastName: 'Chen' }, // nothing on file: a card password
];
export const LIVE_STUDENTS = [
  { id: U(11), firstName: 'Jordan', lastName: 'Abel', dateOfBirth: '2012-03-04' },
  { id: U(12), firstName: 'Avery', lastName: 'Byrne' }, // nothing on file
  { id: U(13), firstName: 'Cam', lastName: 'Cole', studentNumber: '7654321' },
];
export const FN_STUDENTS = [
  { id: U(11), first: 'Jordan', birthday: '2012-03-04' },
  { id: U(12), first: 'Avery' },
  { id: U(13), first: 'Cam', number: '7654321' },
];

/* A card as list_student_cards answers today, before S3-M1: the old
   readable code and password, no card number. */
export const todays = (n, sid, more) => ({
  id: U(900 + n),
  enrollment_id: sid,
  code: 'K7M-4Q' + n,
  created_at: '2026-11-10T17:00:00+00:00',
  printed_at: null,
  last_opened_at: null,
  locked_at: null,
  wrong_tries: 0,
  wrong_tries_7d: 0,
  works_until: '2027-06-25',
  check: 'identity',
  password: null,
  ...more,
});
// The same card as it answers after S3-M1.
export const after = (n, sid, more) => {
  const c = { ...todays(n, sid), seq: 1, has_password: false, needs_new: false, ...more };
  delete c.code;
  delete c.password;
  return c;
};

export function seedDemo(config, students) {
  clearClass(CID);
  seedClass(CID, { students: students || STUDENTS, courseConfigs: config || ON });
}
export const storedCards = cid => JSON.parse(localStorage.getItem('gb-student-cards-' + (cid || CID)) || 'null');
export const cardKeys = () => Object.keys(localStorage._store).filter(k => k.indexOf('student-cards') >= 0);
// Everything this device keeps, as text.
export const everythingKept = () => JSON.stringify(localStorage._store) + JSON.stringify(sessionStorage._store);
// A password is four digits, which the device may already hold by chance:
// it is found no more often than in `before`, what was kept before the cards.
export const passwordNotKept = (before, password) => notAdded(expect, before, everythingKept(), password);

/** Waits on the thing itself, a turn at a time: a request is signed with WebCrypto, off the event loop, so a busy runner
    can outlast any fixed wait. */
export async function until(ok, what) {
  const giveUp = performance.now() + 4000;
  while (!ok()) {
    if (performance.now() > giveUp) throw new Error('never happened: ' + what);
    await new Promise(r => setImmediate(r));
  }
}
/** Each test starts and ends with nothing kept, in November 2026. */
export function cardsPage() {
  let realFetch;
  beforeEach(() => {
    // The cards here are made in November 2026 and work until fixed days of that school year (Jan 29 and Jun 25, 2027).
    // The clock is set inside the year so none of these age; they failed on the real clock from Jan 30, 2027.
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-11-20T19:00:00Z'));
    localStorage.clear();
    sessionStorage.clear();
    realFetch = globalThis.fetch;
    window.__ENV = { SUPABASE_URL: 'https://sb.test', SUPABASE_KEY: 'anon-key-for-tests' };
  });
  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = realFetch;
    delete window.__ENV;
    serverSaysStudentPageOn(LIVE, false);
    _forgetCardsPrintedHere();
    clearClass(CID);
    clearClass(LIVE);
    localStorage.clear();
    sessionStorage.clear();
  });
}

/* A signed-in teacher with the class LIVE, its student page on, and the
   teacher-cards function answered by its real handler. */
export async function signedIn(opts = {}) {
  seedClass(LIVE, { students: opts.students || LIVE_STUDENTS, courseConfigs: ON });
  serverSaysStudentPageOn(LIVE);
  const session = signIn();
  // The Students list reads the class's per-student options too (tests/student-page-students.test.js):
  // the calls these tests count are the cards'.
  const allSent = session.sent;
  session.sent = () => allSent().filter(c => c[0] !== 'list_student_page_options');
  const tokens = [TOKEN];
  session.fake.auth = {
    getSession: async () => ({ data: { session: { access_token: tokens[0] } }, error: null }),
  };
  const fn = await fakeTeacherCards({ course: LIVE, students: opts.fnStudents || FN_STUDENTS, tokens: [TOKEN] });
  const fetcher = fetchFrom(fn, opts.fetch || {});
  globalThis.fetch = fetcher;
  session.fake.on('list_student_cards', () => ({ data: opts.list ? opts.list(fn) : fn.cardsListed(), error: null }));
  session.fake.on('mark_student_cards_printed', p => ({ data: fn.markPrinted(p.p_card_ids), error: null }));
  return { session, fn, fetcher, tokens };
}
