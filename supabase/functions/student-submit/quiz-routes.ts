// Quizzes on the student's page: open, save each answer, send, and the
// returned view (docs/plans/quizzes-plan.md, slices Q3a and Q5a; the contract
// is migrations/local-test/quizzes-contract.md, "The student's side (MQ2)"
// and "MQ3, the returned view"; the functions are
// migrations/2026111806_quizzes_student.sql, 2026111807 and 2026112407).
//
//   {route: 'quiz', session, enrollment_id, assessment_id, new_try?}
//        -> student_submit.quiz: the student's try (the first open starts
//           it; Try Again only with new_try: true), its questions in this
//           student's order and their own saved answers.
//   {route: 'quiz-save', session, enrollment_id, assessment_id, question_id,
//    answer, version?}
//        -> student_submit.quiz_save: one answer to the open try; answer
//           null clears it. { ok, question_id, saved_at, version, changed }.
//           Since 2026120901 (a question changed while writing) version is
//           the question's version the page showed (kept with the answer),
//           and the reply carries the question's version now and changed,
//           the questions this try answered before their latest change; the
//           quiz route's reply carries versions (each question's, by id) and
//           changed too. Neither holds key data: a key change moves no
//           version.
//   {route: 'quiz-send', session, enrollment_id, assessment_id}
//        -> student_submit.quiz_send: the try is sent.
//           { ok, try, sent_at, tries_left, can_try_again }.
//   {route: 'quiz-list', session, enrollment_id}
//        -> student_submit.quiz_list (2026111807): which pieces of the class
//           are quizzes the student may open, and how each stands for them,
//           without starting or writing anything.
//           { ok, quizzes: [{ assessment_id, tries_left, can_answer, closed,
//           has_open_try, opens_on, writes_on }] }. opens_on and writes_on
//           (2026120801, Writes Later): the day this student writes it, and
//           that day while it is still to come; both null for everyone else.
//   {route: 'quiz-result', session, enrollment_id, assessment_id}
//        -> student_submit.quiz_result (2026112407, 2026120501): the returned
//           view. Only once the piece is returned to this student, they can
//           no longer answer, a try is confirmed and returned since, it says
//           anything about right and wrong: { ok, returned: true, shows,
//           total?, questions? }; otherwise exactly { ok: true, returned:
//           false }. Since 2026120501 each question shown also carries note
//           (the teacher's For the Student comment on that answer, or null;
//           the database never sends an Only Me one) and, with the answers,
//           accepted (the key's other right answers); a result may be out
//           (the question does not count for this student). Since 2026120801,
//           while a classmate still has to write it (Writes Later), a quiz
//           that shows which were right comes back with wait: true and each
//           question with the student's own answer only: no result, note,
//           answer, why or accepted. Since 2026120802 (Corrections), a quiz
//           with Corrections on that shows which were right also carries
//           corrections { back, sent, closed } (closed: the teacher ended
//           fixing, Show Answers to Everyone) and, on each question, can_fix and fix
//           ({ answer, why } once sent, else null); while a question can be
//           fixed and the fixes are not sent, no question carries answer, why
//           or accepted.
//   {route: 'quiz-fix', session, enrollment_id, assessment_id, fixes}
//        -> student_submit.quiz_fix (2026120802): Send Fixes, once. fixes is
//           [{ question_id, answer, why? }], 1 to 100, each a question the
//           returned view offers to fix. { ok, sent_at }; the same call again
//           answers the first sent_at. Refusals: not_fixable, bad_fixes,
//           bad_answer (with question_id), too_many.
//
// Fill in the Blanks (2026120506; docs/decisions/2026-12-05-quiz-type-storage.md
// 3): a blanks question also carries body, { parts, bank }, the sentence's
// text pieces and its blanks' ids and the Word Bank, which hold no key data.
// Its answer is an object, each blank's id to its text; its key each blank's
// id to the answers it accepts.
//
// Matching (2026120506, 4): a match question carries choices, its matches
// (Extra Matches among them) in the try's order, and body, { items, reuse },
// the items to match and Matches Can Repeat, which hold no key data. Its
// answer is an object, each item's id to a match's id, as a blanks answer is
// each blank's id to its text; its key each item's id to its match's id.
//
// Ordering (2026120506, 5): an order question carries choices, its items in
// the try's order (never the key's: the server mixes them when the try
// starts), and no body. Its answer is every item's id once, in the student's
// order, an array as a choice answer is; its key the items' ids in the right
// order.
//
// Number With a Unit (2026120506, 6): a number question may carry body,
// { unit, fractions }, the unit printed beside the box and Fractions, which
// hold no key data; a question with none carries no body, as before. With
// Unit Required (2026120805) the unit is not sent: the body says unit_hidden
// in its place, and the student types the unit. With a
// body the answer may be the text as typed ("2 1/4 cups"), a string, as a
// short answer is; its key is a number, and an answer counted as right may be
// either.
//
// Passage (2026120506, 7): a question under a passage carries passage, { id,
// title, text }, the passage it sits under, which holds no key data; a
// question under none carries none. A passage scores nothing.
//
// Picture on a Question (2026120804, T6): a question of any kind whose body
// names a picture carries picture, the picture's id, on the question itself
// (quiz and quiz-result alike); one with none carries none. The picture is
// opened by its own route:
//   {route: 'quiz-picture', session, enrollment_id, assessment_id, picture_id}
//        -> student_submit.quiz_picture, then a 10-minute link
//           (quiz-picture-route.ts). { ok, url, description, mime }.
//
// The rules are bulletin-routes.ts's: the session checked by the database
// first, and who the student is taken only from that; the statement named
// here, every value a parameter; the request's shape checked before the
// database is asked; a reply rebuilt field by field from the lists in SENT
// (tests/student-submit-allow-list.test.js holds them to the SQL), so a key
// the database adds later is left behind until it is named there; a
// refusal passed on by its code, any other answered not_found; a log line
// with nothing about the student (handler.ts).
//
// THE ANSWER KEY never comes this way to a student who is answering. Of the
// database's functions only quiz_result reads it, and only for a quiz
// returned and closed to that student; these lists are the second look: a
// question carries only its id, number, kind, prompt, points, multiple and
// choices (and a blanks, match or number question its body, and a question under a passage that passage, which
// hold no key data), a
// choice only its id and text, an answer only a raw answer's
// shape under a question shown. quiz-result adds your_answer, result and
// note only when the quiz shows which were right, and answer, why and
// accepted only when it shows the answers too; with shows grade it passes
// on no question. With Corrections on and fixes still to send it passes on
// no answer, why or accepted whatever the database sent (a second look at
// call 7: the right answers only after the fixes).
//
// Kept free of Deno and database imports, as handler.ts is.
import {
  SESSION_ERRORS,
  bad,
  good,
  isObject,
  list,
  ok,
  pick,
  refusal,
  session,
  uuid,
  whole,
  type SendAnswer,
} from './send-routes.ts';
import { quizPicture } from './quiz-picture-route.ts';
import type { Store } from '../_shared/storage-rest.ts';

