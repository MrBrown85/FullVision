/*
 * The two edge-function logins, fv_student_submit and fv_teacher_cards, as
 * live has them, for the student route tests (tests/db/student-routes.mjs).
 *
 * The rebuilt database has neither login: the baseline prints grants to
 * anon, authenticated, service_role and public only (scripts/db-baseline.sql),
 * and 2026112402 made the logins on live by hand-written migrations. So the
 * logins' rights are read from the migrations themselves, in the order they
 * were applied, as live saw them:
 *
 *   - 2026112402 makes both logins, grants USAGE on student_submit and runs a
 *     loop that grants EXECUTE on every function then bearing one of its
 *     listed names. That loop is replayed against the functions that existed
 *     when it ran (each create and drop in the migrations up to it), never
 *     against today's: a function made later under a listed name, such as
 *     Write Your Work's eight-argument revision_start (2026112702), got no
 *     grant from it on live and gets none here.
 *   - Every later `grant execute on function ... to <login>`, `revoke ... from
 *     <login>`, and loop that grants `%s` over a listed array, in order.
 *   - `drop function <sig>` takes every login's grant on it with it, as DROP
 *     does; a function made again under the same signature starts with none.
 *   - A grant made before the login exists does nothing (each sits in an
 *     `if exists (select 1 from pg_roles ...)` block).
 *
 * loginGrantsSql() gives the SQL that makes the logins and applies what is
 * left, on the functions the rebuilt database has (a grant on a function
 * that is gone, as the slips' are, is skipped and counted).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const LOGINS = ['fv_student_submit', 'fv_teacher_cards'];
const FIRST = '2026112402_edge_function_logins.sql';

/* Applied order: the date and its two-digit number; a file with a date alone first that day. */
const order = f => f.split('_')[0].padEnd(10, '0') + f;
export function migrationFiles(dir) {
  return readdirSync(dir)
    .filter(f => /^\d{8}(\d{2})?_.*\.sql$/.test(f))
    .sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
}

const strip = sql => sql.replace(/--[^\n]*/g, '');
const ALIAS = {
  int: 'integer',
  int4: 'integer',
  int8: 'bigint',
  int2: 'smallint',
  bool: 'boolean',
  timestamptz: 'timestamp with time zone',
  varchar: 'character varying',
  float8: 'double precision',
};

/* One argument list, as written in a migration, to its identity types: names, defaults and OUT arguments gone. */
function argTypes(args) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of args + ',') {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      let t = cur
        .trim()
        .replace(/\s+default\s+[\s\S]*$/i, '')
        .replace(/\s*=\s*[\s\S]*$/, '')
        .replace(/\s+/g, ' ')
        .toLowerCase();
      cur = '';
      if (!t) continue;
      const mode = /^(in|out|inout|variadic) /.exec(t);
      if (mode) t = t.slice(mode[0].length);
      if (mode && mode[1] === 'out') continue;
      if (/^(p_|_)\w* /.test(t)) t = t.slice(t.indexOf(' ') + 1);
      t = t.replace(/^public\./, '').replace(/ \[\]/, '[]');
      out.push(ALIAS[t] || t);
    } else cur += ch;
  }
  return out;
}

