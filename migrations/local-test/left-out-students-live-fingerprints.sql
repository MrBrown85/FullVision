-- Before migrations/2026122402_left_out_students.sql: run on live, read only. Every function it changes or relies on, as
-- it was tested against. No row back means every one matches; a row back means don't apply it.
select v.fn, v.expected, coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') as found
  from (values
            ('public.save_collab(uuid,text,jsonb)', 'db6a17fedf9735e206d1309b948e25a9'),
            ('student_submit._quiz_window(uuid,uuid,uuid)', '0fc4098c7606df2810d9d8b2c576574f'),
            ('student_submit._rec_ctx(text,uuid,uuid,boolean)', 'af227b8472e234dae1c8fe28c7a088c4'),
            ('student_submit._send_begin(text,text,uuid,uuid,jsonb,text,text,uuid,integer)', '9e4845f1eda68dff37df47d567a1a6e9'),
            ('student_submit._session_classes(uuid)', '92eb84de662304124deb198baa75111e'),
            ('student_submit._team_begin(text,uuid,uuid,text,text,boolean)', 'f7243c37c784638e68df2405843da84f'),
            ('student_submit.bulletins(text,uuid,text)', '4753e0fa8727403e1311be6c224fd025'),
            ('student_submit.feedback(text,uuid,text)', 'ff46772bb32a57893dd6c772674862de'),
            ('student_submit.group_file_links(text,uuid,uuid,text)', '6d1929668e5c32090062fbd1025e0699'),
            ('student_submit.group_work(text,uuid,text)', 'fd39a0807e49ab3e6f68860d0e78ee2f'),
            ('student_submit.handout_file(text,uuid,uuid,text)', '09910f172f6403ac3a15bea4e1b49511'),
            ('student_submit.handout_links(text,uuid,uuid,text)', '410877d7e4d5b860b8dadb4c1b185f3c'),
            ('student_submit.handout_original(text,uuid,uuid,text)', '65e00c70081b1234c60679087c117fbe'),
            ('student_submit.markup(text,uuid,uuid,text)', '1f69bf8267b08267fa11b45afdca173f'),
            ('student_submit.page(text,uuid,text)', '446c4bba14ce21ba775f453fa6b4ed34'),
            ('student_submit.seen(text,uuid,uuid[],text)', 'f779f7dacc79d5ce24b3238a8d2802a2'),
            ('student_submit.send_finish(text,uuid,uuid,jsonb,text)', 'f9a5a0b8a32f4f4d11e8a0715472db6a'),
            ('student_submit.work(text,uuid,text)', '89bd4942f234874ffa251267729d8cb3'),
            ('student_submit.writing(text,uuid,uuid,text)', 'b5b6fcfabea4d3b278b4e04e32269ed7'),
            ('student_submit.writing_save(text,uuid,uuid,jsonb,integer,text)', 'be98cfa8f342ffb87d3453ca39d6bd6c'),
            -- Relied on, not changed.
            ('student_submit._listed(assessment,date)', '2ac03ef178fe39c1189a993d2d33915f'),
            ('student_submit._work_window(uuid)', '6925d6c8507b6db538f977460df9793a')
  ) as v(fn, expected)
 where v.expected is distinct from coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent');
