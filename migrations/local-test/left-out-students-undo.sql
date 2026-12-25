-- Undoes migrations/2026122402_left_out_students.sql: every function as it was, and the three new ones gone.
-- It changes no row: who was left out of individual work stays in collab_config, where nothing on the student page reads
-- it. Students left out see the work again. Safe to run twice. Tested: the catalog is then exactly as before.

begin;

set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $undo$
declare
    _p record;
    _def text;
    _md5 text;
begin
    -- Each is this migration's, or already as it was.
    for _p in
        select * from (values
            ('public.save_collab(uuid,text,jsonb)', 'db6a17fedf9735e206d1309b948e25a9', '36cedc57044fa26ef66a7e4f11c3b7a5'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f', 'cc34c53d26124f6249290d8f82d9202e'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4', '9a25e4c0209917acbf69de613896383e'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9', '26a720b23cabcccfcb8c3f2a0b85b4ac'),
            ('student_submit._session_classes(uuid)', '92eb84de662304124deb198baa75111e', 'f2caf0269c8628f1d8a5bda75c08725b'),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 'f7243c37c784638e68df2405843da84f', 'b30f11987089da23450ac211e6c2489f'),
            ('student_submit.bulletins(text,uuid,text)', '4753e0fa8727403e1311be6c224fd025', 'b44dcd64859d02a574c70fc32593952f'),
            ('student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de', '59c5ee22e2135fec722eb98245e60378'),
            ('student_submit.group_file_links(text,uuid,uuid,text)', '6d1929668e5c32090062fbd1025e0699', '584528b96942f1638dbcb095dd06f559'),
            ('student_submit.group_work(text,uuid,text)', 'fd39a0807e49ab3e6f68860d0e78ee2f', 'ea1051557f3a364f64b7a1855d1e8c49'),
            ('student_submit.handout_file(text,uuid,uuid,text)', '09910f172f6403ac3a15bea4e1b49511', '0d8807d363dc0eb0c879b9e3b2805a95'),
            ('student_submit.handout_links(text,uuid,uuid,text)', '410877d7e4d5b860b8dadb4c1b185f3c', '973ca33ebaab0afed246a187c77b17e1'),
            ('student_submit.handout_original(text,uuid,uuid,text)', '65e00c70081b1234c60679087c117fbe', '8c730588c5672e86aa50e8bb28a1caae'),
            ('student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f', '4911b511d9d2d7c3dc72e3ee796ef126'),
            ('student_submit.page(text,uuid,text)', '446c4bba14ce21ba775f453fa6b4ed34', 'cfac6b0b38985a35bc3c97c86fdf270d'),
            ('student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2', '09015929d018cbcedec26e942c784c27'),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'f9a5a0b8a32f4f4d11e8a0715472db6a', 'a29c22289cdf6db19e30b8b996508ae4'),
            ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3', '8a7e498e9a8f47f189ba2f8a64c565e8'),
            ('student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7', 'c10f98cab1bf4b4a94cc765be8b2a09d'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c', '4732f64f3ac3530ce3266f2fcc0db0e8')
        ) as v(fn, before, after)
    loop
        _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_p.fn))), 'absent');
        if _md5 not in (_p.before, _p.after) then
            raise exception '% has been changed since (found %). Nothing was changed.', _p.fn, _md5;
        end if;
    end loop;
    for _p in
        select * from (values
            ('student_submit.page(text,uuid,text)', 3,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.bulletins(text,uuid,text)', 1,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.feedback(text,uuid,text)', 1,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.group_work(text,uuid,text)', 1,
             $old$student_submit._listed(a, _today)$old$,
             $new$student_submit._listed(a, _today, p_enrollment_id)$new$),
            ('student_submit.group_file_links(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.handout_file(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.handout_links(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.handout_original(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, p_enrollment_id)$new$),
            ('student_submit._session_classes(uuid)', 1,
             $old$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date)$old$,
             $new$student_submit._listed(a, (now() at time zone public._fv_timezone(c.timezone))::date, e.id)$new$),
            ('student_submit.markup(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date)$old$,
             $new$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date, p_enrollment_id)$new$),
            ('student_submit.writing(text,uuid,uuid,text)', 1,
             $old$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date)$old$,
             $new$student_submit._listed(assessment, (now() at time zone public._fv_timezone(_course.timezone))::date, p_enrollment_id)$new$),
            ('student_submit._quiz_window(uuid,uuid,uuid)', 1,
             $old$student_submit._listed(a, d.today)$old$,
             $new$student_submit._listed(a, d.today, p_enrollment_id)$new$),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 1,
             $old$_work_window(_a.id)$old$,
             $new$_work_window(_a.id, p_enrollment_id)$new$),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', 1,
             $old$_work_window(_a.id)$old$,
             $new$_work_window(_a.id, p_enrollment_id)$new$),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 1,
             $old$_work_window(_a.id)$old$,
             $new$_work_window(_a.id, p_enrollment_id)$new$),
            ('student_submit.work(text,uuid,text)', 1,
             $old$_work_window(a.id)$old$,
             $new$_work_window(a.id, p_enrollment_id)$new$),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 1,
             $old$    select * into _a from assessment where id = _sub.assessment_id;