type Json = Record<string, unknown>;
type Param = string | null;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const QUIZ_ROUTES: Record<string, true> = {
  quiz: true,
  'quiz-save': true,
  'quiz-send': true,
  'quiz-list': true,
  'quiz-result': true,
  'quiz-picture': true,
  'quiz-fix': true,
};

/** The most quizzes one quiz-list answer holds: more is a server error (a class has far fewer pieces). */
export const MAX_LISTED = 1000;

/** A question's version (quiz_question.version, 2026120901): a whole number from 1; a page sends back the one it
    showed. */
export const MAX_VERSION = 1_000_000;

/** PostgreSQL's undefined_function: the seven-argument quiz_save is not there yet (2026120901 not applied). */
export const UNDEFINED_FUNCTION = '42883';

/** A quiz has at most 100 questions (the contract's limits). */
export const MAX_QUESTIONS = 100;
/** A choice question has at most 20 choices; a Choice answer names at most 20. */
export const MAX_CHOICES = 20;
/** A text answer is 1 to 5000 characters after trimming; before, the route takes at most 20,000. */
export const MAX_TEXT = 5000;
export const MAX_TEXT_SENT = 20_000;
/** A number answer is -10^12 to 10^12. */
export const MAX_NUMBER = 1e12;
/** The kinds a question may be; short, blanks, match and order since 2026120506. A short answer's key, and each
    blank's, is 1 to 20 answers of 1 to 200 characters. */
export const KINDS = ['choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order'];
/** A match question has 2 to 20 items to match, each 1 to 300 characters. */
export const MAX_ITEMS = 20;
export const MAX_ITEM = 300;
export const MAX_SHORT = 200;
export const MAX_SHORT_ANSWERS = 20;
/** A blanks question has 1 to 20 blanks in at most 200 parts, each text part 1 to 1000 characters; a Word Bank 1 to
    40 words of 1 to 200. */
export const MAX_BLANKS = 20;
export const MAX_PARTS = 200;
export const MAX_PART = 1000;
export const MAX_BANK = 40;
/** A number question's unit is 1 to 20 characters. */
export const MAX_UNIT = 20;
/** A passage's title is 1 to 200 characters and its text 1 to 10,000 (quiz_passage). */
export const MAX_PASSAGE_TITLE = 200;
export const MAX_PASSAGE = 10_000;

