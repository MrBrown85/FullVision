/**
 * Every new migration follows the house rules in docs/migrations.md ("Ready to apply means").
 *
 * Dec 10 2026: a reviewer found, by reading, an emergency undo that dropped a trigger with no lock timeout (it could
 * block every read), and the same fault in a merged undo file. A rule that lives only in a document gets missed, so
 * what can be read reliably from the text is checked here. Migrations numbered 2026121004 or later are checked;
 * older files are history.
 *
 * Still a reviewer's job (cannot be checked from text without guessing): that the fingerprints come from live
 * (item 1), that the guard compares the right bodies, that nothing depends on the server (item 4), that the undo is
 * proven to leave the catalog as it was (item 6), pre-check counts being run on live (item 7), the concurrency test
 * (item 8), what the app already sends (item 9), and that the comments are true and readable (item 10).
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const FIRST_CHECKED = 2026121004;
const DOC = 'docs/migrations.md';

const root = new URL('../', import.meta.url);
const read = rel => readFileSync(new URL(rel, root), 'utf-8');
const dirOf = rel => (existsSync(new URL(rel, root)) ? readdirSync(new URL(rel, root)) : []);

/** Undo files known to break rule 6. Each entry expires: the test fails once the file is fixed. */
const KNOWN_UNDO_EXCEPTIONS = new Set([]);

const noComments = sql => sql.replace(/--[^\n]*/g, '');
/** Comments gone and dollar-quoted bodies blanked, so only top-level statements remain. */
const topLevel = sql => noComments(sql).replace(/\$([a-z_]*)\$[\s\S]*?\$\1\$/gi, '$$$$');

