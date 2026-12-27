-- Whether this is a teacher's mark on a page (ink, a tick, a cross, a note), or a comment pinned to a piece of writing
-- (from one character to another) or to a moment of a recording (in milliseconds), where a level given at that moment
-- (isMark) needs no words. Places on a page are 0 to 1, across and down. place: when it was made among those beside it, so
-- notes are numbered alike for the teacher and the student.
create function fv.is_markup(p jsonb, p_on_page boolean) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
    if jsonb_typeof(p) <> 'object' or octet_length(p::text) > 262144 or (p->>'place')::integer < 0 then return false; end if;
    if not p_on_page then
        return coalesce(char_length(btrim(p->>'text')) between case when p->>'at' <> '' and p->>'isMark' = 'true' then 0 else 1 end and 2000
           and ((p->>'start')::integer >= 0 and (p->>'end')::integer > (p->>'start')::integer
                or (p->>'at')::integer >= 0), false);
    end if;
    return coalesce(case
        when p->>'type' in ('tick', 'cross', 'note') then
            (p->>'x')::numeric between 0 and 1 and (p->>'y')::numeric between 0 and 1
            and (p->>'type' <> 'note' or char_length(btrim(p->>'text')) between 1 and 500)
        when p->>'type' in ('pen', 'highlight') then
            jsonb_array_length(p->'points') between 1 and 5000 and coalesce((p->>'width')::numeric, 0) between 0 and 0.2
            and not exists (select 1 from jsonb_array_elements(p->'points') x
                             where (x->>0)::numeric not between 0 and 1 or (x->>1)::numeric not between 0 and 1)
    end, false);
exception when data_exception then
    return false;
end;
$$;
