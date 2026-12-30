// The clock is stopped. An old photo waits for its file, and shows to nobody until it comes; work that arrives in several goes
// lands whole; and what is deleted, on either side, is not undone.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { ask, askAs, quoted } from '../../throwaway.mjs';
import { begin, classes, full, here, onNew, TEACHER, wide } from './deleting.mjs';

let stop = () => {};
let [student, person, page, essay] = ['', '', '', ''];
/** Work in the big class out of points, and its students. */
let [points, room] = [[], []];

const late = async () => {
  await ask('call fv_move.late_all()');
  assert.equal(await ask('select string_agg(trouble, chr(10)) from fv_move.watch'), '');
};
const onToday = call => askAs(TEACHER, `select public.${call}`);
const said = async call => JSON.parse(await onToday(call));
const left = () =>
  ask(
    `select string_agg(distinct thing || ' ' || part || ': ' || why, ', ') from fv_move.left_there where done_at is null`,
  );
const list = async sql => (await ask(sql)).split('\n').filter(Boolean);

before(async () => {
  stop = await begin();
  await late();
  [student, person] = (
    await ask(
      `select id || ' ' || student_id from public.enrollment where course_id = '${full}' and withdrawn_at is null`,
    )
  ).split(' ');
  page = await ask(
    `select file_id from public.markup where course_id = '${full}' and jsonb_array_length(working->'marks') > 0`,
  );
  essay = await ask(
    `select w.submission_id from public.writing_comments w join public.submission s on s.id = w.submission_id where s.course_id = '${full}'`,
  );
  points = await list(
    `select id from fv.assessment where class_id = '${wide}' and scoring = 'points' and gone_at is null and not is_draft order by position, id`,
  );
  room = await list(`select id from fv.student where class_id = '${wide}' and gone_at is null order by position, id`);
});
after(() => stop());

/** A teacher's photo of a student's work, from an old app: every page is stored, in the old place. */
async function photo(who, work, mode = 'new', pages = 1) {
  const started = await said(
    `start_work_upload('${work}', '${who}', '${JSON.stringify(Array(pages).fill({ width: 800, height: 600 }))}', '${mode}', '${randomUUID()}')`,
  );
  const id = await ask(
    `select id from public.submission where enrollment_id = '${who}' and assessment_id = '${work}' and state = 'sending'`,
  );
  assert.ok(id, JSON.stringify(started));
  await ask(`insert into storage.objects (bucket_id, name, metadata) select 'student-photos', p, jsonb_build_object('size', 100, 'mimetype', 'image/jpeg', 'eTag', '"${'ab'.repeat(16)}"')
    from public.submission_file f cross join lateral (values (f.path), (f.thumb_path)) x (p) where f.submission_id = '${id}'`);
  const files = JSON.parse(
    await ask(
      `select jsonb_agg(jsonb_build_object('file_id', id, 'sha256', repeat('cd', 32)) order by page) from public.submission_file where submission_id = '${id}'`,
    ),
  );
  const { result } = await said(`finish_work_upload('${id}', '${JSON.stringify(files)}', '${randomUUID()}')`);
  assert.ok(['sent', 'added', 'replaced'].includes(result) || result, JSON.stringify(result));
  return { id, files: files.map(file => file.file_id) };
}
/** scripts/copy-class-files.mjs, by the two calls it makes. */
async function copied(inClass) {
  const files =
    await ask(`select coalesce(jsonb_agg(case when (f->>'needs_hash')::boolean then f || jsonb_build_object('sha256', repeat('ef', 32)) else f end), '[]')
    from jsonb_array_elements(public.move_files_left('${inClass}')) f`);
  await ask(`insert into storage.objects (bucket_id, name, metadata) select 'work', x.name, o.metadata || jsonb_build_object('eTag', o.metadata->>'eTag')
    from jsonb_to_recordset(${quoted(files)}) x (bucket text, path text, name text) join storage.objects o on (o.bucket_id, o.name) = (x.bucket, x.path) where not exists (select 1 from storage.objects n where n.bucket_id = 'work' and n.name = x.name)`);
  assert.equal(await ask(`select public.move_files_came(${quoted(files)})`), '[]');
}
const handedIn = (who, work) =>
  ask(`select string_agg(concat_ws(' ', h.version, (select count(*) from fv.file f where f.handin_id = h.id and f.arrived_at is not null and f.gone_at is null)), ', ' order by h.version)
    from fv.handin h where h.student_id = '${who}' and h.assessment_id = '${work}' and h.gone_at is null`);
