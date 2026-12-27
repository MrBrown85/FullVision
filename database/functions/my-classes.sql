-- The classes the person calling has a place in, deleted ones too, each with its own fields and what they may do there.
create function public.my_classes() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
    return (select coalesce(jsonb_agg(fv.thing_out('class', to_jsonb(c)) || jsonb_build_object('role', a.role)), '[]')
              from fv.class_adult a join fv.class c on c.id = a.class_id
             where a.teacher_id = (select auth.uid()) and c.id <> a.teacher_id);
end;
$$;
revoke all on function public.my_classes() from public, anon;
grant execute on function public.my_classes() to authenticated;

-- A class nobody has yet, sent by the device it was made on, is its sender's. It starts as gone, and the change that
-- makes it brings it here, so undoing that change takes it away again.
create function fv.class_begin(p_class uuid, p_me uuid, p_changes jsonb) returns void
language plpgsql set search_path = '' as $$
declare
    _edits jsonb;
begin
    -- Nor is a teacher's own place anyone's to begin: functions/me.sql makes it.
    if exists (select 1 from fv.class where id = p_class) or exists (select 1 from fv.teacher where id = p_class) then
        return;
    end if;
    select jsonb_object_agg(e->>'part', e->'put') into _edits
      from jsonb_array_elements(p_changes) c, jsonb_array_elements(c->'edits') e
     where e->>'thing' = 'class' and e->>'id' = p_class::text;
    if _edits->'here' is distinct from 'true' or coalesce(btrim(_edits->>'name'), '') = '' then return; end if;
    insert into fv.class (id, name, gone_at) values (p_class, left(_edits->>'name', 200), now()) on conflict do nothing;
    if found then insert into fv.class_adult (class_id, teacher_id, role) values (p_class, p_me, 'owner'); end if;
end;
$$;
