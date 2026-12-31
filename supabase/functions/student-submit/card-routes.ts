// The student card's routes (docs/plans/student-page-build-plan.md 1.5, 1.8).
//
// A student scans their card, answers "Is This You?", and reads their page
// for that class. Each route here calls one student_submit function
// (migrations/2026110904_student_sessions_page.sql) and nothing else:
//   {route: 'card', code}                          -> student_submit.card
//   {route: 'verify', code, birthday | student_number | password, session?}
//                                    -> student_submit.verify_card, p_add false
//   {route: 'add-card', code, birthday | …, session}
//                                    -> student_submit.verify_card, p_add true
//   {route: 'page', session, enrollment_id}        -> student_submit.page
//   {route: 'seen', session, enrollment_id, assessment_ids}
//                                                  -> student_submit.seen
//   {route: 'done', session}                       -> student_submit.done
//
// The database cannot read a card's code (S3-E1). The first three routes
// take the code the phone sent, tidy it, and hand the database its tag: a
// keyed fingerprint made with STUDENT_CARD_KEY (../_shared/card-key.ts),
// which the database never has. A card's own four-digit password goes the
// same way, as a tag bound to its card. The code and the typed password
// are never a parameter, never in a statement and never logged. A birthday
// and a student number are checked in the database, where they live.
//   - A code that is not eight characters once tidied is no card (a slip
//     is six): not_found, with nothing asked of the database, so a slip
//     scanned here is never counted as a guess at a card.
//   - With no key, those three routes answer a plain server error and ask
//     the database nothing. page, seen and done use the session token, not
//     the key, and carry on.
//
// The session token travels as today's slip token does: in the JSON body,
// sent back as `session`. Never a cookie (the function is on another site,
// so the browser would drop it), never a header (nothing new for CORS to
// allow) and never the address (which is kept in history and logs). The
// database never sees it (2026112401): handler.ts swaps `session` for its
// SHA-256 before any route here reads it, and a new session's token is made
// in handler.ts, which gives verify_card only its hash.
//
// Each route below is the one place that names its SQL call, the error
// codes it passes on, and the fields of the reply the phone is given. A
// reply is copied field by field: anything the list does not name is left
// behind, so a column added to the SQL by mistake (a draft's level, a flag
// that says a draft exists) cannot reach a phone through here. Nothing is
// worked out, renamed or reformatted. calc.js in the browser turns the
// scores into a grade.
//
// Kept free of Deno and database imports, as handler.ts is.
import { CODE_LENGTH, tidy, type CardKey } from '../_shared/card-key.ts';
import type { Identity } from './handler.ts';
// The comment bank's Next Step sentences and its sensitive sets (scripts/build-bank-steps.mjs), for My Learning.
import BANK_STEPS from '../_shared/bank-steps.json' with { type: 'json' };

type Json = Record<string, unknown>;
// Every parameter goes to the database as text, or as nothing.
export type Param = string | null;

/* What the phone sent to one of the three routes that take a card's code,
   once its shape is checked. It is turned into tags (cardParams) and goes
   no further as it is. `check` is there for verify and add-card. */
type Typed = { code: string; check?: { who: Identity; session: string | null } };

