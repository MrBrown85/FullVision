-- An account closed or kept is one time on both sides. fv.teacher has it (../stays/010-account.sql). Changed by hand on today's
-- row, the new side hears at once; changed on the new side, today's row follows: by the clock, and by the job that goes on after it.
create or replace function fv_move.teacher_closed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    update fv.teacher set gone_at = new.deleted_at where id = new.id and gone_at is distinct from new.deleted_at;
    return null;
end;
$$;
create or replace trigger closed after update of deleted_at on public.teacher
    for each row when (old.deleted_at is distinct from new.deleted_at) execute function fv_move.teacher_closed();

create or replace function fv_move.teachers_agree() returns void
language sql set search_path = '' as $$
    update public.teacher t set deleted_at = n.gone_at from fv.teacher n where t.id = n.id and t.deleted_at is distinct from n.gone_at;
$$;
