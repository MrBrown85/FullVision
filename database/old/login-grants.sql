-- The two edge-function logins and what they may run in the old schema student_submit, as live had them when the change
-- files left the tree (tag before-lean). Worked out from those files; the security tests and the old app's saves load it.
do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'fv_student_submit') then
        create role fv_student_submit with login nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 20;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'fv_teacher_cards') then
        create role fv_teacher_cards with login nosuperuser nocreatedb nocreaterole noinherit noreplication connection limit 10;
    end if;
end $$;
grant usage on schema student_submit to fv_student_submit, fv_teacher_cards;
create temporary table login_grant (login text, sig text);
insert into login_grant values ('fv_student_submit', 'student_submit.answer(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.answer_seen(text,uuid,uuid[],text)'),
  ('fv_student_submit', 'student_submit.bulletin_file_links(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.bulletin_react(text,uuid,uuid,text,text)'),
  ('fv_student_submit', 'student_submit.bulletin_seen(text,uuid,uuid[],text)'),
  ('fv_student_submit', 'student_submit.bulletins(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.card(text,text,text)'),
  ('fv_student_submit', 'student_submit.check(text,text,text)'),
  ('fv_student_submit', 'student_submit.done(text,text)'),
  ('fv_student_submit', 'student_submit.feedback(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.file_finish(text,uuid,uuid,bigint,text,text)'),
  ('fv_student_submit', 'student_submit.file_links(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.file_start(text,uuid,uuid,text,text,bigint,text,text,uuid,text)'),
  ('fv_student_submit', 'student_submit.file_where(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.form(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.forms(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.group_file_links(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.group_work(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.handout_file(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.handout_links(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.handout_original(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.is_teacher(uuid)'),
  ('fv_student_submit', 'student_submit.markup(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.original_finish(text,uuid,uuid,bigint,text,text)'),
  ('fv_student_submit', 'student_submit.original_start(text,uuid,uuid,bigint,text)'),
  ('fv_student_submit', 'student_submit.original_where(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.page(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.quiz(text,uuid,uuid,text,boolean)'),
  ('fv_student_submit', 'student_submit.quiz_fix(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.quiz_list(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.quiz_picture(text,uuid,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.quiz_result(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.quiz_save(text,uuid,uuid,uuid,jsonb,text,integer)'),
  ('fv_student_submit', 'student_submit.quiz_send(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_feedback(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_link(text,uuid,uuid,text,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_links(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_list(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_part_delete(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_part_finish(text,uuid,uuid,boolean,text,text)'),
  ('fv_student_submit', 'student_submit.rec_part_move(text,uuid,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_part_split(text,uuid,uuid,integer,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_part_start(text,uuid,uuid,text,integer,jsonb,text,bigint,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_part_update(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.rec_part_where(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_send(text,uuid,uuid,jsonb,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_take_drop(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.rec_take_links(text,uuid,uuid,integer,integer,jsonb,text,text)'),
  ('fv_student_submit', 'student_submit.rec_take_list(text,uuid,uuid,text,text)'),
  ('fv_student_submit', 'student_submit.rec_take_read(text,uuid,uuid,integer,text,text)'),
  ('fv_student_submit', 'student_submit.rec_take_start(text,uuid,uuid,text,uuid,uuid,text,text)'),
  ('fv_student_submit', 'student_submit.rec_unsend(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.reflect(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.removal_batch(integer)'),
  ('fv_student_submit', 'student_submit.removal_done(bigint[])'),
  ('fv_student_submit', 'student_submit.replace(text,uuid,uuid,jsonb,text,text,uuid,text)'),
  ('fv_student_submit', 'student_submit.reply(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.revision_finish(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text)'),
  ('fv_student_submit', 'student_submit.revision_start(text,uuid,uuid,jsonb,text,uuid,text,integer)'),
  ('fv_student_submit', 'student_submit.revision_unsend(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.seen(text,uuid,uuid[],text)'),
  ('fv_student_submit', 'student_submit.send_finish(text,uuid,uuid,jsonb,text)'),
  ('fv_student_submit', 'student_submit.send_paths(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.send_start(text,uuid,uuid,jsonb,text,text,uuid,text)'),
  ('fv_student_submit', 'student_submit.teacher_original_finish(uuid,uuid,bigint,text)'),
  ('fv_student_submit', 'student_submit.teacher_original_link(uuid,uuid)'),
  ('fv_student_submit', 'student_submit.teacher_original_start(uuid,uuid,bigint)'),
  ('fv_student_submit', 'student_submit.teacher_original_where(uuid,uuid)'),
  ('fv_student_submit', 'student_submit.team(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.team_join(text,uuid,uuid,text,text)'),
  ('fv_student_submit', 'student_submit.team_leave(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.team_remove(text,uuid,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.team_start(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.unsend(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.verify_card(text,text,text,text,text,text,text,boolean,text)'),
  ('fv_student_submit', 'student_submit.work(text,uuid,text)'),
  ('fv_student_submit', 'student_submit.writing(text,uuid,uuid,text)'),
  ('fv_student_submit', 'student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)'),
  ('fv_student_submit', 'student_submit.writing_start(text,uuid,uuid,text,jsonb,integer,text,text,uuid,text)'),
  ('fv_teacher_cards', 'student_submit.issue_cards(uuid,uuid,jsonb,text,uuid)');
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
    'gone', (select coalesce(jsonb_agg(sig order by sig), '[]') from login_grant where to_regprocedure(sig) is null))::text;
