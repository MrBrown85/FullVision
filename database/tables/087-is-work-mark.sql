-- Whether this can be in one of the parts of a mark that are about a quiz or a revision (110-mark-part.sql).
create function fv.is_work_mark(p_part text, p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
    return coalesce(case p_part
        when 'assessed' then
            case when p ? 'level' then not p ? 'points' and (p->>'level')::integer between 1 and 4
                 else (p->>'points')::numeric between 0 and 100 end
        when 'review' then
            case when p->>'reason' in ('changed', 'answer') then (p->>'points')::numeric between 0 and 100
                 else p->>'reason' in ('right', 'out') and not p ? 'points' end
        when 'remark' then
            char_length(btrim(p->>'text')) between 1 and 1000 and jsonb_typeof(p->'onlyMe') = 'boolean'
        when 'writeOn' then (p #>> '{}')::date between '2000-01-01' and '2100-12-31'
        when 'quiz' then
            (p->>'try')::uuid is not null and jsonb_typeof(p->'questions') = 'object'
            and (p->>'earned')::numeric between 0 and (p->>'possible')::numeric and (p->>'possible')::numeric <= 10000
            and not exists (select 1 from jsonb_each(p->'questions') q
                             where q.key::uuid is null or (q.value->>'earned')::numeric is null
                                or coalesce(q.value->>'result', '')
                                   not in ('right', 'partly', 'wrong', 'waiting', 'out', 'level'))
        when 'wrote' then jsonb_typeof(p) = 'object'
        when 'revision' then
            char_length(p->>'whatToFix') <= 2000 and (p->>'version')::integer >= 0
            and jsonb_typeof(p->'criteria') = 'array' and jsonb_typeof(p->'isDone') = 'boolean'
            and (p->>'reviseBy' is null or (p->>'reviseBy')::date is not null)
    end, false);
exception when data_exception then
    return false;
end;
$$;
