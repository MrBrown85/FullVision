// Saves: a class deleted for good comes back whole from a copy of the database (scripts/class-from-copy.mjs, docs/restore.md),
// every row as it was, and its teacher can mark in it again. Another teacher's class is not touched.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { bringClass } from '../../scripts/class-from-copy.mjs';
import { ask, program, url } from '../throwaway.mjs';
import { server } from './server.mjs';
import { change, deviceFor, fields, level, makeWorld, stored } from './world.mjs';

let stop = () => {};
before(() => {
  stop = server.start();
});
after(() => stop());

/** Every table's rows as one hash, but for what says who asked last and which files are to go from storage. */
const everything = () =>
  ask(`select c.relname, md5(query_to_xml(format('select t::text as r from fv.%I t order by t::text collate "C"', c.relname), true, false, '')::text)
    from pg_class c where c.relnamespace = 'fv'::regnamespace and c.relkind = 'r' and c.relname <> 'file_to_remove' order by 1`);

test('a class deleted for good comes back whole from a copy, and can be marked in', async () => {
  const { mine, theirs } = await makeWorld();
  const laptop = deviceFor(mine.owner, mine);
  await laptop.send([change([level(mine, mine.ada, 3)])]);
  await deviceFor(theirs.owner, theirs).send([change([level(theirs, theirs.ada, 2)])]);
  await ask('create database copy template fullvision');
  const was = await everything();
  await ask(`update fv.class set gone_at = now() - interval '31 days' where id = '${mine.id}'`);
  await ask('call fv.clear_out()');
  assert.notEqual(await everything(), was);

  const back = { from: url.replace(/fullvision$/, 'copy'), to: url, psql: program('psql') };
  bringClass({ ...back, id: mine.id });
  assert.equal(await everything(), was);
  await laptop.send([change([level(mine, mine.ben, 4)]), change(fields('class', mine.id, { name: 'Science 9' }))]);
  assert.deepEqual(await stored(mine, mine.ben, 'level'), { level: 4, sign: 0 });
  assert.throws(() => bringClass({ ...back, id: theirs.id }), /still there/);
});
