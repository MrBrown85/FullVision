-- Undo for migrations/2026120504_quiz_own_total_copy.sql (2026-12-05). Not applied anywhere but a throwaway database.
--
-- Puts the four functions back word for word as live has them: each edit of the file reversed, then checked against
-- the md5 live had before it is written. No table or row is touched. After it a copy carries no own total again;
-- copies stored while the file was on keep an out_of key that nothing reads (and the next save of such a cell reads
-- as a change: undo only before any score has an own total). On a database without the file it changes nothing. It
-- stops with nothing changed if a function is neither live's nor the file's.
begin;
set local lock_timeout = '5s';
set local search_path = public, pg_temp;

do $stop$
declare
  _p    record;
  _def  text;
  _hits int;
  _md5  text;
begin
  for _p in
    select * from (values
            ('public._grade_copy(uuid,uuid)',
             '          where k.enrollment_id = p_enrollment_id and k.assessment_id = p_assessment_id));',
             '          where k.enrollment_id = p_enrollment_id and k.assessment_id = p_assessment_id))' || chr(10)
             || '    -- 2026120504: a points score''s own total, only when it has one.' || chr(10)
             || '    || coalesce((select jsonb_build_object(''out_of'', s.out_of)' || chr(10)
             || '                   from score s join assessment a on a.id = s.assessment_id and a.score_mode = ''points''' || chr(10)
             || '                  where s.enrollment_id = p_enrollment_id and s.assessment_id = p_assessment_id' || chr(10)
             || '                    and s.value is not null and s.out_of > 0), ''{}''::jsonb);'),
            ('public._grade_copy_in_use(jsonb,uuid)',
             '         where a.id = p_assessment_id) end;',
             '         where a.id = p_assessment_id)' || chr(10)
             || '        -- 2026120504: the own total, where the value is kept (points, no rubric).' || chr(10)
             || '        || coalesce((select jsonb_build_object(''out_of'', (p_copy->>''out_of'')::numeric)' || chr(10)
             || '                       from assessment a' || chr(10)
             || '                      where a.id = p_assessment_id and a.rubric_id is null and a.score_mode = ''points''' || chr(10)
             || '                        and jsonb_typeof(p_copy->''out_of'') = ''number'' and p_copy->>''value'' is not null), ''{}''::jsonb) end;'),
            ('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)',
             'from jsonb_array_elements_text(coalesce(p_copy->''checks'', ''[]''::jsonb)) x)) end;',
             'from jsonb_array_elements_text(coalesce(p_copy->''checks'', ''[]''::jsonb)) x))' || chr(10)
             || '        -- 2026120504: the own total stays.' || chr(10)
             || '        || case when jsonb_typeof(p_copy->''out_of'') = ''number'' then jsonb_build_object(''out_of'', p_copy->''out_of'') else ''{}''::jsonb end end;'),
            ('public.get_withdrawn_student_records(uuid)',
             '''score_mode'', a.score_mode, ''max_points'', a.max_points,',
             '''score_mode'', a.score_mode, ''max_points'', a.max_points, ''out_of'', sc.out_of,')
    ) as v(fn, find, with_)
  loop
    _md5 := coalesce(md5(pg_get_functiondef(to_regprocedure(_p.fn))), 'absent');
    if _md5 = (select b from (values ('public._grade_copy(uuid,uuid)','d6ae115df5d072e442a2a2a686e694f2'),('public._grade_copy_in_use(jsonb,uuid)','befe9f034ce927b2abdf8c8825c402bd'),('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)','9c161107ce8c9b37c7f7b785f8359d2d'),('public.get_withdrawn_student_records(uuid)','c0938a84a84fbff35e983a2138f69414')) x(f, b) where f = _p.fn) then
      continue;
    end if;
    if _md5 <> (select a from (values ('public._grade_copy(uuid,uuid)','77f76bb180db844fc54aaa93b3cfde2c'),('public._grade_copy_in_use(jsonb,uuid)','98aa8e4848203cde71dd22c9ecd48870'),('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)','bf620b383ca4d2137a7a079cf49cdf5e'),('public.get_withdrawn_student_records(uuid)','f0fcd70ecf38d2fdfd8dae40c60cdabf')) x(f, a) where f = _p.fn) then
      raise exception '% is neither live''s definition nor the file''s (md5 %). Nothing was changed.', _p.fn, _md5;
    end if;
    _def := pg_get_functiondef(to_regprocedure(_p.fn));
    _hits := (length(_def) - length(replace(_def, _p.with_, ''))) / length(_p.with_);
    if _hits <> 1 then
      raise exception '% has % matches for the edit of the file, expected 1. Nothing was changed.', _p.fn, _hits;
    end if;
    _def := replace(_def, _p.with_, _p.find);
    if md5(_def) <> (select b from (values ('public._grade_copy(uuid,uuid)','d6ae115df5d072e442a2a2a686e694f2'),('public._grade_copy_in_use(jsonb,uuid)','befe9f034ce927b2abdf8c8825c402bd'),('public._grade_copy_remap(jsonb,jsonb,jsonb,jsonb)','9c161107ce8c9b37c7f7b785f8359d2d'),('public.get_withdrawn_student_records(uuid)','c0938a84a84fbff35e983a2138f69414')) x(f, b) where f = _p.fn) then
      raise exception '% with the edit reversed is not live''s definition. Nothing was changed.', _p.fn;
    end if;
    execute _def;
  end loop;
end
$stop$;

commit;
