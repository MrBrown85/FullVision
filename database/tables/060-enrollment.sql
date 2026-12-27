-- A student's place in one class. Marks hang from it.
create table fv.enrollment (
    id           uuid        primary key,
    class_id     uuid        not null references fv.class (id) on delete cascade,
    student_id   uuid        not null references fv.student (id) on delete cascade,
    position     integer     not null default 0,
    enrolled_at  timestamptz not null default now(),
    withdrawn_at timestamptz,
    unique (class_id, student_id),
    unique (id, class_id)
);
create index enrollment_by_student on fv.enrollment (student_id);
