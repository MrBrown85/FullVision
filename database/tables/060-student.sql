-- A student: a person's place in one class. Marks, work and cards hang from it. Withdrawn, it is only gone (gone_at): all
-- of it stays, and comes back with it. The same person may be in a class twice, when two devices each added them: neither
-- place's marks are lost, and the teacher withdraws one.
create table fv.student (
    id           uuid        primary key,
    class_id     uuid        not null references fv.class (id) on delete cascade,
    person_id    uuid        not null references fv.person (id) on delete cascade,
    position     integer     not null default 0,
    designations text[]      not null default '{}',  -- the Ministry's codes, and the language supports
    is_flagged   boolean     not null default false,
    show_overall boolean,                            -- Show Overall Grade on their page; null: as the class has it
    page_paused  boolean     not null default false,
    note         text,                               -- the teacher's own, about them
    created_at   timestamptz not null default now(),  -- when they were put in the class
    gone_at      timestamptz,
    number       bigint      not null default 0,
    unique (id, class_id)
);
create index student_by_class on fv.student (class_id);
create index student_by_person on fv.student (person_id);