export type CardRoute = {
  // The whole SQL statement. The caller's hashed address is the last parameter.
  sql: string;
  // page, seen and done: the parameters before the hashed address, or null when the request's shape is wrong.
  params?: (body: Json) => Param[] | null;
  // card, verify and add-card: what was sent, or null when the request's shape is wrong.
  typed?: (body: Json, who: Identity | null) => Typed | null;
  // The error codes passed on as they are. Any other is answered as not_found.
  errors: string[];
  // The fields of a good reply the phone is given. `token` is the new session's token handler.ts made, on a
  // route with newSession; null on the others.
  reply: (r: Json, token: string | null) => Json;
  // verify and add-card: a new session's hash goes as the parameter after the hashed address.
  newSession?: true;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Reading a request ───────────────────────────────────────────────────────
function code(body: Json): string | null {
  return typeof body.code === 'string' && body.code.length > 0 && body.code.length <= 32 ? body.code : null;
}

/* The device's session token: a short string, or absent. Undefined when the
   shape is wrong. The database decides whether it names a live session. */
function session(body: Json): string | null | undefined {
  const v = body.session;
  if (v == null || v === '') return null;
  return typeof v === 'string' && v.length <= 128 ? v : undefined;
}

function uuid(v: unknown): string | null {
  return typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null;
}

// ── Copying a reply ─────────────────────────────────────────────────────────
function isObject(v: unknown): v is Json {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}
const object = (v: unknown): Json => (isObject(v) ? v : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/* The named fields of one object, where it has them, each a plain value
   (text, a number, true or false, or null). An object or a list under a
   plain field's name is not copied. */
function pick(from: unknown, keys: string[]): Json {
  const src = object(from);
  const out: Json = {};
  for (const k of keys) {
    if (!(k in src)) continue;
    const v = src[k];
    out[k] = typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? v : null;
  }
  return out;
}

/* The S4-M1 keys (migrations/local-test/s4-m1-contract.md). Each is copied
   only where the database sent it, so a reply from before S4-M1 reads as it
   did, byte for byte. Each is copied only as the type the contract names: a
   value of any other type is sent as that key's empty value (null, [] or 0),
   never as it came. */
function typed(from: unknown, keys: string[], as: (v: unknown) => unknown): Json {
  const src = object(from);
  const out: Json = {};
  for (const k of keys) if (k in src) out[k] = as(src[k]);
  return out;
}
// Text, or null.
const textOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
// A number, or null.
const numberOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// An id, or null.
const idOrNull = (v: unknown): string | null => (typeof v === 'string' && UUID.test(v) ? v : null);
// A whole number, 0 or more; 0 otherwise.
const count = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0);
// A list of text: the strings, in order, blanks kept; anything else left behind.
const texts = (v: unknown): string[] => list(v).filter((t): t is string => typeof t === 'string');
// A list of ids: the ids, in order; anything else left behind.
const ids = (v: unknown): string[] => list(v).filter((id): id is string => typeof id === 'string' && UUID.test(id));
// A list of { id, name }, both text: those two fields of each, and nothing else.
const named = (v: unknown): Json[] =>
  list(v)
    .filter(x => isObject(x) && typeof x.id === 'string' && typeof x.name === 'string')
    .map(x => ({ id: (x as Json).id, name: (x as Json).name }));

/* Handouts and Links (handouts-links-contract.md): a piece's handout and
   links, [ { id, kind, title, url, page_count } ], ready ones only (the
   database sends no other). Each is copied as the contract types it: an
   id, kind 'pdf' with 1 to 20 pages and no address, or kind 'link' with
   an http(s) address of at most 2,000 characters and no page count; a
   title of 1 to 200 characters. A handout file (2026111706) is kind
   'html', 'txt' or 'epub' with no address and no page count: it is
   opened through the handout-file route. Anything else is left behind, so
   nothing but a web address reaches the phone as a link. */
const WEB = /^https?:\/\/[^\s"'<>]+$/i;
const resources = (v: unknown): Json[] =>
  list(v)
    .filter(isObject)
    .filter(r => typeof r.id === 'string' && UUID.test(r.id))
    .filter(r => typeof r.title === 'string' && r.title.length >= 1 && r.title.length <= 200)
    .map((r): Json | null => {
      if (r.kind === 'pdf') {
        const n = r.page_count;
        return typeof n === 'number' && Number.isSafeInteger(n) && n >= 1 && n <= 20
          ? { id: r.id, kind: 'pdf', title: r.title, url: null, page_count: n }
          : null;
      }
      if (r.kind === 'html' || r.kind === 'txt' || r.kind === 'epub') {
        return { id: r.id, kind: r.kind, title: r.title, url: null, page_count: null };
      }
      if (r.kind === 'link') {
        const url = r.url;
        return typeof url === 'string' && url.length <= 2000 && WEB.test(url)
          ? { id: r.id, kind: 'link', title: r.title, url, page_count: null }
          : null;
      }
      return null;
    })
    .filter((r): r is Json => r !== null);

/* Whose each row is, on pair or group work (G5, migrations/2026120206):
   { mine: [row ids] }, the rows marked for this student alone. The database
   sends it only for a member of one of the piece's pairs or groups, and only
   when the list is not empty. Only the ids are copied, lower-case; anything
   else, and anything but a list under mine, is left behind. It goes out only
   beside a grade the student is sent: never on work not returned, nor while
   the piece is Missing or Excused (no grade is sent under either), so a
   student never learns how their rows will be marked before the grade. */
const rowOwner = (v: unknown): Json => ({ mine: ids(object(v).mine).map(id => id.toLowerCase()) });

/* An object keyed by id, each value copied by `each`. A key that is not an
   id is left behind. */
function byId(from: unknown, each: (v: unknown) => unknown): Json {
  const out: Json = {};
  for (const [k, v] of Object.entries(object(from))) {
    if (UUID.test(k)) out[k] = each(v);
  }
  return out;
}

const person = (v: unknown): Json => pick(v, ['first_name']);
const klass = (v: unknown): Json => pick(v, ['name', 'block']);

// The classes this device's session has opened, for Switching Classes.
function classes(v: unknown): Json[] {
  return list(v).map(c => ({
    ...pick(c, ['enrollment_id']),
    student: person(object(c).student),
    course: klass(object(c).course),
    ...typed(c, ['to_do'], count),
  }));
}

/* A copy of a grade, as student_submit._returned_grade gives it
   (migrations/2026110902_grade_return.sql, 3): the score, the Overall
   Comment, a level per competency, a level per rubric criterion with its
   Work On and Went Beyond notes and, on pair or group work, the line for this
   student alone (own, migrations/2026112410_criterion_own_line.sql), and the
   ticked checkboxes. out_of is the score's own total, when a question didn't
   count for this student (2026120504): 8 / 9, not 8 / 10. Only a number
   above 0 is one. */
const LEVEL = ['value', 'modifier', 'comment'];
export function gradeCopy(v: unknown): Json | null {
  if (!isObject(v)) return null;
  return {
    ...pick(v, ['v', ...LEVEL]),
    ...(typeof v.out_of === 'number' && Number.isFinite(v.out_of) && v.out_of > 0 ? { out_of: v.out_of } : {}),
    tags: byId(v.tags, t => pick(t, LEVEL)),
    criteria: byId(v.criteria, c => pick(c, [...LEVEL, 'beyond', 'own'])),
    checks: list(v.checks).filter(id => typeof id === 'string' && UUID.test(id)),
  };
}

const LEVELS = [1, 2, 3, 4];
const CRITERION = [
  'id',
  'name',
  'weight',
  ...LEVELS.map(n => `level_${n}_value`),
  ...[...LEVELS, 5, 6].map(n => `level_${n}_descriptor`),
];
/* A rubric's own level columns (2026111901; shared/rubric-scale.ts): each
   one's slot, name, and the level and + or − it counts as. null for a rubric
   with the four levels. */
const whole = (v: unknown, from: number, to: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to;
function scale(v: unknown): Json[] | null {
  if (!Array.isArray(v)) return null;
  return v
    .map(object)
    .filter(c => whole(c.k, 1, 6) && whole(c.level, 1, 4))
    .map(c => ({
      k: c.k,
      name: typeof c.name === 'string' ? c.name : '',
      level: c.level,
      mod: whole(c.mod, -1, 1) ? c.mod : 0,
    }));
}
function rubric(v: unknown): Json {
  return {
    ...pick(v, ['id', 'name', 'style']),
    ...typed(v, ['scale'], scale),
    criteria: list(object(v).criteria).map(c => ({
      ...pick(c, CRITERION),
      ...typed(c, ['tag_ids'], ids),
      checks: list(object(c).checks).map(k => pick(k, ['id', 'level', 'label'])),
    })),
  };
}

/* One assessment and the student's returned grade for it. status (Missing,
   Excused, Late) is never a draft, so it stands outside the grade. A piece
   with no return date carries no grade, whatever the database sent.
   created_at is when the teacher made the piece: two pieces with the same
   date are listed with the one made later counting later (Colin, Nov 10).
   The database sends it since S0-M4b (2026110905); where it is absent,
   nothing is put in its place. */
const ASSESSMENT = ['id', 'title', 'date', 'due_date', 'created_at', 'score_mode', 'max_points', 'weight', 'rubric_id'];
const RETURN = ['status', 'returned_at', 'updated_at', 'seen_at'];
function assessment(v: unknown, withCategory: boolean): Json {
  const a = object(v);
  const returned = typeof a.returned_at === 'string' && a.returned_at !== '';
  // A grade goes out with the piece: returned, holding one, and neither Missing nor Excused.
  const withGrade = returned && isObject(a.grade) && a.status !== 'NS' && a.status !== 'EXC';
  return {
    ...pick(a, ASSESSMENT),
    tag_ids: ids(a.tag_ids),
    ...(withCategory ? typed(a, ['category_id'], idOrNull) : {}),
    // What a returned grade counts by, for My Learning: the day undated work was first graded, and their own total under
    // Missing. Never of a grade not returned.
    ...(withCategory && returned && a.status !== 'NS' ? typed(a, ['first_graded_on'], textOrNull) : {}),
    ...(withCategory && returned && a.status === 'NS' ? typed(a, ['missing_out_of'], numberOrNull) : {}),
    ...typed(a, ['description', 'module_name', 'category_name'], textOrNull),
    ...typed(a, ['category_percent', 'quiz_dropped_points'], numberOrNull),
    // Students See the Factored Score (2026111808): a Factor of 2 reads 16 / 20.
    ...typed(a, ['students_see_factored'], on => on === true),
    ...typed(a, ['core_competencies'], named),
    ...typed(a, ['resources'], resources),
    ...(withGrade ? typed(a, ['row_owner'], rowOwner) : {}),
    ...pick(a, RETURN),
    grade: returned ? gradeCopy(a.grade) : null,
    previous: returned ? gradeCopy(a.previous) : null,
  };
}

/* The class as calc.js needs it. grading_scale is the class's own setting
   (the teacher's boundaries and percents), handed on whole: leaving part of
   it behind would change how a grade reads. */
function course(v: unknown): Json {
  const c = object(v);
  return {
    ...pick(c, ['name', 'block', 'grading_system', 'level_order', 'round_percent']),
    grading_scale: isObject(c.grading_scale) ? c.grading_scale : null,
    // teacher_name is never copied: students do not see the teacher's name
    // (DECISIONS, Nov 11). The database may send it; it stops here.
  };
}

/* My Learning (Batch E, E9; my-learning-contract.md): the class's own
   settings, categories, folders and learning map, sent only while the class
   has Show My Learning on. A tag's source_text, and anything else not named
   here, stops here. */
const jsonObject = (v: unknown): Json | null => (isObject(v) ? v : null);
const LEARNING_COURSE = [
  'grading_system',
  'calc_method',
  'decay_weight',
  'recent_score_limit',
  'round_percent',
  'level_order',
  'timezone',
  'folders_count_as_one',
  'courses_count_equally',
];
/* For each of the class's skills from the BC bank, its Next Step sentences
   (the step toward the level above, at Emerging, Developing and
   Proficient) and whether its set is sensitive (never named as a Next
   Step): only the bank ids the class's own learning map holds. */
const STEPS = BANK_STEPS as { ids: Record<string, number>; steps: string[][]; sensitive: string[] };
const SENSITIVE = new Set(STEPS.sensitive);
function nextSteps(subjects: Json[]): Json {
  const out: Json = {};
  for (const s of subjects) {
    for (const sec of list(s.sections)) {
      for (const t of list(object(sec).tags)) {
        const id = object(t).bank_id;
        if (typeof id !== 'string' || !Object.hasOwn(STEPS.ids, id) || Object.hasOwn(out, id)) continue;
        const [Emerging, Developing, Proficient] = STEPS.steps[STEPS.ids[id]] || [];
        out[id] = {
          Emerging: Emerging || '',
          Developing: Developing || '',
          Proficient: Proficient || '',
          sensitive: SENSITIVE.has(id),
        };
      }
    }
  }
  return out;
}

function learning(v: unknown): Json {
  const l = object(v);
  const c = object(l.course);
  const subjects = list(l.subjects).map(s => ({
    ...pick(s, ['id', 'name', 'display_order']),
    // The competencies in no course come under the class's name.
    ...typed(s, ['no_course'], on => on === true),
    sections: list(object(s).sections).map(sec => ({
      ...pick(sec, ['id', 'name', 'display_order', 'competency_group_id']),
      tags: list(object(sec).tags).map(t => ({
        ...pick(t, ['id', 'code', 'label', 'i_can_text', 'bank_id', 'display_order']),
        i_can_statements: texts(object(t).i_can_statements),
      })),
    })),
  }));
  return {
    course: {
      ...pick(c, LEARNING_COURSE),
      grading_scale: jsonObject(c.grading_scale),
      category_weights: jsonObject(c.category_weights),
      reporting_terms: Array.isArray(c.reporting_terms) ? c.reporting_terms : null,
      // The class's grade level (2026111201), for the device's whole-% default in grades 10 to 12.
      ...typed(c, ['grade_level'], textOrNull),
    },
    categories: list(l.categories).map(k => pick(k, ['id', 'name', 'weight', 'display_order', 'calc_mode'])),
    competency_groups: list(l.competency_groups).map(g =>
      pick(g, ['id', 'name', 'color', 'display_order', 'counts_as_one']),
    ),
    // This student's own hand-set levels, by section: the level and its date (no reason is sent).
    section_overrides: byId(l.section_overrides, o => pick(o, ['level', 'date'])),
    // The competencies each rubric scores as a whole (2026111201): rubric id → tag ids.
    ...typed(l, ['rubric_tags'], v => byId(v, ids)),
    subjects,
    next_steps: nextSteps(subjects),
  };
}

function page(r: Json): Json {
  const mine = isObject(r.learning);
  return {
    ok: true,
    ...pick(r, ['v', 'expires_at']),
    student: pick(r.student, ['enrollment_id', 'first_name']),
    course: course(r.course),
    classes: classes(r.classes),
    tags: byId(r.tags, t => ({ ...pick(t, ['label', 'code']), ...typed(t, ['i_can'], texts) })),
    rubrics: list(r.rubrics).map(rubric),
    assessments: list(r.assessments).map(a => assessment(a, mine)),
    ...(mine ? { show_my_learning: true, learning: learning(r.learning) } : {}),
  };
}

// session_token is the new session's token, or null when add-card joined the session sent. The database says
// which (new_session); the token itself it never had.
function verified(r: Json, token: string | null): Json {
  return {
    ok: true,
    session_token: r.new_session === true ? token : null,
    ...pick(r, ['expires_at', 'enrollment_id']),
    classes: classes(r.classes),
  };
}

// ── The routes ──────────────────────────────────────────────────────────────
// What card() can say about a code that will not open. A guessed code is
// not_found; so is a slip's code, a withdrawn student and a deleted class.
// card_stopped is a card that was replaced: the student is told to ask for
// their new one (Colin, Nov 10). It tells a guesser nothing: the code is
// dead and no name comes with it. card_locked is five wrong tries in a row
// or fifteen in 7 days. locked is the per-address limit. There is no
// everyone-is-busy stop on a card's routes (Colin, Nov 9); a slip's open
// keeps its own.
const CARD_ERRORS = ['not_found', 'card_stopped', 'closed', 'card_locked', 'card_expired', 'reprint', 'locked'];
const SESSION_ERRORS = ['signed_out', 'not_found', 'card_stopped', 'card_expired', 'closed'];

/* The card's identity check, for the start screen (p_add false) or for Add
   Another Card (p_add true). Which one is written into the route's
   statement, never taken from the request: sending a session token, or
   anything else, cannot turn a plain verify into an add. The parameters are
   the code's tag, the key id, the birthday, the student number, the typed
   password's tag, the session token's hash, the hashed address and the hash
   of the token handler.ts made for a new session. */
const verifyCard = (add: boolean) =>
  'select student_submit.verify_card($1::text, $2::text, $3::text, $4::text, $5::text, $6::text, $7::text, ' +
  `p_add => ${add ? 'true' : 'false'}, p_new_session_hash => $8::text) as r`;

function verifyTyped(body: Json, who: Identity | null, needsSession: boolean): Typed | null {
  const c = code(body);
  const s = session(body);
  if (!c || !who || s === undefined || (needsSession && !s)) return null;
  return { code: c, check: { who, session: s } };
}

export const CARD_ROUTES: Record<string, CardRoute> = {
  /* Code in; first name, class and which identity check out. Nothing opens
     yet. */
  card: {
    // The code's tag, the key id and the hashed address.
    sql: 'select student_submit.card($1::text, $2::text, $3::text) as r',
    typed: body => {
      const c = code(body);
      return c ? { code: c } : null;
    },
    errors: CARD_ERRORS,
    reply: r => ({
      ok: true,
      ...pick(r, ['kind']),
      student: person(r.student),
      course: klass(r.course),
      ...pick(r, ['check', 'also_password']),
    }),
  },

  /* The card's identity check from the start screen. The phone sends the
     code again with what the student typed. A match always starts a new
     session for the device and ends the one it sent, if that was live: on a
     shared Chromebook the last student is signed out (Colin, Nov 9: "start
     fresh"). A session ends at midnight where the class is, or on Done. */
  verify: {
    sql: verifyCard(false),
    typed: (body, who) => verifyTyped(body, who, false),
    errors: [...CARD_ERRORS, 'wrong_identity'],
    reply: verified,
    newSession: true,
  },

  /* Add Another Card: the same check, from a device that is signed in. The
     class joins the session sent, and session_token comes back null (keep
     using the one sent); if that session is no longer live, a new one starts. */
  'add-card': {
    sql: verifyCard(true),
    typed: (body, who) => verifyTyped(body, who, true),
    errors: [...CARD_ERRORS, 'wrong_identity'],
    reply: verified,
    newSession: true,
  },

  // The student's whole page for one class in the session. Returned grades only.
  page: {
    sql: 'select student_submit.page($1::text, $2::uuid, $3::text) as r',
    params: body => {
      const s = session(body);
      const e = uuid(body.enrollment_id);
      return s && e ? [s, e] : null;
    },
    errors: SESSION_ERRORS,
    reply: page,
  },

  // The pieces the student opened, for "Updated" and What Changed.
  seen: {
    sql: 'select student_submit.seen($1::text, $2::uuid, $3::uuid[], $4::text) as r',
    params: body => {
      const s = session(body);
      const e = uuid(body.enrollment_id);
      const ids: Param[] | null = Array.isArray(body.assessment_ids) ? body.assessment_ids.map(uuid) : null;
      if (!s || !e || !ids || ids.length > 500 || ids.includes(null)) return null;
      // A Postgres array as text: every entry was checked to be an id.
      return [s, e, '{' + ids.join(',') + '}'];
    },
    errors: SESSION_ERRORS,
    reply: r => ({ ok: true, ...pick(r, ['seen']) }),
  },

  // Done: ends the device's session, whatever the token was.
  done: {
    sql: 'select student_submit.done($1::text, $2::text) as r',
    params: body => {
      const s = session(body);
      return s ? [s] : null;
    },
    errors: [],
    reply: () => ({ ok: true }),
  },
};

/* What to ask the database for one request: the parameters before the
   hashed address, or why the database is not asked.
     'bad_request'  the request's shape is wrong;
     'not_a_card'   the code is not eight characters once tidied, so it is
                    no card's, with or without the key; a slip's is six;
     'no_key'       a card's code, and no key to make its tag with.
   For the three routes that take a code, this is the only place the code
   and the typed password are used, and tags are all that leave it. A typed
   password is tagged whatever it holds: one that is not the card's four
   digits matches nothing, and the database counts the wrong try. */
export async function cardParams(
  route: CardRoute,
  body: Json,
  who: Identity | null,
  key: CardKey | null,
): Promise<Param[] | 'bad_request' | 'not_a_card' | 'no_key'> {
  if (!route.typed) return (route.params && route.params(body)) || 'bad_request';
  const sent = route.typed(body, who);
  if (!sent) return 'bad_request';
  const c = tidy(sent.code);
  if (c.length !== CODE_LENGTH) return 'not_a_card';
  if (!key) return 'no_key';
  const tag = await key.codeTag(c);
  if (!sent.check) return [tag, key.id];
  const { who: typed, session: token } = sent.check;
  const password = typed.password === null ? null : await key.passwordTag(c, tidy(typed.password));
  return [tag, key.id, typed.birthday, typed.studentNumber, password, token];
}

/* What the phone is told. A good reply is copied by the route's list. A
   refusal is its code alone, with the tries left after a wrong answer. A
   code the route does not list is answered as not_found, so nothing the
   database adds later tells a real card from a guess. A reply that is
   neither is thrown, and the handler answers with a plain server error. */
export function cardReply(route: CardRoute, r: unknown, token: string | null = null): Json {
  if (isObject(r) && r.ok === true) return route.reply(r, token);
  const error = isObject(r) ? r.error : null;
  if (!isObject(r) || typeof error !== 'string') throw new TypeError('reply');
  if (!route.errors.includes(error)) return { ok: false, error: 'not_found' };
  if (error === 'wrong_identity' && typeof r.tries_left === 'number') {
    return { ok: false, error, tries_left: r.tries_left };
  }
  return { ok: false, error };
}