// The caller's hashed address comes after the ids, as every student_submit function takes it; quiz's new_try after it.
// The answer goes as JSON text typed as text and then cast to jsonb: typed as jsonb straight away, postgres.js would
// make a JSON string of it (tests/student-submit-json-params.test.js).
export const SQL = {
  quiz: 'select student_submit.quiz($1::text, $2::uuid, $3::uuid, $4::text, $5::text::boolean) as r',
  quizSave:
    'select student_submit.quiz_save($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text::jsonb, $6::text, $7::text::integer) as r',
  // A database without 2026120901 (this function deployed before the migration, or after its undo) has only the
  // six-argument quiz_save: asked again that way when the seven-argument one is not there (undefined_function).
  quizSaveSix:
    'select student_submit.quiz_save($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text::jsonb, $6::text) as r',
  quizSend: 'select student_submit.quiz_send($1::text, $2::uuid, $3::uuid, $4::text) as r',
  quizList: 'select student_submit.quiz_list($1::text, $2::uuid, $3::text) as r',
  quizResult: 'select student_submit.quiz_result($1::text, $2::uuid, $3::uuid, $4::text) as r',
  quizFix: 'select student_submit.quiz_fix($1::text, $2::uuid, $3::uuid, $4::text::jsonb, $5::text) as r',
};

/* The keys passed on, level by level: exactly the contract's
   (tests/student-submit-allow-list.test.js holds them to the SQL). */
export const SENT = {
  // versions and changed since 2026120901 (a question changed while writing).
  quiz: [
    'ok',
    'quiz',
    'try',
    'sent_tries',
    'can_answer',
    'can_try_again',
    'questions',
    'answers',
    'versions',
    'changed',
  ],
  // opens_on and writes_on since 2026120801 (Writes Later): the day this student writes it while still to come, and
  // the day; null for everyone else.
  info: ['tries', 'tries_left', 'closed', 'closes_on', 'opens_on', 'writes_on'],
  try: ['number', 'sent', 'started_at', 'sent_at', 'reopened'],
  question: ['id', 'number', 'kind', 'prompt', 'points', 'multiple', 'choices'],
  choice: ['id', 'text'],
  save: ['ok', 'question_id', 'saved_at', 'version', 'changed'],
  send: ['ok', 'try', 'sent_at', 'tries_left', 'can_try_again'],
  list: ['ok', 'quizzes'],
  listed: ['assessment_id', 'tries_left', 'can_answer', 'closed', 'has_open_try', 'opens_on', 'writes_on'],
  // quiz-result: returned false is exactly ok and returned; a returned view adds shows, total (with Add a Total)
  // and questions (unless shows is grade). Each question is a quiz question with your_answer and result (shows
  // right), and answer and why (shows answers). 2026120501 adds note (shows right) and accepted (shows answers).
  result: ['ok', 'returned', 'shows', 'total', 'questions'],
  total: ['earned', 'possible'],
  right: ['your_answer', 'result'],
  note: ['note'],
  answers: ['answer', 'why'],
  accepted: ['accepted'],
  // 2026120803: a Text answer assessed by level carries its level (1 to 4) with result level, as the copy has it.
  level: ['level'],
  // 2026120801: the answers wait for a classmate who writes later: wait, and each question with your_answer alone.
  wait: ['wait'],
  // 2026120804: a question whose body names a picture carries its id (body.picture), on every kind.
  picture: ['picture'],
  held: ['your_answer'],
  // 2026120802 (Corrections): the quiz's corrections, whether each answer may be fixed and its fix once sent, and
  // Send Fixes' answer.
  corrections: ['corrections'],
  fixState: ['back', 'sent', 'closed'],
  canFix: ['can_fix', 'fix'],
  fixed: ['answer', 'why'],
  fixSent: ['ok', 'sent_at'],
};

/** What When Returned Students See may be, and what a question's result may be (confirm_quiz's six: out, a
    question that does not count for this student, since 2026120501; level, a Text answer given a level, 2026120803). */
export const SHOWS = ['grade', 'right', 'answers'];
export const RESULTS = ['right', 'partly', 'wrong', 'waiting', 'out', 'level'];
/** A descriptor of a Text question assessed by level is 1 to 300 characters (save_quiz, 2026120506). */
export const MAX_DESCRIPTOR = 300;
/** A question has at most 50 other right answers (quiz_key.accepted, 2026120501). */
export const MAX_ACCEPTED = 50;
/** A teacher's note is 1 to 1000 characters (quiz_review.note). */
export const MAX_NOTE = 1000;
/** Corrections' Points Back (quiz.corrections, 2026120802). */
export const BACKS = ['none', 'half', 'all'];
/** Send Fixes takes 1 to 100 fixes; What Went Wrong is at most 500 characters (quiz_fix.why). */
export const MAX_FIXES = 100;
export const MAX_WHY = 500;

