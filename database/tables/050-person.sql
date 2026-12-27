-- A person, once for each teacher who keeps them, whichever of that teacher's classes they are in: a name put right in one
-- class is right in the others. They are in a class through fv.student, and gone when the last of those is deleted.
create table fv.person (
    id             uuid        primary key,
    teacher_id     uuid        not null references fv.teacher (id) on delete cascade,
    first_name     text        not null check (btrim(first_name) <> ''),
    last_name      text,
    preferred_name text,
    pronouns       text,
    school_number  text,       -- their school's number for them
    born           date,
    created_at     timestamptz not null default now(),
    gone_at        timestamptz -- set when the change that made them is undone; nothing reads it
);
create index person_by_teacher on fv.person (teacher_id);
