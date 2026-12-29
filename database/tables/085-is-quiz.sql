-- Whether these are a quiz's settings: a way for each to be, and a last day exactly when it stays open until one.
create function fv.is_quiz(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
    return p is null or jsonb_typeof(p) = 'object' and coalesce(
           (p->>'tries')::integer in (0, 1, 2) and p->>'counts' in ('best', 'latest')
       and p->>'shows' in ('grade', 'right', 'answers') and p->>'afterDue' in ('stop', 'until', 'keep', 'term')
       and (p->>'afterDue' = 'until') = ((p->>'openUntil')::date is not null)
       and coalesce(p->>'corrections', 'nothing') in ('nothing', 'half', 'all'), false);
exception when data_exception then
    return false;
end;
$$;