$old$,
             $new$    select * into _a from assessment where id = _sub.assessment_id;
    -- 2026122402: left out since the send began
    if _left_out(_a, p_enrollment_id) then
        return jsonb_build_object('ok', false, 'error', 'not_found');
    end if;
$new$),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 1,
             $old$    if _piece is null then
$old$,
             $new$    -- 2026122402: or the student is left out of it
    if _piece is null or (select _left_out(a, p_enrollment_id) from assessment a where a.id = p_assessment_id) then
$new$),
            ('student_submit.seen(text,uuid,uuid[],text)', 1,
             $old$       and a.deleted_at is null   -- 2026121711: not in Recently Deleted
$old$,
             $new$       and a.deleted_at is null   -- 2026121711: not in Recently Deleted
       and not student_submit._left_out(a, p_enrollment_id)   -- 2026122402
$new$),
            ('public.save_collab(uuid,text,jsonb)', 1,
             $old$        collab_config = case when p_mode = 'none' then null else p_config end,
$old$,
             $new$        collab_config = case when p_mode <> 'none' then p_config
                             -- 2026122402: who the work is not for is kept on individual work too
                             when jsonb_typeof(p_config->'excludedStudents') = 'array'
                                  and p_config->'excludedStudents' <> '[]'::jsonb
                             then jsonb_build_object('excludedStudents', p_config->'excludedStudents') end,
$new$)
        ) as v(fn, times, old, new)
    loop
        _def := pg_get_functiondef(to_regprocedure(_p.fn));
        continue when position(_p.new in _def) = 0;
        execute replace(_def, _p.new, _p.old);
    end loop;
    for _p in
        select * from (values
            ('public.save_collab(uuid,text,jsonb)', 'db6a17fedf9735e206d1309b948e25a9', '36cedc57044fa26ef66a7e4f11c3b7a5'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f', 'cc34c53d26124f6249290d8f82d9202e'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4', '9a25e4c0209917acbf69de613896383e'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9', '26a720b23cabcccfcb8c3f2a0b85b4ac'),
            ('student_submit._session_classes(uuid)', '92eb84de662304124deb198baa75111e', 'f2caf0269c8628f1d8a5bda75c08725b'),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 'f7243c37c784638e68df2405843da84f', 'b30f11987089da23450ac211e6c2489f'),
            ('student_submit.bulletins(text,uuid,text)', '4753e0fa8727403e1311be6c224fd025', 'b44dcd64859d02a574c70fc32593952f'),
            ('student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de', '59c5ee22e2135fec722eb98245e60378'),
            ('student_submit.group_file_links(text,uuid,uuid,text)', '6d1929668e5c32090062fbd1025e0699', '584528b96942f1638dbcb095dd06f559'),
            ('student_submit.group_work(text,uuid,text)', 'fd39a0807e49ab3e6f68860d0e78ee2f', 'ea1051557f3a364f64b7a1855d1e8c49'),
            ('student_submit.handout_file(text,uuid,uuid,text)', '09910f172f6403ac3a15bea4e1b49511', '0d8807d363dc0eb0c879b9e3b2805a95'),
            ('student_submit.handout_links(text,uuid,uuid,text)', '410877d7e4d5b860b8dadb4c1b185f3c', '973ca33ebaab0afed246a187c77b17e1'),
            ('student_submit.handout_original(text,uuid,uuid,text)', '65e00c70081b1234c60679087c117fbe', '8c730588c5672e86aa50e8bb28a1caae'),
            ('student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f', '4911b511d9d2d7c3dc72e3ee796ef126'),
            ('student_submit.page(text,uuid,text)', '446c4bba14ce21ba775f453fa6b4ed34', 'cfac6b0b38985a35bc3c97c86fdf270d'),
            ('student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2', '09015929d018cbcedec26e942c784c27'),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'f9a5a0b8a32f4f4d11e8a0715472db6a', 'a29c22289cdf6db19e30b8b996508ae4'),
            ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3', '8a7e498e9a8f47f189ba2f8a64c565e8'),
            ('student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7', 'c10f98cab1bf4b4a94cc765be8b2a09d'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c', '4732f64f3ac3530ce3266f2fcc0db0e8')
        ) as v(fn, before, after)
    loop
        if md5(pg_get_functiondef(to_regprocedure(_p.fn))) <> _p.before then
            raise exception '% did not come back as it was. Nothing was changed.', _p.fn;
        end if;
    end loop;
end
$undo$;

drop function if exists student_submit._work_window(uuid, uuid);
drop function if exists student_submit._listed(public.assessment, date, uuid);
drop function if exists student_submit._left_out(public.assessment, uuid);

commit;
