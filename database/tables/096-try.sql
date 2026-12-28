-- One student's try at a quiz. All of it is the student's but is_reopened: their teacher lets them go on with one after the quiz
-- has closed, or gives them another, empty until they open it. One reopened uses up none of the quiz's tries.
-- How it is marked is in parts of their mark (110-mark-part.sql).
create table fv.try (
    id            uuid        primary key,
    class_id      uuid        not null,
    student_id    uuid        not null,
    assessment_id uuid        not null,
    place         smallint    not null check (place >= 1),  -- the first, the second
    asked         jsonb       check (jsonb_typeof(asked) = 'object'),  -- the questions and choices, in the order shown
    answers       jsonb       not null default '{}' check (jsonb_typeof(answers) = 'object'),  -- by question
    fixes         jsonb       not null default '{}' check (jsonb_typeof(fixes) = 'object'),    -- corrections, by question
    started_at    timestamptz,
    sent_at       timestamptz,
    is_reopened   boolean     not null default false,
    shown         jsonb       not null default '{}',   -- the version of each question they first saw
    answered      jsonb       not null default '{}',   -- and the one each answer was given to
    changed       uuid[]      not null default '{}',   -- those answered before the teacher last changed them, when it was sent
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    unique (id, student_id, assessment_id),
    -- Once a student has opened it, it is never taken away.
    check (started_at is null or gone_at is null),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create unique index try_in_its_place on fv.try (student_id, assessment_id, place) where gone_at is null;
create index try_by_student on fv.try (student_id, class_id);
create index try_by_assessment on fv.try (assessment_id, class_id);
create index try_by_class on fv.try (class_id, number);