// Refusals each route passes on by name; any other is not_found. bad_answer carries its question_id.
export const ERRORS = {
  quiz: [...SESSION_ERRORS, 'quiz_closed', 'no_tries_left', 'too_many'],
  'quiz-save': [...SESSION_ERRORS, 'quiz_closed', 'sent', 'bad_answer', 'too_many'],
  'quiz-send': [...SESSION_ERRORS, 'quiz_closed', 'sent', 'too_many'],
  'quiz-list': SESSION_ERRORS,
  'quiz-result': SESSION_ERRORS,
  'quiz-picture': SESSION_ERRORS,
  'quiz-fix': [...SESSION_ERRORS, 'not_fixable', 'bad_fixes', 'bad_answer', 'too_many'],
} as const;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
// A lone surrogate, which PostgreSQL's jsonb cannot hold (it answers an error), and NUL, which text cannot.
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

const bool = (v: unknown): boolean => v === true;
const text = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const date = (v: unknown): string | null => (typeof v === 'string' && DATE.test(v) ? v : null);
const count = (v: unknown, hi: number): number | null => (whole(v, 0, hi) ? v : null);
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/* ASCII white space at either end, as the database trims it ([[:space:]] under collation C): space, tab, newline,
   vertical tab, form feed, carriage return. A no-break space or any other character is kept, and counted. */
const ASCII_SPACE = /^[ \t\n\v\f\r]+|[ \t\n\v\f\r]+$/g;

/** A raw answer as the phone may send it: null, a boolean, a finite number, a string (at most MAX_TEXT_SENT
    characters as sent, no NUL, no lone surrogate; trimmed of ASCII white space, then at most MAX_TEXT characters),
    an array of 0 to 20 ids (lower-cased), or blanks' texts or an item's matches: an object of 1 to MAX_BLANKS ids
    (lower-cased) to strings of at most MAX_SHORT characters, as sent. Undefined (bad_request) when it is none of
    these. The database decides whether it fits its question (bad_answer), trims each blank and checks each match. */
export function rawAnswer(v: unknown): unknown {
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'string') {
    if (v.includes('\u0000') || LONE.test(v) || [...v].length > MAX_TEXT_SENT) return undefined;
    // Trimmed as the database trims it, then at most 5000 characters as PostgreSQL counts them (code points), as the
    // contract says; empty is sent on, for the database to answer bad_answer.
    const trimmed = v.replace(ASCII_SPACE, '');
    return [...trimmed].length > MAX_TEXT ? undefined : trimmed;
  }
  if (Array.isArray(v)) {
    if (v.length > MAX_CHOICES) return undefined;
    const ids = v.map(uuid);
    return ids.includes(null) ? undefined : ids;
  }
  return blanksAnswer(v, MAX_SHORT);
}

/** Blanks' texts: 1 to MAX_BLANKS ids to strings of at most `max` characters (no NUL, no lone surrogate), or
    undefined. */
function blanksAnswer(v: unknown, max: number): Json | undefined {
  if (!isObject(v)) return undefined;
  const entries = Object.entries(v);
  if (!entries.length || entries.length > MAX_BLANKS) return undefined;
  const out: Json = {};
  for (const [k, t] of entries) {
    const id = uuid(k);
    if (!id || typeof t !== 'string' || t.includes('\u0000') || LONE.test(t) || [...t].length > max) return undefined;
    out[id] = t;
  }
  return out;
}

/* A blanks question's body, rebuilt: its parts, each a text of 1 to MAX_PART characters or a blank's { id }, with 1
   to MAX_BLANKS blanks; its Word Bank's words, or none. Anything else is thrown out (the reply fails), as a bad
   choice is. */
function blanksBody(v: unknown): Json {
  const b = isObject(v) ? v : {};
  const parts = list(b.parts);
  if (parts.length > MAX_PARTS) throw new TypeError('parts');
  const out = parts.map(p => {
    if (typeof p === 'string' && p && [...p].length <= MAX_PART) return p;
    const id = isObject(p) ? uuid(p.id) : null;
    if (!id) throw new TypeError('part');
    return { id };
  });
  const blanks = out.filter(p => typeof p !== 'string').length;
  if (!blanks || blanks > MAX_BLANKS) throw new TypeError('blanks');
  const bank = b.bank == null ? null : list(b.bank);
  if (bank && (bank.length > MAX_BANK || bank.some(w => typeof w !== 'string' || [...w].length > MAX_SHORT)))
    throw new TypeError('bank');
  return { parts: out, bank };
}

/* A match question's body, rebuilt: its 2 to MAX_ITEMS items, each an id and a text of 1 to MAX_ITEM characters, and
   Matches Can Repeat. Anything else is thrown out (the reply fails), as a bad choice is. */