const mark = (who, work, part) =>
  ask(
    `select fv.mark_put(m) from fv.mark_part m where student_id = '${who}' and assessment_id = '${work}' and part = '${part}'`,
  );

test('a mark, then its photo, then a comment on it, over an hour: each lands, and the photo shows only once it is there', async () => {
  const [who, work] = [room[0], points[0]];
  await onToday(`upsert_score('${who}', '${work}', 4, null, p_made_ms_ago => 7200000)`);
  await late();
  assert.equal(JSON.parse(await mark(who, work, 'score')).points, 4);
  const { id } = await photo(who, work, 'new', 2);
  await late();
  await late();
  assert.equal(await handedIn(who, work), '', 'nothing is shown of work whose photos are not here');
  assert.equal(await left(), 'handin : waits for its files');
  await onToday(`save_score_comment('${who}', '${work}', 'See page two', p_made_ms_ago => 3600000)`);
  await late();
  assert.equal(await mark(who, work, 'comment'), '"See page two"');
  assert.equal(await handedIn(who, work), '');
  // One of its two pages is here.
  await copied(wide);
  const one = await ask(
    `delete from fv_move.stored s using public.submission_file f where f.submission_id = '${id}' and f.page = 2 and s.path = f.path returning s.path`,
  );
  await late();
  assert.equal(await handedIn(who, work), '');
  assert.notEqual(one, '');
  await copied(wide);
  await late();
  assert.equal(await handedIn(who, work), '1 2');
  assert.equal(await left(), '');
  await late();
  assert.equal(await handedIn(who, work), '1 2');
  assert.equal(JSON.parse(await mark(who, work, 'score')).points, 4);
});

test('more pages wait alone, photos put in place of others come as the next hand-in, and one that meets newer work is left and noted', async () => {
  const [who, work] = [room[0], points[0]];
  await photo(who, work, 'add');
  await late();
  assert.equal(await handedIn(who, work), '1 2');
  assert.equal(await left(), 'file : waits for its files');
  await copied(wide);
  await late();
  assert.equal(await handedIn(who, work), '1 3');
  await photo(who, work, 'replace');
  await copied(wide);
  await late();
  assert.equal(await handedIn(who, work), '1 3, 2 1');
  await late();
  assert.equal(await handedIn(who, work), '1 3, 2 1');
  assert.equal(await left(), 'file here: deleted there, handin here: deleted there');
  await ask('delete from fv_move.left_there');
  const [other] = room.slice(1);
  await ask(
    `insert into fv.handin (id, class_id, student_id, assessment_id, version, on_paper) values (gen_random_uuid(), '${wide}', '${other}', '${work}', 1, true)`,
  );
  const met = await photo(other, work);
  await copied(wide);
  await late();
  assert.equal(await handedIn(other, work), '1 0');
  assert.equal(await left(), 'handin : its place is taken');
  await ask(`delete from public.submission where id = '${met.id}'`);
  await ask('delete from fv_move.left_there');
});

test('a handout and a bulletin wait for their files, and neither shows without them', async () => {
  const handout = (await said(`start_handout_upload('${points[1]}', 'Late handout', 2, '${randomUUID()}')`)).id;
  await ask(
    `insert into storage.objects (bucket_id, name, metadata) select 'student-photos', '${wide}/handouts/${handout}/' || n || '.jpg', '{"size": 100, "mimetype": "image/jpeg", "eTag": "${'ab'.repeat(16)}"}' from generate_series(1, 2) n`,
  );
  await onToday(`finish_handout_upload('${handout}', '${randomUUID()}')`);
  const bulletin = await ask(`select id from public.bulletin where course_id = '${full}' and posted_at is not null`);
  const [posted, file] = [randomUUID(), randomUUID()];
  await ask(`insert into public.bulletin (id, course_id, kind, body, posted_at) values ('${posted}', '${full}', 'announcement', 'With a photo', now());
    insert into public.bulletin_file (id, course_id, bulletin_id, kind, title, page_count, bytes, status, position) values ('${file}', '${full}', '${posted}', 'photo', 'A photo', 1, 100, 'ready', 0);
    insert into storage.objects (bucket_id, name, metadata) values ('bulletin-files', '${full}/${file}/1.jpg', '{"size": 100, "eTag": "${'cd'.repeat(16)}"}');`);
  const shown = () =>
    ask(
      `select concat_ws(' ', (select count(*) from fv.file where id = '${handout}' or part_of = '${handout}'), (select count(*) from fv.bulletin where id = '${posted}'))`,
    );
  await late();
  assert.equal(await shown(), '0 0');
  assert.equal(await left(), 'bulletin : waits for its files, file : waits for its files');
  await copied(wide);
  await copied(full);
  await late();
  assert.equal(await shown(), '3 1');
  assert.equal(await left(), '');
  assert.notEqual(bulletin, '');
});

