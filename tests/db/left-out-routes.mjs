/*
 * A student left out by Choose Students (migrations/2026122402_left_out_students.sql), run by tests/db/student-routes.mjs
 * through the student-submit handler, as its own login, on the rebuilt database.
 *
 * Two new students of the route class, with nothing handed in: one chosen, one left out of every piece. Each asks every
 * route that gives a student work or takes it. What each should get is Colin's rule (docs/decisions/
 * 2026-12-23-how-the-other-pages-work.md, Assignments 3): the chosen one gets the work, the one left out gets nothing of
 * it and can hand nothing in. Then a hand-in the teacher closes half way, and a student who already has a grade.
 *
 * FV_LEFT_OUT_FAULTS=1 also puts each changed function back as it was, one at a time, and says which routes then give the
 * work to the student left out. A function that changes no route's answer fails the run.
 */

/* Each way in: its request, and whether its answer gives the student the work. `t` is the test's own data. */
const WAYS = {
  page: { ask: () => ({ route: 'page' }), gives: (r, t) => t.names(r) },
  'page, To Do': { ask: () => ({ route: 'page' }), gives: r => /"to_do":[1-9]/.test(JSON.stringify(r)) },
  work: { ask: () => ({ route: 'work' }), gives: (r, t) => t.names(r) },
  writing: { ask: t => ({ route: 'writing', assessment_id: t.a_write }) },
  bulletins: { ask: () => ({ route: 'bulletins' }), gives: (r, t) => t.names(r) },
  'handout-links': { ask: t => ({ route: 'handout-links', resource_id: t.h_pdf }) },
  'handout-original': { ask: t => ({ route: 'handout-original', resource_id: t.h_pdf }) },
  'handout-file': { ask: t => ({ route: 'handout-file', resource_id: t.h_file }) },
  'group-work': { ask: () => ({ route: 'group-work' }), gives: (r, t) => t.names(r) },
  'group-links': {
    ask: t => ({ route: 'group-links', assessment_id: t.a_group }),
    gives: r => /store\.test/.test(JSON.stringify(r)),
  },
  feedback: { ask: () => ({ route: 'feedback' }), gives: (r, t) => t.names(r) },
  markup: { ask: t => ({ route: 'markup', assessment_id: t.a_group }), gives: r => r.files?.length > 0 },
  'quiz-list': { ask: () => ({ route: 'quiz-list' }), gives: (r, t) => t.names(r) },
  quiz: { ask: t => ({ route: 'quiz', assessment_id: t.a_quiz }) },
  'quiz-picture': { ask: t => ({ route: 'quiz-picture', assessment_id: t.a_quiz, picture_id: t.picture }) },
  'rec-list': { ask: () => ({ route: 'rec-list' }), gives: (r, t) => t.names(r) },
  rec: { ask: t => ({ route: 'rec', assessment_id: t.a_rec }) },
  team: { ask: t => ({ route: 'team', assessment_id: t.a_team }) },
  seen: { ask: t => ({ route: 'seen', assessment_ids: [t.a_hand] }), gives: r => r.seen > 0 },
  // Handing in.
  'send-start': {
    ask: t => ({ route: 'send-start', assessment_id: t.a_photo, pages: [t.page], request_id: crypto.randomUUID() }),
  },
  'file-start': {
    ask: t => ({
      route: 'file-start',
      assessment_id: t.a_photo,
      intent: 'new',
      kind: 'doc',
      bytes: 2000,
      request_id: crypto.randomUUID(),
    }),
  },
  'writing-save': { ask: t => ({ route: 'writing-save', assessment_id: t.a_write, body: t.body, base_rev: 0 }) },
  'quiz-save': {
    ask: t => ({
      route: 'quiz-save',
      assessment_id: t.a_quiz,
      question_id: t.quiz_tf,
      answer: true,
      version: null,
    }),
  },
  'rec-link': {
    ask: t => ({
      route: 'rec-link',
      assessment_id: t.a_rec,
      url: 'https://example.com/left-out',
      request_id: crypto.randomUUID(),
    }),
  },
  'team-start': { ask: t => ({ route: 'team-start', assessment_id: t.a_team }) },
};
/* A list always answers ok, so `gives` says what is in it. Everything else is refused, or it isn't. */
const isOk = r => r.ok === true;