function matchBody(v: unknown): Json {
  const b = isObject(v) ? v : {};
  const items = list(b.items).map(x => {
    const y = isObject(x) ? x : {};
    const t = text(y.text);
    if (!uuid(y.id) || !t || [...t].length > MAX_ITEM) throw new TypeError('item');
    return { id: uuid(y.id), text: t };
  });
  if (items.length < 2 || items.length > MAX_ITEMS) throw new TypeError('items');
  return { items, reuse: bool(b.reuse) };
}

/* Each item's id to a match's id (both lower-cased), 1 to MAX_ITEMS of them, or null: a match question's key, or an
   answer counted as right. */
function matchPairs(v: unknown): Json | null {
  if (!isObject(v)) return null;
  const out: Json = {};
  for (const [k, m] of Object.entries(v)) {
    if (!uuid(k) || !uuid(m)) return null;
    out[uuid(k) as string] = uuid(m);
  }
  const n = Object.keys(out).length;
  return n && n <= MAX_ITEMS ? out : null;
}

/* A Text question's body (2026120506, 8; slice T8): Long Answer as a boolean and the four descriptors of a question
   assessed by level, each 1 to MAX_DESCRIPTOR characters; null for none. */
function textBody(v: unknown): Json | null {
  if (v == null) return null;
  const b = isObject(v) ? v : {};
  const out: Json = {};
  if (b.long !== undefined) out.long = bool(b.long);
  if (b.levels !== undefined) {
    const ls = list(b.levels).map(d => text(d));
    if (ls.length !== 4 || ls.some(d => !d || [...d].length > MAX_DESCRIPTOR)) throw new TypeError('levels');
    out.levels = ls;
  }
  return Object.keys(out).length ? out : null;
}

/* A number question's body, rebuilt: its unit (1 to MAX_UNIT characters) and Fractions (true only), either or both;
   or, with Unit Required (2026120805), unit_hidden (true only) in place of the unit, which the student types and is
   never sent. null when it has none of them, so a plain number question carries none. Anything else is thrown out
   (the reply fails). */
function numberBody(v: unknown): Json | null {
  if (v == null) return null;
  const b = isObject(v) ? v : {};
  const out: Json = {};
  if (b.unit_hidden !== undefined && b.unit_hidden !== true) throw new TypeError('unit_hidden');
  if (b.unit_hidden === true) out.unit_hidden = true;
  else if (b.unit !== undefined) {
    const u = text(b.unit);
    if (!u || [...u].length > MAX_UNIT) throw new TypeError('unit');
    out.unit = u;
  }
  if (b.fractions !== undefined && b.fractions !== true) throw new TypeError('fractions');
  if (b.fractions === true) out.fractions = true;
  return Object.keys(out).length ? out : null;
}

/* The passage a question sits under, rebuilt: its id, its title (1 to MAX_PASSAGE_TITLE characters) and its text (1
   to MAX_PASSAGE); null under none. Anything else is thrown out (the reply fails). */
function passage(v: unknown): Json | null {
  if (v == null) return null;
  const p = isObject(v) ? v : {};
  const title = text(p.title);
  const words = text(p.text);
  if (!uuid(p.id) || !title || [...title].length > MAX_PASSAGE_TITLE) throw new TypeError('passage');
  if (!words || [...words].length > MAX_PASSAGE) throw new TypeError('passage');
  return { id: uuid(p.id), title, text: words };
}

/** An answer as the database sends one back, of a raw answer's shape, or undefined (then it is left out). */
function sentAnswer(v: unknown): unknown {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) <= MAX_NUMBER ? v : undefined;
  if (typeof v === 'string') return [...v].length <= MAX_TEXT ? v : undefined;
  if (Array.isArray(v) && v.length >= 1 && v.length <= MAX_CHOICES) {
    const ids = v.map(uuid);
    return ids.includes(null) ? undefined : ids;
  }
  return blanksAnswer(v, MAX_SHORT);
}

/* One question, rebuilt: its id, a whole number, a known kind, its words, points, multiple, and its choices (id and
   text only) on a choice, match or order question, null otherwise; a blanks or match question's body, and a number
   question's when it has one; the passage it sits under, when it has one. */
