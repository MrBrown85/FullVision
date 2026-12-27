create table fv.class (
    id           uuid        primary key,
    name         text        not null check (btrim(name) <> ''),
    grade_level  text,
    time_zone    text        not null default 'America/Vancouver',
    student_page boolean     not null default false,
    -- When a student sees a grade: once the teacher returns it, or as soon as it is saved.
    returns      text        not null default 'on_save' check (returns in ('on_return', 'on_save')),
    created_at   timestamptz not null default now(),
    deleted_at   timestamptz
);
