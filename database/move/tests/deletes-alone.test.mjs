// Who can see what: one thing deleted, with its class still there, takes its stored files with it, in today's store and the new one.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ask } from '../../throwaway.mjs';
import { begin, filesOf, forgetAll, full, goneFor, here, keep, stored, tablesWith, without } from './deleting.mjs';

let stop = () => {};
before(async () => {
  stop = await begin();
});
after(() => stop());

test('a bulletin, a handout, a quiz’s picture and work handed in, each deleted alone, take their files in both stores with them', async () => {
  const one = where =>
    ask(`select ${where} from fv.file f where f.class_id = '${full}' and f.gone_at is null and f.arrived_at is not null
      and f.kind = '${{ bulletin_id: 'page', handin_id: 'original' }[where] ?? 'picture'}' and ${where} is not null limit 1`);
  const [bulletin, handin, picture] = [await one('bulletin_id'), await one('handin_id'), await one('id')];
  const handout =
    await ask(`select id from fv.file where class_id = '${full}' and kind = 'handout' and gone_at is null and arrived_at is not null
      order by id desc limit 1`);
  const file = await ask(`select id from public.bulletin_file where bulletin_id = '${bulletin}' limit 1`);
  const [before_, work] = [await stored(), await filesOf(`s.id = '${handin}'`, `h.id = '${handin}'`)];
  const pages = (
    await ask(
      `select string_agg(id::text, ' ') from fv.file where bulletin_id = '${bulletin}' or part_of = '${handout}'`,
    )
  ).split(' ');
  // What a student recorded is theirs to hand in again, on both sides, until the work, the student or the class goes.
  const recorded = (await ask(`select id from fv.recording_part where class_id = '${full}'`))
    .split('\n')
    .filter(Boolean);
  const files = [
    ...work.filter(each => !recorded.some(id => each.includes(id))),
    ...before_.filter(each => [bulletin, file, handout, picture, ...pages].some(id => each.includes(id))),
  ];
  for (const bucket of ['bulletin-files', 'handout-files', 'quiz-pictures', 'work-originals', 'work'])
    assert.ok(
      files.some(each => each.startsWith(`${bucket}/`)),
      bucket,
    );
  for (const [thing, id] of [
    ['bulletin', bulletin],
    ['file', handout],
    ['file', picture],
    ['handin', handin],
  ]) {
    await here(thing, id, false);
    await keep();
    await goneFor(thing, id, 2);
  }
  await ask('call fv.clear_out()');
  await keep(true);
  await forgetAll();
  assert.equal(await tablesWith(bulletin, handout, picture), '');
  // That they were asked for it again is about the work, not what was handed in, and says only which it was.
  assert.match(await tablesWith(handin), /^(revision_request)?$/);
  assert.deepEqual(await stored(), without(before_, files));
});