function question(q: unknown): Json {
  const x = isObject(q) ? q : {};
  const kind = typeof x.kind === 'string' && KINDS.includes(x.kind) ? x.kind : null;
  if (!uuid(x.id) || !kind || !whole(x.number, 1, MAX_QUESTIONS * 10)) throw new TypeError('question');
  const choices =
    kind === 'choice' || kind === 'match' || kind === 'order'
      ? list(x.choices).map(c => {
          const y = isObject(c) ? c : {};
          if (!uuid(y.id)) throw new TypeError('choice');
          return { id: uuid(y.id), text: text(y.text) };
        })
      : null;
  if (choices && choices.length > MAX_CHOICES) throw new TypeError('choices');
  const out: Json = {
    id: uuid(x.id),
    number: x.number,
    kind,
    prompt: text(x.prompt),
    points: finite(x.points),
    multiple: bool(x.multiple),
    choices,
  };
  if (kind === 'blanks') out.body = blanksBody(x.body);
  if (kind === 'match') out.body = matchBody(x.body);
  const unit = kind === 'number' ? numberBody(x.body) : kind === 'text' ? textBody(x.body) : null;
  if (unit) out.body = unit;
  const under = passage(x.passage);
  if (under) out.passage = under;
  // A picture's id from the body, on any kind (2026120804); anything but a UUID there is no picture.
  const pic = isObject(x.body) ? uuid(x.body.picture) : null;
  if (pic) out.picture = pic;
  return out;
}

/* The key's answer as save_quiz keeps it: ids for a choice question (an order question's in the right order), a
   boolean, a number, a short answer's accepted answers, each blank's or item's, or null (a text question). Anything
   else is left out as null. */
function keyAnswer(v: unknown, kind: unknown): unknown {
  if (kind === 'blanks') return blanksKey(v);
  if (kind === 'match') return matchPairs(v);
  if (kind === 'short') {
    const words = Array.isArray(v) && v.length <= MAX_SHORT_ANSWERS ? v : [];
    return words.length && words.every(a => typeof a === 'string' && [...a].length <= MAX_SHORT) ? words : null;
  }
  if (v === null || typeof v === 'string') return null;
  const a = sentAnswer(v);
  return a === undefined ? null : a;
}

/* A blanks key: each blank's id to its 1 to MAX_SHORT_ANSWERS answers of at most MAX_SHORT characters, or null. */
function blanksKey(v: unknown): Json | null {
  if (!isObject(v)) return null;
  const out: Json = {};
  for (const [k, words] of Object.entries(v)) {
    const id = uuid(k);
    const ok = Array.isArray(words) && words.length >= 1 && words.length <= MAX_SHORT_ANSWERS;
    if (!id || !ok || !words.every(a => typeof a === 'string' && [...a].length <= MAX_SHORT)) return null;
    out[id] = words;
  }
  return Object.keys(out).length && Object.keys(out).length <= MAX_BLANKS ? out : null;
}

/* The key's other right answers (quiz_key.accepted): each of a raw answer's shape (ids, a boolean, a number, a short
   answer's words, blanks' texts or the items' matches; with `typed`, a number question with a body, also a number
   typed as text), at most MAX_ACCEPTED; anything else is left out, and none is null. */
function acceptedAnswers(v: unknown, kind: unknown, typed: boolean): unknown[] | null {
  if (!Array.isArray(v) || v.length > MAX_ACCEPTED) return null;
  const want = kind === 'short' ? 'string' : kind === 'blanks' || kind === 'match' ? 'blanks' : 'other';
  const of = (a: unknown) => (typeof a === 'string' ? 'string' : isObject(a) ? 'blanks' : 'other');
  // On a number question with a body (a unit or Fractions), one counted as right may be typed as text.
  const fits = (a: unknown) => of(a) === want || (typed && typeof a === 'string');
  const out = v
    .map(a => (kind === 'match' ? (matchPairs(a) ?? undefined) : sentAnswer(a)))
    .filter(a => a !== undefined && fits(a));
  return out.length ? out : null;
}

/* What Went Wrong: text of at most MAX_WHY characters, or null. */
function whyText(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && [...v].length <= MAX_WHY ? v : null;
}

/* A teacher's note: text of at most MAX_NOTE characters, or null. */
function noteText(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 && [...v].length <= MAX_NOTE ? v : null;
}

