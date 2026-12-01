// Work Together on the student's page: groups students make with a code (docs/plans/audio-submissions-plan.md,
// "The teams seam"; the database side is migrations/2026120103_teams.sql).
//
//   {route: 'team', session, enrollment_id, assessment_id}
//        -> student_submit.team: the student's group on the piece. Reads only.
//   {route: 'team-start', session, enrollment_id, assessment_id}
//        -> student_submit.team_start: a new group with a new code, the student its first member.
//   {route: 'team-join', session, enrollment_id, assessment_id, code}
//        -> student_submit.team_join: join with a code (four letters; ten tries an hour per card).
//   {route: 'team-leave', session, enrollment_id, assessment_id}
//        -> student_submit.team_leave.
//   {route: 'team-remove', session, enrollment_id, assessment_id, member_id}
//        -> student_submit.team_remove: take someone else out of the group.
//   {route: 'team-again', session, enrollment_id, assessment_id}
//        -> student_submit.team_again: Same Group as Last Time.
// Each answers { ok: true, team } or { ok: false, error }: team is { state, code, members: [{ id, name, joined_at,
// started_it }], can_start, needs_ok, max, by_teacher, last: { members: [{ id, name }], from_title } | null }.
//
// The rules are quiz-routes.ts's: the session checked by the database first, and who the student is taken only from
// that; the statement named here, every value a parameter; the request's shape checked before the database is
// asked (a code is four of the letters the database uses, typed in any case, its spaces and dashes taken out); a
// reply rebuilt field by field from the lists in SENT (tests/student-submit-allow-list.test.js holds them to the
// SQL), so a key the database adds later is left behind until it is named here; a refusal passed on by its code,
// any other answered not_found; a log line with nothing about the student (handler.ts).
//
// Kept free of Deno and database imports, as handler.ts is.
import {
  CHANGE_ERRORS,
  bad,
  good,
  isObject,
  list,
  ok,
  pick,
  refusal,
  session,
  uuid,
  type SendAnswer,
} from './send-routes.ts';

type Json = Record<string, unknown>;
type Param = string | null;

/** The routes this file serves. handler.ts sends a request here when its route is one of them. */
export const TEAM_ROUTES: Record<string, true> = {
  team: true,
  'team-start': true,
  'team-join': true,
  'team-leave': true,
  'team-remove': true,
  'team-again': true,
};

/** A code's letters (no vowels, no I, O or L), as the database draws them. */
export const CODE_LETTERS = 'BCDFGHJKMNPQRSTVWXYZ';
/** The most members one answer passes on: more is a server error (a class is far smaller). */
export const MAX_MEMBERS = 200;

// The caller's hashed address is last, as every student_submit function takes it.
export const SQL = {
  team: 'select student_submit.team($1::text, $2::uuid, $3::uuid, $4::text) as r',
  start: 'select student_submit.team_start($1::text, $2::uuid, $3::uuid, $4::text) as r',
  join: 'select student_submit.team_join($1::text, $2::uuid, $3::uuid, $4::text, $5::text) as r',
  leave: 'select student_submit.team_leave($1::text, $2::uuid, $3::uuid, $4::text) as r',
  remove: 'select student_submit.team_remove($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text) as r',
  again: 'select student_submit.team_again($1::text, $2::uuid, $3::uuid, $4::text) as r',
};

/* The keys passed on, level by level: exactly the SQL's (tests/student-submit-allow-list.test.js). */
export const SENT = {
  team: ['state', 'code', 'can_start', 'needs_ok', 'max', 'by_teacher'],
  member: ['name', 'joined_at', 'started_it'],
  last: ['from_title'],
  lastMember: ['name'],
};

/** The refusals passed on by their code; anything else is not_found. */
export const TEAM_ERRORS = [
  ...CHANGE_ERRORS,
  'not_allowed',
  'wrong_code',
  'full',
  'too_many_tries',
  'already_in_group',
  'not_in_group',
  'no_last_group',
];

const STATES: Record<string, true> = { none: true, asking: true, ok: true, no: true };

/** What a student typed, as a code: capitals, spaces and dashes out; four of the letters, or null. */
export function code(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 20) return null;
  const c = v.toUpperCase().replace(/[\s-]/g, '');
  return c.length === 4 && [...c].every(ch => CODE_LETTERS.includes(ch)) ? c : null;
}

function members(v: unknown, keys: string[]): Json[] {
  const all = list(v);
  if (all.length > MAX_MEMBERS) throw new TypeError('members');
  return all.map(m => {
    const id = uuid(isObject(m) ? m.id : null);
    if (!id) throw new TypeError('member');
    return { id, ...pick(m, keys) };
  });
}

/** The team as the page reads it, rebuilt field by field. A shape the SQL never makes is a server error. */
export function team(v: unknown): Json {
  if (!isObject(v) || typeof v.state !== 'string' || !STATES[v.state]) throw new TypeError('team');
  if (v.code !== null && code(v.code) !== v.code) throw new TypeError('code');
  const out: Json = { ...pick(v, SENT.team), members: members(v.members, SENT.member), last: null };
  if (isObject(v.last)) {
    out.last = { ...pick(v.last, SENT.last), members: members(v.last.members, SENT.lastMember) };
  }
  return out;
}

export function makeTeamRoutes(opts: { db: { call: (sql: string, params: Param[]) => Promise<unknown> } }) {
  async function ask(sql: string, params: Param[]): Promise<SendAnswer> {
    const r = await opts.db.call(sql, params);
    if (!good(r)) return ok(refusal(r, TEAM_ERRORS));
    return ok({ ok: true, team: team(r.team) });
  }

  return async function run(route: string, body: Json, hash: string): Promise<SendAnswer> {
    const s = session(body);
    const e = uuid(body.enrollment_id);
    const a = uuid(body.assessment_id);
    if (!s || !e || !a) return bad();
    if (route === 'team') return ask(SQL.team, [s, e, a, hash]);
    if (route === 'team-start') return ask(SQL.start, [s, e, a, hash]);
    if (route === 'team-leave') return ask(SQL.leave, [s, e, a, hash]);
    if (route === 'team-again') return ask(SQL.again, [s, e, a, hash]);
    if (route === 'team-join') {
      const c = code(body.code);
      // A code that cannot be one is still a try: the database counts it and answers wrong_code.
      return ask(SQL.join, [s, e, a, c || 'BBBBX', hash]);
    }
    if (route === 'team-remove') {
      const m = uuid(body.member_id);
      if (!m) return bad();
      return ask(SQL.remove, [s, e, a, m, hash]);
    }
    return bad();
  };
}
