/**
 * Work Together through the student-submit edge function (supabase/functions/student-submit/team-routes.ts; the
 * database side is migrations/2026120103_teams.sql), with a stand-in database.
 *
 * - Each route's one statement and its parameters, the hashed address in its place.
 * - A request of the wrong shape is refused before the database is asked; a code is cleaned the way the page
 *   cleans it, and one that cannot be a code still reaches the database as a try.
 * - A reply is rebuilt from the SQL's keys: a key the database adds at any level never reaches the phone.
 * - The lists the route copies are exactly the keys the SQL builds.
 * - A refusal is passed on by its code; any other is not_found.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeHandler as makeRealHandler } from '../supabase/functions/student-submit/handler.ts';
import { tokensAtTheDatabase } from './helpers/session-hash.js';
import { SENT, SQL, TEAM_ERRORS, TEAM_ROUTES, code } from '../supabase/functions/student-submit/team-routes.ts';

const makeHandler = tokensAtTheDatabase(makeRealHandler);
const URL_ = 'https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1';
const PHONE = 's'.repeat(64);
const ME = 'e1e1e1e1-0000-4000-8000-000000000001';
const JORDAN = 'e2e2e2e2-0000-4000-8000-000000000002';
const PIECE = 'a1a1a1a1-0000-4000-8000-000000000001';
const AT = '2026-12-01T09:41:00.000000+00:00';

function setup(answer) {
  const calls = [];
  const handle = makeHandler({
    region: 'ca-central-1',
    ipKey: 'k',
    db: {
      check: async () => ({}),
      submit: async () => ({}),
      call: async (sql, params) => {
        calls.push([sql, params]);
        if (!Object.values(SQL).includes(sql)) throw new Error('unknown statement');
        return answer(params, sql);
      },
    },
    store: null,
    log: () => {},
  });
  const send = async body => {
    const res = await handle(
      new Request(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, body: await res.json() };
  };
  return { send, calls };
}

const TEAM = {
  state: 'asking',
  code: 'KTVM',
  members: [
    { id: ME, name: 'Cece Adeyemi', joined_at: AT, started_it: true },
    { id: JORDAN, name: 'Jordan Kim', joined_at: AT, started_it: false },
  ],
  can_start: false,
  needs_ok: true,
  max: 4,
  by_teacher: false,
  last: null,
};
const body = (route, extra) => ({ route, session: PHONE, enrollment_id: ME, assessment_id: PIECE, ...extra });

describe('the routes', () => {
  it('are the six, each with one statement typed as the SQL takes it', () => {
    expect(Object.keys(TEAM_ROUTES).sort()).toEqual([
      'team',
      'team-again',
      'team-join',
      'team-leave',
      'team-remove',
      'team-start',
    ]);
    expect(SQL.join).toBe('select student_submit.team_join($1::text, $2::uuid, $3::uuid, $4::text, $5::text) as r');
    expect(SQL.remove).toBe('select student_submit.team_remove($1::text, $2::uuid, $3::uuid, $4::uuid, $5::text) as r');
  });

  it('asks each statement with the ids, the code or member, and the hashed address last', async () => {
    const { send, calls } = setup(() => ({ ok: true, team: TEAM }));
    for (const r of ['team', 'team-start', 'team-leave', 'team-again']) expect((await send(body(r))).status).toBe(200);
    await send(body('team-join', { code: 'k-t v m' }));
    await send(body('team-remove', { member_id: JORDAN.toUpperCase() }));
    const sent = calls.map(([sql, p]) => [sql.split('(')[0].split('.')[1], p.slice(1, -1)]);
    expect(sent).toEqual([
      ['team', [ME, PIECE]],
      ['team_start', [ME, PIECE]],
      ['team_leave', [ME, PIECE]],
      ['team_again', [ME, PIECE]],
      ['team_join', [ME, PIECE, 'KTVM']],
      ['team_remove', [ME, PIECE, JORDAN]],
    ]);
    calls.forEach(([, p]) => expect(p[p.length - 1]).toMatch(/^[0-9a-f]{64}$/));
  });

  it('refuses a request of the wrong shape before the database is asked', async () => {
    const { send, calls } = setup(() => ({ ok: true, team: TEAM }));
    for (const b of [
      body('team', { assessment_id: 'nope' }),
      body('team', { enrollment_id: null }),
      { route: 'team', enrollment_id: ME, assessment_id: PIECE },
      body('team-remove', { member_id: 'x' }),
    ]) {
      expect((await send(b)).status).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it('a code that cannot be one is still a try the database counts', async () => {
    const { send, calls } = setup(() => ({ ok: false, error: 'wrong_code' }));
    const r = await send(body('team-join', { code: 'AEIO' }));
    expect(r.body).toEqual({ ok: false, error: 'wrong_code' });
    expect(calls).toHaveLength(1);
    expect(calls[0][1][3]).not.toMatch(/^[BCDFGHJKMNPQRSTVWXYZ]{4}$/);
  });

  it('cleans a code as the page does', () => {
    expect(code(' ktvm ')).toBe('KTVM');
    expect(code('KT-VM')).toBe('KTVM');
    expect(code('KTVO')).toBe(null);
    expect(code('KTVMB')).toBe(null);
    expect(code(42)).toBe(null);
  });
});

describe('the reply', () => {
  it('is rebuilt from the SQL keys: anything else the database adds never reaches the phone', async () => {
    const extra = {
      ...TEAM,
      secret: 1,
      members: TEAM.members.map(m => ({ ...m, date_of_birth: '2012-05-15' })),
      last: {
        from_title: 'Light Refraction Lab',
        team_id: 'x',
        members: [{ id: JORDAN, name: 'Jordan Kim', email: 'x' }],
      },
    };
    const { send } = setup(() => ({ ok: true, team: extra, also: 'x' }));
    const r = await send(body('team'));
    expect(r.body).toEqual({
      ok: true,
      team: {
        ...TEAM,
        last: { from_title: 'Light Refraction Lab', members: [{ id: JORDAN, name: 'Jordan Kim' }] },
      },
    });
  });

  it('a shape the SQL never makes is a server error', async () => {
    for (const bad of [
      { ...TEAM, state: 'maybe' },
      { ...TEAM, code: 'kt' },
      { ...TEAM, members: [{ name: 'x' }] },
    ]) {
      const { send } = setup(() => ({ ok: true, team: bad }));
      expect((await send(body('team'))).status).toBe(500);
    }
  });

  it('passes on each refusal by its code, any other as not_found', async () => {
    for (const e of TEAM_ERRORS) {
      const { send } = setup(() => ({ ok: false, error: e }));
      expect((await send(body('team-join', { code: 'KTVM' }))).body).toEqual({ ok: false, error: e });
    }
    const { send } = setup(() => ({ ok: false, error: 'something_inside' }));
    expect((await send(body('team-start'))).body).toEqual({ ok: false, error: 'not_found' });
  });
});

describe('the lists the route copies are the keys the SQL builds', () => {
  const FILE = readFileSync(new URL('../migrations/2026120103_teams.sql', import.meta.url), 'utf8');
  const fn = name => {
    const at = FILE.indexOf('create or replace function ' + name + '(');
    expect(at, name).toBeGreaterThan(-1);
    const open = FILE.indexOf('$function$', at);
    return FILE.slice(open, FILE.indexOf('$function$;', open)).replace(/--.*$/gm, '');
  };
  const keys = text => [...text.matchAll(/jsonb_build_object\(([^]*?)\)(?=[,;\s)])/g)];
  const named = (text, first) => {
    const at = text.indexOf("jsonb_build_object('" + first + "'");
    expect(at, first).toBeGreaterThan(-1);
    return [...text.slice(at).matchAll(/'([a-z_]+)',/g)].map(m => m[1]);
  };

  it('a member: id, then the keys SENT.member names', () => {
    const t = fn('student_submit._team_members');
    expect(named(t, 'id').slice(0, 4)).toEqual(['id', ...SENT.member]);
    expect(keys).toBeTruthy();
  });

  it('the team: the keys SENT.team names, with members and last', () => {
    const t = fn('student_submit._team_state');
    const at = t.indexOf("'state', _state");
    const list = [...t.slice(at, t.indexOf('end;', at)).matchAll(/(?<![>])'([a-z_]+)',\s/g)].map(m => m[1]);
    expect([...new Set(list)].filter(k => k !== 'from_title' && k !== 'none').sort()).toEqual(
      [...SENT.team, 'members', 'last'].sort(),
    );
    expect(t).toContain("jsonb_build_object('members', _last->'members', 'from_title', _last->'from_title')");
    expect(SENT.last).toEqual(['from_title']);
  });

  it("last's members: id and the keys SENT.lastMember names", () => {
    const t = fn('student_submit._team_last');
    expect(t).toContain("jsonb_build_object('id', o.enrollment_id, 'name', _team_name(o.enrollment_id))");
    expect(SENT.lastMember).toEqual(['name']);
  });
});