/* The answer to quiz-result, rebuilt: returned false is exactly that; a returned view only as its shows allows. */
export function resultReply(r: Json): Json {
  if (r.returned !== true) return { ok: true, returned: false };
  const shows = typeof r.shows === 'string' && SHOWS.includes(r.shows) ? r.shows : null;
  if (!shows) throw new TypeError('shows');
  const out: Json = { ok: true, returned: true, shows };
  if (isObject(r.total)) out.total = { earned: finite(r.total.earned), possible: finite(r.total.possible) };
  if (shows === 'grade') return out;
  const all = list(r.questions);
  if (all.length > MAX_QUESTIONS) throw new TypeError('questions');
  // The answers wait for a classmate (2026120801): the student's own answers, nothing of right or wrong.
  if (r.wait === true) {
    out.wait = true;
    out.questions = all.map(q => {
      const x = isObject(q) ? q : {};
      const mine = x.your_answer === null ? null : sentAnswer(x.your_answer);
      return { ...question(q), your_answer: mine === undefined ? null : mine };
    });
    return out;
  }
  // Corrections (2026120802): with fixes still to send, no right answer goes, whatever was sent.
  const fixing = isObject(r.corrections);
  const sent = fixing && (r.corrections as Json).sent === true;
  if (fixing) {
    const c = r.corrections as Json;
    out.corrections = {
      back: typeof c.back === 'string' && BACKS.includes(c.back) ? c.back : null,
      sent,
      closed: bool(c.closed),
    };
  }
  const held = fixing && !sent && all.some(q => isObject(q) && q.can_fix === true);
  out.questions = all.map(q => {
    const x = isObject(q) ? q : {};
    const mine = x.your_answer === null ? null : sentAnswer(x.your_answer);
    const one: Json = {
      ...question(q),
      your_answer: mine === undefined ? null : mine,
      result: typeof x.result === 'string' && RESULTS.includes(x.result) ? x.result : null,
    };
    if (fixing) {
      const f = isObject(x.fix) ? x.fix : null;
      const fixAnswer = f && f.answer !== null ? sentAnswer(f.answer) : undefined;
      one.can_fix = !sent && bool(x.can_fix);
      one.fix = f && fixAnswer !== undefined ? { answer: fixAnswer, why: whyText(f.why) } : null;
    }
    one.note = noteText(x.note);
    if (one.result === 'level' && [1, 2, 3, 4].includes(x.level as number)) one.level = x.level;
    if (shows === 'answers' && !held) {
      one.answer = keyAnswer(x.answer, one.kind);
      one.why = text(x.why);
      one.accepted = acceptedAnswers(x.accepted, one.kind, one.kind === 'number' && !!one.body);
    }
    return one;
  });
  return out;
}

/* Each question shown to its version (2026120901), whole numbers from 1; any other entry is left out. */
function versionsOf(v: unknown, shown: Set<string>): Json {
  const out: Json = {};
  if (!isObject(v)) return out;
  for (const [k, n] of Object.entries(v)) {
    const id = uuid(k);
    if (id && shown.has(id) && whole(n, 1, MAX_VERSION)) out[id] = n;
  }
  return out;
}

/* The questions a try answered before their latest change (2026120901): ids, at most MAX_QUESTIONS, each once; with
   `shown`, only those. Anything else throws (the reply fails). */
function changedIds(v: unknown, shown?: Set<string>): string[] {
  const all = list(v);
  if (all.length > MAX_QUESTIONS) throw new TypeError('changed');
  const ids = all.map(x => {
    const id = uuid(x);
    if (!id) throw new TypeError('changed');
    return id;
  });
  return [...new Set(ids)].filter(id => !shown || shown.has(id));
}

/* The answer to quiz, rebuilt. The keys in the order the contract writes them. */
export function quizReply(r: Json): Json {
  const info = isObject(r.quiz) ? r.quiz : {};
  const t = isObject(r.try) ? r.try : null;
  const all = list(r.questions);
  if (all.length > MAX_QUESTIONS) throw new TypeError('questions');
  const questions = all.map(question);
  const shown = new Set(questions.map(q => q.id as string));
  // Only answers to a question shown, each of a raw answer's shape.
  const answers: Json = {};
  if (isObject(r.answers)) {
    for (const [k, v] of Object.entries(r.answers)) {
      const id = uuid(k);
      const a = sentAnswer(v);
      if (id && shown.has(id) && a !== undefined) answers[id] = a;
    }
  }
  return {
    ok: true,
    quiz: {
      tries: whole(info.tries, 0, 2) ? info.tries : null,
      tries_left: count(info.tries_left, 2),
      closed: bool(info.closed),
      closes_on: date(info.closes_on),
      opens_on: date(info.opens_on),
      writes_on: date(info.writes_on),
    },
    try: t && {
      number: count(t.number, 1_000_000),
      sent: bool(t.sent),
      ...pick(t, ['started_at', 'sent_at']),
      reopened: bool(t.reopened),
    },
    sent_tries: count(r.sent_tries, 1_000_000) ?? 0,
    can_answer: bool(r.can_answer),
    can_try_again: bool(r.can_try_again),
    questions,
    answers,
    versions: versionsOf(r.versions, shown),
    changed: changedIds(r.changed, shown),
  };
}

/* A refusal with bad_answer's question_id, which refusal() does not carry. */
function refused(r: unknown, errors: readonly string[]): Json {
  const out = refusal(r, errors);
  if (out.error === 'bad_answer') return { ...out, question_id: isObject(r) ? uuid(r.question_id) : null };
  return out;
}

/* The three ids every route takes, or null. */
function ids(body: Json): Param[] | null {
  const s = session(body);
  const e = uuid(body.enrollment_id);
  const a = uuid(body.assessment_id);
  return s && e && a ? [s, e, a] : null;
}

