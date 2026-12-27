-- A person, once for each teacher who keeps them, whichever of that teacher's classes they are in.
create table fv.student (
    id             uuid        primary key,
    teacher_id     uuid        not null references fv.teacher (id) on delete cascade,
    first_name     text        not null,
    last_name      text,
    preferred_name text,
    created_at     timestamptz not null default now()
);
create index student_by_teacher on fv.student (teacher_id);