/** Each rule returns a list of problems (empty when it holds). */
const rules = {
  header(sql) {
    const lines = sql.split('\n');
    let n = 0;
    while (n < lines.length && lines[n].startsWith('--')) n++;
    const head = lines.slice(0, n).join('\n');
    const out = [];
    if (n < 5 || !/what broke/i.test(head))
      out.push(
        `Rule 1 (${DOC}, items 7 and 10): the file must open with a comment block of at least five lines that has a "What broke" part. Say what broke and why at the top.`,
      );
    if (!/existing rows?/i.test(head))
      out.push(
        `Rule 1 (${DOC}, items 7 and 10): the header must say whether the file changes existing rows. Add a line starting "What it does to existing rows".`,
      );
    return out;
  },
  transaction(sql) {
    const s = topLevel(sql);
    const out = [];
    const begin = s.search(/^\s*begin\s*;/im);
    const commit = s.search(/^\s*commit\s*;/im);
    const lock = s.search(/set\s+local\s+lock_timeout/i);
    if (begin < 0 || commit < begin)
      out.push(`Rule 2 (${DOC}, item 2): the file must run in one transaction. Wrap it in begin; ... commit;.`);
    const locking = s.search(
      /^\s*(create|alter|drop|lock|insert|update|delete|grant|revoke|truncate|comment\s+on)\b/im,
    );
    if (lock < 0 || lock < begin || (locking >= 0 && lock > locking))
      out.push(
        `Rule 2 (${DOC}, item 2): set a lock timeout inside the transaction before the first statement that takes a lock. Add set local lock_timeout = '5s'; right after begin;.`,
      );
    return out;
  },
  ascii(sql) {
    const out = [];
    if (/\\u/.test(sql))
      out.push(
        `Rule 3 (${DOC}, item 5): no backslash-u escape, because Supabase's tool rewrites it. Use chr() or the eight-digit capital-U form.`,
      );
    if (/[^\x00-\x7F]/.test(sql))
      out.push(
        `Rule 3 (${DOC}, item 5): the file must be plain ASCII. Replace each non-ASCII character with plain text or chr().`,
      );
    return out;
  },
  guard(sql) {
    const s = noComments(sql);
    const change = s.search(/create\s+or\s+replace\s+function\s+public\.|drop\s+function/i);
    if (change < 0) return [];
    const guard = s.search(/md5\s*\(\s*pg_get_functiondef\s*\(/i);
    if (guard < 0 || guard > change)
      return [
        `Rule 4 (${DOC}, items 1 and 2): a function it replaces or drops needs a guard first. Add a do block, before the change, that compares md5(pg_get_functiondef(...)) with the expected body and raises if it differs.`,
      ];
    return [];
  },
  undo(sql) {
    const s = topLevel(sql);
    const risky = s.search(/\b(drop\s+trigger|alter\s+table|drop\s+table)\b/i);
    if (risky < 0) return [];
    const lock = s.search(/set\s+local\s+lock_timeout/i);
    if (lock < 0 || lock > risky)
      return [
        `Rule 6 (${DOC}, item 6): an undo must set a lock timeout before any drop trigger, alter table or drop table, or it can block every read. Add set local lock_timeout = '5s'; right after begin;.`,
      ];
    return [];
  },
};

/** Companion files are found by what they say, since their names are not regular. */
function companions(file, list, readFile) {
  const num = file.slice(0, 10);
  const mentions = text => text.includes(file) || text.includes(num);
  const local = 'migrations/local-test/';
  const undo = list(local)
    .filter(f => /undo[^/]*\.sql$/i.test(f))
    .filter(f => mentions(readFile(local + f)));
  const sections = list(local + 'sections/')
    .filter(f => f.endsWith('.md'))
    .filter(f => mentions(readFile(local + 'sections/' + f)));
  return { undo: undo.map(f => local + f), sections };
}

function companionProblems(c) {
  const out = [];
  if (!c.undo.length)
    out.push(
      `Rule 5 (${DOC}, item 6): no undo file found. Add migrations/local-test/<name>-undo.sql whose first lines say "Undo of ../<this migration's file name>".`,
    );
  if (!c.sections.length)
    out.push(
      `Rule 5 (${DOC}, "Ready to apply means"): no section file found. Add migrations/local-test/sections/<date>-<name>.md that names the migration number.`,
    );
  return out;
}

const checked = dirOf('migrations/')
  .filter(f => /^\d{10}_.*\.sql$/.test(f) && Number(f.slice(0, 10)) >= FIRST_CHECKED)
  .sort();

describe('migrations from 2026121004 on follow docs/migrations.md', () => {
  it('finds the migrations to check', () => {
    expect(checked).toContain('2026121004_grade_audit_by_trigger.sql');
  });

  for (const file of checked) {
    describe(file, () => {
      const sql = read('migrations/' + file);
      for (const name of ['header', 'transaction', 'ascii', 'guard']) {
        it(`rule: ${name}`, () => {
          const p = rules[name](sql).map(m => `${file}: ${m}`);
          expect(p, p.join('\n')).toEqual([]);
        });
      }
      const c = companions(file, dirOf, read);
      it('rule: companion files', () => {
        const p = companionProblems(c).map(m => `${file}: ${m}`);
        expect(p, p.join('\n')).toEqual([]);
      });
      for (const u of c.undo) {
        it(`rule: undo ${u}`, () => {
          const p = rules.undo(read(u)).map(m => `${u}: ${m}`);
          if (KNOWN_UNDO_EXCEPTIONS.has(u))
            expect(
              p.length,
              `${u} now sets its lock timeout. Remove it from KNOWN_UNDO_EXCEPTIONS in tests/migration-rules.test.js.`,
            ).toBeGreaterThan(0);
          else expect(p, p.join('\n')).toEqual([]);
        });
      }
    });
  }

  it('lists no exception for a file that is not an undo of a checked migration', () => {
    const live = new Set(checked.flatMap(f => companions(f, dirOf, read).undo));
    for (const u of KNOWN_UNDO_EXCEPTIONS)
      expect(live.has(u), `${u} is not an undo of a checked migration. Remove it from KNOWN_UNDO_EXCEPTIONS.`).toBe(
        true,
      );
  });
});

describe('the rules, on fixtures', () => {
  const good = `-- 0000000000_x.sql: a thing (2026-12-10).
--
-- What broke: something, because of a reason.
-- What it does to existing rows: nothing.
-- More text.
begin;

set local lock_timeout = '5s';

do $g$
begin
    if md5(pg_get_functiondef('public.f()'::regprocedure)) <> 'x' then raise exception 'changed'; end if;
end
$g$;

create or replace function public.f() returns int language sql as $f$ select 1 $f$;
commit;
`;
  const lockLine = "set local lock_timeout = '5s';\n";
  const all = sql => ['header', 'transaction', 'ascii', 'guard'].flatMap(n => rules[n](sql));

  it('passes a good file', () => expect(all(good)).toEqual([]));

  it('rule 1 fires on a missing header, "What broke" or existing-rows line', () => {
    expect(rules.header('begin;\ncommit;\n')[0]).toMatch(/Rule 1/);
    expect(rules.header(good.replace(/existing rows/g, 'things'))[0]).toMatch(/existing rows/);
    expect(rules.header(good.replace(/What broke/g, 'Why'))[0]).toMatch(/What broke/);
  });

  it('rule 2 fires on no transaction, no lock timeout, or one set too late', () => {
    expect(rules.transaction(good.replace('begin;\n', ''))[0]).toMatch(/one transaction/);
    expect(rules.transaction(good.replace(lockLine, ''))[0]).toMatch(/lock timeout/);
    const late = good.replace(lockLine, '').replace('commit;', `alter table t add c int;\n${lockLine}commit;`);
    expect(rules.transaction(late).join()).toMatch(/lock timeout/);
  });

  it('rule 2 ignores statement words inside comments and function bodies', () => {
    const s = good.replace('begin;', '-- drop everything\nbegin;').replace('select 1', 'insert into t values (1)');
    expect(rules.transaction(s)).toEqual([]);
  });

  it('rule 3 fires on a backslash-u and on non-ASCII, and passes the capital-U form', () => {
    expect(rules.ascii("select '\\u00e9';")[0]).toMatch(/backslash-u/);
    expect(rules.ascii('-- caf\u00e9')[0]).toMatch(/ASCII/);
    expect(rules.ascii("select E'\\U0001F600';")).toEqual([]);
  });

  it('rule 4 fires on a replace or drop with no guard, or a guard after the change', () => {
    expect(rules.guard('begin;\ndrop function public.f();\ncommit;')[0]).toMatch(/Rule 4/);
    expect(rules.guard(good.replace('md5(pg_get_functiondef', 'md6(x'))[0]).toMatch(/Rule 4/);
    const after = good
      .replace(/do \$g\$[\s\S]*?\$g\$;/, '')
      .replace('commit;', "select md5(pg_get_functiondef('public.f()'::regprocedure));\ncommit;");
    expect(rules.guard(after)[0]).toMatch(/Rule 4/);
    expect(rules.guard('begin; create table t(a int); commit;')).toEqual([]);
  });

  it('rule 5 fires when a companion is missing and passes when both are found', () => {
    expect(companionProblems({ undo: [], sections: [] })).toHaveLength(2);
    expect(companionProblems({ undo: ['u'], sections: [] })[0]).toMatch(/section/);
    expect(companionProblems({ undo: ['u'], sections: ['s'] })).toEqual([]);
  });

  it('rule 5 finds companions by the migration they name', () => {
    const files = {
      'migrations/local-test/': ['a-undo.sql', 'b-undo.sql', 'c.sql'],
      'migrations/local-test/sections/': ['s.md', 't.md'],
    };
    const texts = {
      'migrations/local-test/a-undo.sql': 'Undo of ../2026121004_x.sql',
      'migrations/local-test/b-undo.sql': 'Undo of ../2026121009_y.sql',
      'migrations/local-test/sections/s.md': 'proves 2026121004',
      'migrations/local-test/sections/t.md': 'proves 2026121009',
    };
    const c = companions(
      '2026121004_x.sql',
      d => files[d] || [],
      p => texts[p],
    );
    expect(c).toEqual({ undo: ['migrations/local-test/a-undo.sql'], sections: ['s.md'] });
  });

  it('rule 6 fires on a drop trigger with no lock timeout, or one after it', () => {
    const u = `begin;\n${lockLine}drop trigger t on public.s;\ncommit;`;
    expect(rules.undo(u)).toEqual([]);
    expect(rules.undo(u.replace(lockLine, ''))[0]).toMatch(/Rule 6/);
    expect(rules.undo(`begin;\nalter table t add c int;\n${lockLine}commit;`)[0]).toMatch(/Rule 6/);
    expect(rules.undo('begin;\ncommit;')).toEqual([]);
  });

  it('rule 6 ignores a fast-stop line that sits in a comment', () => {
    expect(rules.undo(`-- Fast stop: drop trigger x on y;\nbegin;\n${lockLine}commit;`)).toEqual([]);
  });
});