/* From `at` in text: `schema.name(args)`, its signature and where it ends, or null. */
function sigAt(text, at) {
  const m = /^\s*([a-z_]+\.[a-z_0-9]+)\s*\(/i.exec(text.slice(at));
  if (!m) return null;
  let i = at + m[0].length;
  let depth = 1;
  const from = i;
  while (i < text.length && depth) {
    if (text[i] === '(') depth++;
    if (text[i] === ')') depth--;
    i++;
  }
  return { sig: `${m[1].toLowerCase()}(${argTypes(text.slice(from, i - 1)).join(',')})`, end: i };
}

/* A comma-separated list of signatures starting at `at`, as GRANT, REVOKE and DROP take them. */
function sigList(text, at) {
  const sigs = [];
  let i = at;
  for (;;) {
    const s = sigAt(text, i);
    if (!s) break;
    sigs.push(s.sig);
    i = s.end;
    const comma = /^\s*,/.exec(text.slice(i));
    if (!comma) break;
    i += comma[0].length;
  }
  return { sigs, end: i };
}

const grantees = text => (text.match(/\b(fv_student_submit|fv_teacher_cards)\b/g) || []).filter(Boolean);

/* Every event in one migration that changes a login's rights or a function's existence, in order. */
function events(file, sql) {
  const out = [];
  const at = (re, fn) => {
    for (const m of sql.matchAll(re)) fn(m);
  };
  at(/\bcreate\s+role\s+(fv_student_submit|fv_teacher_cards)\b/gi, m =>
    out.push({ pos: m.index, kind: 'role', login: m[1] }),
  );
  at(/\bcreate\s+(?:or\s+replace\s+)?function\s+/gi, m => {
    const s = sigAt(sql, m.index + m[0].length);
    if (s) out.push({ pos: m.index, kind: 'create', sigs: [s.sig] });
  });
  at(/\bdrop\s+function\s+(?:if\s+exists\s+)?/gi, m => {
    const l = sigList(sql, m.index + m[0].length);
    if (l.sigs.length) out.push({ pos: m.index, kind: 'drop', sigs: l.sigs });
  });
  at(/\b(grant)\s+execute\s+on\s+(?:function|routine)\s+/gi, m => {
    const l = sigList(sql, m.index + m[0].length);
    const to = /^\s*to\s+([^;']*)/i.exec(sql.slice(l.end));
    if (l.sigs.length && to) out.push({ pos: m.index, kind: 'grant', sigs: l.sigs, logins: grantees(to[1]) });
  });
  at(/\brevoke\s+(?:all|execute)(?:\s+privileges)?\s+on\s+(?:function|routine)\s+/gi, m => {
    const l = sigList(sql, m.index + m[0].length);
    const from = /^\s*from\s+([^;']*)/i.exec(sql.slice(l.end));
    if (l.sigs.length && from) out.push({ pos: m.index, kind: 'revoke', sigs: l.sigs, logins: grantees(from[1]) });
  });
  // A loop over a listed array whose body grants `%s` to a login (2026120102, 2026120108).
  at(
    /\b(?:for\s+_f\s+in\s+select\s+unnest\s*\(\s*array\s*\[|foreach\s+_f\s+in\s+array\s+array\s*\[)((?:\s*'[^']*'\s*,?)*)\]\s*\)?\s*loop([\s\S]*?)\bend\s+loop/gi,
    m => {
      const logins = [...m[2].matchAll(/grant\s+execute\s+on\s+function\s+%s\s+to\s+([\w\s,]+?)'/gi)].flatMap(t =>
        grantees(t[1]),
      );
      if (!logins.length) return;
      const sigs = [...m[1].matchAll(/'([^']+)'/g)].map(x => sigAt(x[1], 0)?.sig).filter(Boolean);
      out.push({ pos: m.index, kind: 'grant', sigs, logins });
    },
  );
  // 2026112402: a loop over the functions bearing each listed name, as they were then.
  if (file === FIRST) {
    for (const [arr, login] of [
      ['_student', 'fv_student_submit'],
      ['_teacher', 'fv_teacher_cards'],
    ]) {
      const list = new RegExp(`${arr}\\s+text\\[\\]\\s*:=\\s*array\\[([\\s\\S]*?)\\]`).exec(sql);
      const names = [...list[1].matchAll(/'(\w+)'/g)].map(x => `student_submit.${x[1]}`);
      out.push({ pos: list.index + sql.length, kind: 'by-name', names, logins: [login] });
    }
  }
  return out.sort((a, b) => a.pos - b.pos);
}

/* Each login's signatures, replayed from the migrations in dir. */
export function loginGrants(dir) {
  const exists = new Set();
  const made = new Set();
  const has = Object.fromEntries(LOGINS.map(l => [l, new Set()]));
  for (const file of migrationFiles(dir)) {
    const sql = strip(readFileSync(join(dir, file), 'utf-8'));
    for (const e of events(file, sql)) {
      if (e.kind === 'role') made.add(e.login);
      else if (e.kind === 'create') e.sigs.forEach(s => exists.add(s));
      else if (e.kind === 'drop')
        for (const s of e.sigs) {
          exists.delete(s);
          for (const l of LOGINS) has[l].delete(s);
        }
      else if (e.kind === 'by-name') {
        for (const name of e.names) {
          const now = [...exists].filter(s => s.startsWith(name + '('));
          if (now.length !== 1)
            throw new Error(`${FIRST}: ${name} had ${now.length} forms when it ran, by the migrations before it`);
          for (const l of e.logins) if (made.has(l)) has[l].add(now[0]);
        }
      } else
        for (const l of e.logins.filter(x => made.has(x)))
          for (const s of e.sigs) e.kind === 'grant' ? has[l].add(s) : has[l].delete(s);
    }
  }
  return { made: [...made], has };
}

const lit = s => `'${String(s).replace(/'/g, "''")}'`;

/* The SQL that makes the logins on the rebuilt database and gives them what the migrations gave them. It ends by
   answering, as jsonb, each login's granted signatures and those skipped as no longer there. */
export function loginGrantsSql(dir) {
  const { made, has } = loginGrants(dir);
  const sql = [];
  // As 2026112402 makes them; no password (the test connects as postgres and SETs ROLE, or by trust).
  sql.push(`do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        create role fv_student_submit with login nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 20;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'fv_teacher_cards') then
        create role fv_teacher_cards with login nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 10;
    end if;
end $$;`);
  sql.push(`grant usage on schema student_submit to ${made.join(', ')};`);
  const rows = LOGINS.flatMap(l => [...has[l]].sort().map(s => `(${lit(l)}, ${lit(s)})`));
  sql.push(`create temporary table login_grant (login text, sig text);
insert into login_grant values ${rows.join(',\n  ')};
do $$
declare r record;
begin
    for r in select * from login_grant where to_regprocedure(sig) is not null loop
        execute format('grant execute on function %s to %I', to_regprocedure(r.sig), r.login);
    end loop;
end $$;
select jsonb_build_object(
    'granted', (select jsonb_object_agg(login, n) from (select login, count(*) n from login_grant
                 where to_regprocedure(sig) is not null group by login) x),
    'gone', (select coalesce(jsonb_agg(sig order by sig), '[]') from login_grant where to_regprocedure(sig) is null))::text;`);
  return sql.join('\n');
}
