// Brings one class back whole from a restored copy of the live database: every row under it, and its students
// (docs/restore.md). It changes nothing on the copy, and adds to the other in one transaction, or not at all. Nothing is
// written on this computer. It writes to the live database, so only on Colin's yes.
//   FROM=postgresql://…the copy TO=postgresql://…live node scripts/class-from-copy.mjs <class id>
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** Not brought: files to be deleted from storage. Who is signed in stays out as well, since no class is named there. */
const LEFT = ['file_to_remove'];

/** @param {{ from: string, to: string, id: string, psql?: string }} what */
export function bringClass({ from, to, id, psql = process.env.PSQL || 'psql' }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Not a class id.');
  const run = (url, sql) =>
    execFileSync(psql, [url, '-XqAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
      input: sql,
      encoding: 'utf8',
      maxBuffer: 2 ** 30,
    });
  const has = (url, sql) => run(url, `select exists (${sql})`).trim() === 't';

  if (!has(from, `select 1 from fv.class where id = '${id}'`)) throw new Error('The copy has no such class.');
  if (has(to, `select 1 from fv.class where id = '${id}'`)) throw new Error('The class is still there: nothing done.');
  const owner = run(from, `select teacher_id from fv.class_adult where class_id = '${id}' and role = 'owner'`).trim();
  if (!has(to, `select 1 from fv.teacher where id = '${owner}'`)) throw new Error('Its teacher has no account there.');

  // Each table with a class_id, and the three that say it another way. A person or device in another class may be there still.
  const wheres = new Map([
    ['class', `id = '${id}'`],
    ['person', `id in (select person_id from fv.student where class_id = '${id}')`],
    ['device', `id in (select device_id from fv.device_class where class_id = '${id}')`],
  ]);
  const columns = `select c.relname || ' ' || string_agg(quote_ident(a.attname), ',' order by a.attnum) from pg_class c join pg_attribute a on a.attrelid = c.oid
     where c.relnamespace = 'fv'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' group by c.relname order by 1`;
  let sql = "begin;\nset local lock_timeout = '5s';\nset local session_replication_role = replica;\n";
  for (const line of run(from, columns).trim().split('\n')) {
    const [table, names] = line.split(' ');
    const where = wheres.get(table) ?? (names.split(',').includes('class_id') ? `class_id = '${id}'` : '');
    if (!where || LEFT.includes(table)) continue;
    const rows = run(from, `copy (select ${names} from fv.${table} where ${where}) to stdout;`);
    if (!rows) continue;
    sql += `create temp table brought on commit drop as select ${names} from fv.${table} limit 0;
copy brought from stdin;\n${rows}\\.\ninsert into fv.${table} (${names}) overriding system value select * from brought on conflict do nothing;\ndrop table brought;\n`;
  }
  run(to, `${sql}commit;\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  bringClass({ from: process.env.FROM ?? '', to: process.env.TO ?? '', id: process.argv[2] ?? '' });
  console.log(
    'The class is back. If it had been deleted on the copy, put it back now (docs/restore.md), before 03:47 UTC.',
  );
}
