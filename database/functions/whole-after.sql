-- Marks removed for good (with their student, their work or their row) leave nothing a device could be told of one by one,
-- so every device takes the class again.
create function fv.marks_were_removed() returns trigger
language plpgsql set search_path = '' as $$
begin
    update fv.class_log l set number = l.number + 1, whole_after = l.number + 1
     where l.class_id in (select g.class_id from gone g);
    return null;
end;
$$;
create trigger marks_were_removed after delete on fv.mark_part
    referencing old table as gone for each statement execute function fv.marks_were_removed();
