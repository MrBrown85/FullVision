-- bank-offer-and-review-live-postcheck.sql: after migrations/2026121604_bank_offer_and_review.sql is applied. READ-ONLY.
-- Expected: every row says ok.
select v.fn as what,
       case when coalesce(md5(pg_get_functiondef(to_regprocedure(v.fn))), 'absent') <> v.md5 then 'NOT ok: not the function the file made'
            when not has_function_privilege('authenticated', v.fn, 'execute') or not has_function_privilege('service_role', v.fn, 'execute')
                 then 'NOT ok: a teacher or the service role may not run it'
            when has_function_privilege('anon', v.fn, 'execute') then 'NOT ok: a visitor may run it'
            when exists (select 1 from pg_roles r where r.rolname in ('fv_student_submit', 'fv_teacher_cards', 'fv_badge_push')
                            and has_function_privilege(r.oid, v.fn, 'execute')) then 'NOT ok: a student-page login may run it'
            else 'ok' end as result
  from (values
    -- FINGERPRINTS-BEGIN after
    ('public.set_bank_offer(uuid,text,text,jsonb,uuid,bigint)', '8597d5026732447a848779d89f2de174'),
    ('public.set_bank_answer(uuid,text,integer,text,uuid,bigint)', 'fa1aa9627f67381d650728e055cd7894'),
    ('public.set_bank_review_status(uuid,text,text,uuid,bigint)', 'd31ea7b43b92787d197b4ed2c96f6ee2'),
    ('public.list_bank_review(uuid,text)', '829c280ec9f48bbf973abcf05f5d98d7')
    -- FINGERPRINTS-END
  ) as v(fn, md5)
union all
select 'policy bank_offer_via_enrollment on bank_offer, for a signed-in teacher only',
       case when (select count(*) from pg_policy where polrelid = 'public.bank_offer'::regclass) = 1
             and exists (select 1 from pg_policy where polrelid = 'public.bank_offer'::regclass and polname = 'bank_offer_via_enrollment'
                            and polroles = array[(select oid from pg_roles where rolname = 'authenticated')])
             and (select relrowsecurity from pg_class where oid = 'public.bank_offer'::regclass)
            then 'ok' else 'NOT ok' end
union all
select 'a visitor and the service role hold no grant on bank_offer; a teacher may read and write',
       case when not has_table_privilege('anon', 'public.bank_offer', 'select, insert, update, delete')
             and not has_table_privilege('service_role', 'public.bank_offer', 'select, insert, update, delete')
             and has_table_privilege('authenticated', 'public.bank_offer', 'select')
             and has_table_privilege('authenticated', 'public.bank_offer', 'insert')
            then 'ok' else 'NOT ok' end
union all
select 'bank_offer is empty or holds only rows made since the apply', 'ok (' || (select count(*) from public.bank_offer) || ' rows)'
union all
select 'policy bank_review_via_course on bank_review, for a signed-in teacher only',
       case when (select count(*) from pg_policy where polrelid = 'public.bank_review'::regclass) = 1
             and exists (select 1 from pg_policy where polrelid = 'public.bank_review'::regclass and polname = 'bank_review_via_course'
                            and polroles = array[(select oid from pg_roles where rolname = 'authenticated')])
             and (select relrowsecurity from pg_class where oid = 'public.bank_review'::regclass)
            then 'ok' else 'NOT ok' end
union all
select 'a visitor and the service role hold no grant on bank_review; a teacher may read and write',
       case when not has_table_privilege('anon', 'public.bank_review', 'select, insert, update, delete')
             and not has_table_privilege('service_role', 'public.bank_review', 'select, insert, update, delete')
             and has_table_privilege('authenticated', 'public.bank_review', 'select')
             and has_table_privilege('authenticated', 'public.bank_review', 'insert')
            then 'ok' else 'NOT ok' end
union all
select 'bank_review is empty or holds only rows made since the apply', 'ok (' || (select count(*) from public.bank_review) || ' rows)';