export function makeQuizRoutes(opts: {
  db: { call: (sql: string, params: Param[]) => Promise<unknown> };
  store?: Store | null;
}) {
  async function open(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    const n = body.new_try === undefined ? false : body.new_try;
    if (!p || typeof n !== 'boolean') return bad();
    const r = await opts.db.call(SQL.quiz, [...p, hash, n ? 'true' : 'false']);
    return ok(good(r) ? quizReply(r) : refusal(r, ERRORS.quiz));
  }

  async function save(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    const q = uuid(body.question_id);
    const a = Object.hasOwn(body, 'answer') ? rawAnswer(body.answer) : undefined;
    // The version the page showed (2026120901), or none (a page from before).
    const v = body.version ?? null;
    if (!p || !q || a === undefined || (v !== null && !whole(v, 1, MAX_VERSION))) return bad();
    const shown = v === null ? null : String(v);
    const args = [...p, q, a === null ? null : JSON.stringify(a), hash];
    let r: unknown;
    try {
      r = await opts.db.call(SQL.quizSave, [...args, shown]);
    } catch (e) {
      if (!isObject(e) || e.code !== UNDEFINED_FUNCTION) throw e;
      r = await opts.db.call(SQL.quizSaveSix, args);
    }
    if (!good(r)) return ok(refused(r, ERRORS['quiz-save']));
    if (uuid(r.question_id) !== q) throw new TypeError('question_id');
    return ok({
      ok: true,
      question_id: q,
      ...pick(r, ['saved_at']),
      version: whole(r.version, 1, MAX_VERSION) ? r.version : null,
      changed: changedIds(r.changed),
    });
  }

  async function send(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    if (!p) return bad();
    const r = await opts.db.call(SQL.quizSend, [...p, hash]);
    if (!good(r)) return ok(refusal(r, ERRORS['quiz-send']));
    return ok({
      ok: true,
      try: count(r.try, 1_000_000),
      ...pick(r, ['sent_at']),
      tries_left: count(r.tries_left, 2),
      can_try_again: bool(r.can_try_again),
    });
  }

  async function listed(body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    if (!s || !e) return bad();
    const r = await opts.db.call(SQL.quizList, [s, e, hash]);
    if (!good(r)) return ok(refusal(r, ERRORS['quiz-list']));
    const all = list(r.quizzes);
    if (all.length > MAX_LISTED) throw new TypeError('quizzes');
    return ok({
      ok: true,
      quizzes: all.map(q => {
        const x = isObject(q) ? q : {};
        const id = uuid(x.assessment_id);
        if (!id) throw new TypeError('assessment_id');
        return {
          assessment_id: id,
          tries_left: count(x.tries_left, 2),
          can_answer: bool(x.can_answer),
          closed: bool(x.closed),
          has_open_try: bool(x.has_open_try),
          opens_on: date(x.opens_on),
          writes_on: date(x.writes_on),
        };
      }),
    });
  }

  /* Send Fixes: each fix's shape checked here, the rest by the database (which reads the returned view itself). */
  async function fix(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    const raw = body.fixes;
    if (!p || !Array.isArray(raw) || raw.length < 1 || raw.length > MAX_FIXES) return bad();
    const fixes: Json[] = [];
    for (const f of raw) {
      if (!isObject(f)) return bad();
      const q = uuid(f.question_id);
      const a = Object.hasOwn(f, 'answer') ? rawAnswer(f.answer) : undefined;
      const why = f.why === undefined || f.why === null ? null : typeof f.why === 'string' ? f.why : undefined;
      if (!q || a === undefined || a === null || why === undefined) return bad();
      if (why !== null && (why.includes('\u0000') || LONE.test(why) || [...why].length > MAX_TEXT_SENT)) return bad();
      fixes.push(why === null ? { question_id: q, answer: a } : { question_id: q, answer: a, why });
    }
    const r = await opts.db.call(SQL.quizFix, [...p, JSON.stringify(fixes), hash]);
    if (!good(r)) return ok(refused(r, ERRORS['quiz-fix']));
    return ok({ ok: true, ...pick(r, ['sent_at']) });
  }

  async function result(body: Json, hash: string): Promise<SendAnswer> {
    const p = ids(body);
    if (!p) return bad();
    const r = await opts.db.call(SQL.quizResult, [...p, hash]);
    return ok(good(r) ? resultReply(r) : refusal(r, ERRORS['quiz-result']));
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    if (route === 'quiz') return open(body, hash);
    if (route === 'quiz-result') return result(body, hash);
    if (route === 'quiz-list') return listed(body, hash);
    if (route === 'quiz-save') return save(body, hash);
    if (route === 'quiz-send') return send(body, hash);
    if (route === 'quiz-picture') return quizPicture(opts.db, opts.store || null, body, hash);
    if (route === 'quiz-fix') return fix(body, hash);
    return bad();
  };
}
