-- Whether the person calling may do this in the class: 'view' or 'edit'. Every function in public that names a class asks
-- it first. A class in Recently Deleted still has its adults: marks waiting on a device land in it, and it can come back.
create function fv.may(p_class uuid, p_what text) returns boolean
language sql stable set search_path = '' as $$
    select exists (
        select 1 from fv.class_adult a
         where a.class_id = p_class and a.teacher_id = (select auth.uid())
           and (p_what = 'view' or p_what = 'edit' and a.role in ('owner', 'edit')))
$$;

-- Whose the class is, and so whose its students are.
create function fv.class_owner(p_class uuid) returns uuid
language sql stable set search_path = '' as $$
    select teacher_id from fv.class_adult where class_id = p_class and role = 'owner'
$$;