test('nothing deleted here comes back, for good or not, with what an old app still says of it', async () => {
  // A pen mark and a comment on writing made here before the clock stopped would have had their own ids; these came over.
  const marks = await list(
    `select id from fv.markup where class_id = '${full}' and gone_at is null and (file_id = '${page}' or handin_id = '${essay}' and file_id is null)`,
  );
  const note = await ask(`select id from fv.observation where class_id = '${full}' and gone_at is null limit 1`);
  const work = points.at(-1);
  await onNew(marks.map(id => ({ thing: 'markup', id, part: 'here', put: false })));
  await here('observation', note, false);
  await here('assessment', work, false, wide);
  // The days go by, and the night clears away what was deleted.
  await ask(`update fv.markup set gone_at = now() - interval '3 days', given = null, given_at = null where class_id = '${full}' and gone_at is not null;
    update fv.observation set gone_at = now() - interval '3 days' where id = '${note}'; update fv.assessment set gone_at = now() - interval '31 days' where id = '${work}'`);
  await ask('call fv.clear_out()');
  assert.equal(await ask(`select count(*) from fv.markup where id = any ('{${marks}}')`), '0');
  // An old app saves the page with the marks it still has, and one more, and changes what was deleted.
  const has = JSON.parse(await ask(`select working->'marks' from public.markup where file_id = '${page}'`));
  await onToday(
    `save_markup('${page}', ${quoted(JSON.stringify({ v: 1, marks: [...has, { id: 'late', type: 'tick', x: 0.3, y: 0.3 }] }))}, null, '${randomUUID()}')`,
  );
  await onToday(`update_observation('${note}', '{"body": "Changed late"}', null, null, null)`);
  await onToday(`upsert_score('${room[0]}', '${work}', 3, null)`);
  // Nothing is brought until what was deleted for good has left today's side: the other job does that.
  await ask('call fv_move.late_all()');
  await ask('call fv_move.forget_all()');
  await late();
  await late();
  const there = () =>
    ask(`select concat_ws(' ', (select count(*) from fv.markup where file_id = '${page}'), (select count(*) from fv.markup where handin_id = '${essay}' and file_id is null and not put ? 'at'),
      (select count(*) from fv.observation where id = '${note}'), (select count(*) from fv.assessment where id = '${work}'), (select count(*) from fv.mark_part where assessment_id = '${work}'))`);
  assert.equal(await there(), '1 0 0 0 0', 'the one new tick');
});

