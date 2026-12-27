-- Whether the person calling may do this in the class: 'view' or 'edit'. Every function in public that names a class asks
-- it first. A deleted class is nobody's.
create function fv.may(p_class uuid, p_what text) returns boolean
language sql stable set search_path = '' as $$
    select exists (
        select 1 from fv.class_adult a join fv.class c on c.id = a.class_id
         where a.class_id = p_class and a.teacher_id = (select auth.uid()) and c.deleted_at is null
           and (p_what = 'view' or p_what = 'edit' and a.role in ('owner', 'edit')))
$$;