/* A changed function's text without the change. */
const asItWas = def =>
  def
    .replace(/(_listed\(\w+, .*), (?:p_enrollment_id|e\.id)\)/g, '$1)')
    .replace(/(_work_window\([\w.]+), p_enrollment_id\)/g, '$1)')
    .replace('if _left_out(_a, p_enrollment_id) then', 'if false then')
    .replace(/ or \(select _left_out\(.*\) then/, ' then')
    .replace('and not student_submit._left_out(a, p_enrollment_id)', '');

export async function testLeftOut({
  ids,
  page,
  thumb,
  pageBytes,
  body,
  files,
  post,
  cards,
  asTeacher,
  sql,
  psql,
  check,
  say,
}) {
  const defs = sql(`select jsonb_object_agg(p.oid::regprocedure::text, pg_get_functiondef(p.oid))::text from pg_proc p
                     where p.pronamespace = 'student_submit'::regnamespace and p.proname not in ('_left_out', '_listed', '_work_window')`);
  const changed = Object.keys(defs).filter(name => asItWas(defs[name]) !== defs[name]);
  const people = {};
  for (const [name, born] of [
    ['Chosen', '2011-06-01'],
    ['Leftout', '2011-06-02'],
    ['Halfway', '2011-06-03'],
  ]) {
    const made = asTeacher(
      `public.create_student_and_enroll('${ids.course}', '${name}', 'Route', p_date_of_birth => date '${born}', p_idempotency_key => gen_random_uuid())`,
    );
    people[name] = { enrollment_id: made.enrollment_id, born };
  }
  const { Chosen: chosen, Leftout: leftOut, Halfway: halfway } = people;
  const codes = await cards(Object.values(people).map(p => p.enrollment_id));
  for (const person of Object.values(people)) {
    const code = codes[person.enrollment_id];
    person.session = (await post({ route: 'verify', code, birthday: person.born })).body.session_token;
  }
  const as = ({ session, enrollment_id }, ask) => post({ ...ask, session, enrollment_id }).then(r => r.body);

  // The teacher's choice, through the app's own save, on individual work and on group work.
  const give = (piece, out, mode = 'none', more = {}) =>
    asTeacher(
      `(select to_jsonb(true) from (select public.save_collab('${piece}', '${mode}', '${JSON.stringify({ ...more, excludedStudents: out })}'::jsonb)) x)`,
    );
  const group = asTeacher(
    `public.create_assessment('${ids.course}', 'Group Lab', '${ids.category}', p_idempotency_key => gen_random_uuid())`,
  );
  asTeacher(
    `public.set_assessment_student_work('${group}', '{"students_send": "photos", "group_work": "group"}', gen_random_uuid())`,
  );
  const pieces = [ids.a_photo, ids.a_write, ids.a_graded, ids.a_quiz, ids.a_team, ids.a_rec, ids.a_hand];
  for (const piece of pieces) give(piece, [leftOut.enrollment_id]);
  const stored = piece =>
    sql(`select coalesce(collab_config, 'null')::text from public.assessment where id = '${piece}'`);
  check('a student left out of individual work is kept, and nothing else', () => {
    give(ids.a_photo, [leftOut.enrollment_id], 'none', { groups: [['x']], groupCount: 4 });
    return JSON.stringify(stored(ids.a_photo)) === JSON.stringify({ excludedStudents: [leftOut.enrollment_id] });
  });
  check('with nobody left out, individual work keeps nothing', () => {
    give(ids.a_photo, []);
    const none = stored(ids.a_photo) === null;
    give(ids.a_photo, [leftOut.enrollment_id]);
    return none;
  });
  check('the class the app loads has the choice', () => {
    const { assessments } = asTeacher(`public.get_class_bundle('${ids.course}')`).gradebook;
    return assessments.find(a => a.id === ids.a_photo).collab_config.excludedStudents[0] === leftOut.enrollment_id;
  });
  // Both are in the group, so only the choice keeps the group's work from the one left out.
  give(group, [leftOut.enrollment_id], 'groups', {
    groups: [[chosen.enrollment_id, leftOut.enrollment_id, halfway.enrollment_id]],
  });
  psql(`update public.bulletin set assessment_id = '${ids.a_hand}' where id = '${ids.bulletin}';`);

  // Someone in the group has handed in, so there is work of the group's to see.
  const start = (who, piece) =>
    as(who, { route: 'send-start', assessment_id: piece, pages: [page], request_id: crypto.randomUUID() });
  const upload = begun => {
    for (const f of begun.files || []) {
      files.put(f.upload_url, pageBytes);
      files.put(f.thumb_upload_url, thumb);
    }
    return { route: 'send-finish', submission_id: begun.submission_id, files: (begun.files || []).map(f => f.file_id) };
  };
  const handed = await as(halfway, upload(await start(halfway, group)));
  check('the group has work handed in', () => handed.ok);

  // The teacher's marks on the group's page, given.
  const marks = `'{"v": 1, "marks": [{"type": "note", "text": "Label it"}]}'::jsonb`;
  psql(`insert into public.markup (file_id, course_id, assessment_id, enrollment_id, working, working_rev, working_at, given, given_rev, given_at)
        select f.id, x.course_id, x.assessment_id, x.enrollment_id, ${marks}, 1, now(), ${marks}, 1, now()
          from public.submission_file f join public.submission x on x.id = f.submission_id
         where x.assessment_id = '${group}';`);

  const all = [...pieces, group];
  const t = { ...ids, a_group: group, page, body, names: r => all.some(id => JSON.stringify(r).includes(id)) };
  const given = async who => {
    const got = [];
    for (const [name, { ask, gives = isOk }] of Object.entries(WAYS))
      if (gives(await as(who, ask(t)), t)) got.push(name);
    return got;
  };
  const none = await given(leftOut);
  check(
    `a student left out is given nothing and can hand in nothing (${none.join(', ') || 'none'})`,
    () => !none.length,
  );

  if (process.env.FV_LEFT_OUT_FAULTS) await plant();

  const got = await given(chosen);
  const lost = Object.keys(WAYS).filter(name => !got.includes(name));
  check(`a chosen student gets it all (not: ${lost.join(', ') || 'none'})`, () => !lost.length);

  // Left out after the hand-in began: it can't be finished, until they are chosen again.
  if (process.env.FV_LEFT_OUT_FAULTS) await plantHalfway();
  const begun = await start(halfway, ids.a_photo);
  give(ids.a_photo, [leftOut.enrollment_id, halfway.enrollment_id]);
  const refused = await as(halfway, upload(begun));
  const kept =
    sql(`select to_jsonb(count(*))::text from public.submission where enrollment_id = '${halfway.enrollment_id}'
                      and assessment_id = '${ids.a_photo}' and state = 'sent'`);
  check(
    'a hand-in begun before the student was left out is refused at the end',
    () => refused.error === 'not_found' && kept === 0,
  );
  give(ids.a_photo, [leftOut.enrollment_id]);
  check('chosen again, it goes in', () => begun.ok);
  const finished = await as(halfway, upload(begun));
  check('and is handed in', () => finished.ok);

  // A student who has handed in, or been given a grade, keeps what is theirs.
  give(ids.a_photo, [leftOut.enrollment_id, halfway.enrollment_id]);
  check('a student with work in still sees it when left out', () => finished.ok);
  const theirs = await as(halfway, { route: 'work' });
  check('their work is still on their page', () => JSON.stringify(theirs).includes(ids.a_photo));
  const before = await as(chosen, { route: 'page' });
  asTeacher(`public.upsert_score('${chosen.enrollment_id}', '${ids.a_graded}', 7, null)`);
  asTeacher(`public.return_grades('${ids.a_graded}', array['${chosen.enrollment_id}']::uuid[], gen_random_uuid())`);
  give(ids.a_graded, [leftOut.enrollment_id, chosen.enrollment_id]);
  const after = await as(chosen, { route: 'page' });
  const piece = r => r.assessments?.find(a => a.id === ids.a_graded);
  check(
    'a student given a grade keeps it when left out',
    () => piece(before) && piece(after)?.returned_at && piece(after)?.grade,
  );
  say(
    `  Left out: ${Object.keys(WAYS).length} ways to get work or hand it in, all closed to a student left out and open to a chosen one.`,
  );

  /* The end of a hand-in, as it was: it lets in one begun before the student was left out. */
  async function plantHalfway() {
    const name = changed.find(n => n.startsWith('student_submit.send_finish('));
    const was = defs[name];
    const begun = await start(halfway, ids.a_photo);
    give(ids.a_photo, [leftOut.enrollment_id, halfway.enrollment_id]);
    psql(asItWas(was) + ';');
    const done = await as(halfway, upload(begun));
    psql(was + ';');
    give(ids.a_photo, [leftOut.enrollment_id]);
    await as(halfway, { route: 'unsend', assessment_id: ids.a_photo });
    say(`    student_submit.send_finish as it was: a hand-in begun before ${done.ok ? 'goes in' : 'is refused STILL'}`);
  }

  /* Each changed function as it was, one at a time: what the student left out then gets. */
  async function plant() {
    for (const name of changed.filter(n => !n.startsWith('student_submit.send_finish('))) {
      const was = defs[name];
      psql(asItWas(was) + ';');
      const opened = await given(leftOut);
      psql(`delete from public.submission where enrollment_id = '${leftOut.enrollment_id}';
            delete from public.quiz_attempt where enrollment_id = '${leftOut.enrollment_id}';
            delete from public.grade_return where enrollment_id = '${leftOut.enrollment_id}';`);
      psql(was + ';');
      say(`    ${name.replace(/\(.*/, '')} as it was: ${opened.join(', ')}`);
      check(`${name} as it was gives a student left out something`, () => opened.length);
    }
  }
}