test('a delete in an old app deletes nothing here, nor takes it off what it was on, and is noted', async () => {
  await ask('delete from fv_move.left_there');
  const [skill, uses] = (
    await ask(
      `select c.id || ' ' || c.uses from (select id, (select count(*) from fv.assessment a where a.class_id = '${wide}' and k.id = any (a.competencies)) as uses from fv.competency k where class_id = '${wide}') c order by c.uses desc, c.id limit 1`,
    )
  ).split(' ');
  const seen = await ask(
    `insert into public.observation (id, course_id, body) values (gen_random_uuid(), '${wide}', 'To be deleted there') returning id`,
  );
  await ask(`insert into public.observation_student (observation_id, enrollment_id) values ('${seen}', '${room[2]}')`);
  await late();
  const bySelf = await ask(
    `select id from fv.observation where class_id = '${wide}' and words = 'To be deleted there'`,
  );
  // A level on the whole, under the ones on its competencies and its rubric, which today's app falls back on without them.
  const [onSkills, onRows] = await Promise.all(
    ['Skill', 'Lab'].map(name =>
      ask(`select id from public.assessment where course_id = '${full}' and title = 'Alpha ${name}'`),
    ),
  );
  for (const each of [onSkills, onRows]) await onToday(`upsert_score('${student}', '${each}', 4, null)`);
  await late();
  const marks = () =>
    list(
      `select md5(m::text) || ' ' || m.part || ' ' || m.class_id from fv.mark_part m where m.class_id in ('${wide}', '${full}') order by 1`,
    );
  const all = await marks();
  await onToday(`delete_tag('${skill}')`);
  await onToday(
    `delete_tag('${await ask(`select tag_id from public.tag_score where assessment_id = '${onSkills}' and enrollment_id = '${student}' limit 1`)}')`,
  );
  await onToday(
    `delete_rubric('${await ask(`select rubric_id from public.assessment where id = '${onRows}'`)}', '${randomUUID()}', 0)`,
  );
  await onToday(`delete_observation('${seen}')`);
  await onToday(`delete_assessment('${points[2]}', '${randomUUID()}')`);
  await onToday(`withdraw_student('${room[3]}', '${randomUUID()}')`);
  await late();
  await late();
  assert.equal(
    await ask(`select concat_ws(' ', (select count(*) from fv.assessment where '${skill}' = any (competencies)), (select count(*) from fv.competency where id = '${skill}' and gone_at is null),
      (select count(*) from fv.observation where id = '${bySelf}' and gone_at is null), (select count(*) from fv.assessment where id = '${points[2]}' and gone_at is null),
      (select count(*) from fv.student where id = '${room[3]}' and gone_at is null))`),
    `${uses} 1 1 1 1`,
  );
  assert.deepEqual(await marks(), all, 'every mark is as it was');
  const why = await left();
  for (const each of [
    'assessment here: deleted there',
    'competency here: deleted there',
    'observation here: deleted there',
    'student here: deleted there',
    'assessment competencies: deleted there',
  ])
    assert.ok(why.includes(each), `${each} in ${why}`);
});

test('a class made in an old app since comes over whole, once', async () => {
  const made = await onToday(`create_course('Made late', '9', p_idempotency_key => '${randomUUID()}')`);
  const { enrollment_id: only } = await said(`create_student_and_enroll('${made}', 'Dee', 'Late')`);
  await late();
  await onToday(`update_course('${made}', '{"name": "Made late, renamed"}', '${randomUUID()}')`);
  await late();
  assert.equal(
    await ask(
      `select name || ' ' || (select count(*) from fv.student s where s.class_id = c.id and s.id = '${only}') from fv.class c where id = '${made}'`,
    ),
    'Made late, renamed 1',
  );
  assert.equal(
    (await list('select id from fv.class where id not in (select id from fv.teacher)')).length,
    classes.length + 1,
  );
});

test('a class made here since, or one today’s side has no more, is left as it is', async () => {
  await ask('delete from fv_move.left_there');
  const made = randomUUID();
  await ask(`insert into fv.class (id, name) values ('${made}', 'Made here'); insert into fv.class_adult (class_id, teacher_id, role) values ('${made}', '${TEACHER}', 'owner');
    insert into fv.class_log (class_id, number) values ('${made}', 1); delete from public.course where id = '${classes[3]}'`);
  await late();
  await late();
  assert.equal(await ask(`select count(*) from fv.student where class_id = '${classes[3]}' and gone_at is null`), '24');
  assert.equal(await left(), '');
});

test('a run with nothing late changes no row on either side', async () => {
  await ask("update fv_move.watch set found_at = now() - interval '1 hour'");
  await late();
  await onNew([{ thing: 'assessment', id: points[0], part: 'title', put: 'Since' }], wide);
  await onNew([{ thing: 'person', id: person, part: 'lastName', put: 'Since' }]);
  const all = schemas =>
    ask(`select string_agg(c.oid::regclass || ' ' || md5(coalesce((xpath('/row/n/text()', query_to_xml(format(
        'select string_agg(md5(t::text), '''' order by md5(t::text)) as n from %s t', c.oid::regclass), false, true, '')))[1]::text, '')), chr(10) order by c.oid::regclass::text)
      from pg_class c where c.relkind = 'r' and c.relnamespace::regnamespace::text = any ('{${schemas}}')`);
  const was = await all('fv,public,fv_private,student_submit');
  // As if each class had been saved to, and nothing in it was new.
  await ask("update fv_move.watch set seen = '[]'");
  await late();
  assert.equal(await all('fv,public,fv_private,student_submit'), was);
  assert.ok(student);
});
