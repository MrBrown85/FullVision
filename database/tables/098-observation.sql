-- What a teacher noticed about one student. One written about several is a row for each. No student's page reads any of it.
create table fv.observation (
    id            uuid        primary key,
    class_id      uuid        not null,
    student_id    uuid        not null,
    words         text        not null check (btrim(words) <> ''),
    type          text        check (type in ('strength', 'growth', 'concern', 'note')),
    context       text,       -- 'small-group'; 'reflection': saved from what the student wrote
    tags          text[]      not null default '{}',
    day           date,       -- the day it was noticed
    assessment_id uuid,       -- the work it is about
    competency_id uuid,       -- and the competency
    starter       uuid,       -- the sentence it began with, which counts how often each is used
    created_at    timestamptz not null default now(),
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete set null (assessment_id),
    foreign key (competency_id, class_id) references fv.competency (id, class_id) on delete set null (competency_id)
);
create index observation_by_student on fv.observation (student_id, class_id);
create index observation_by_class on fv.observation (class_id);
create index observation_by_assessment on fv.observation (assessment_id, class_id) where assessment_id is not null;
create index observation_by_competency on fv.observation (competency_id, class_id) where competency_id is not null;
create index observation_by_starter on fv.observation (starter) where starter is not null;

-- What was done about it since.
create table fv.followup (
    id             uuid        primary key,
    class_id       uuid        not null,
    observation_id uuid        not null,
    kind           text        check (kind in ('called_home', 'spoke_with_student', 'still_happening', 'resolved')),
    words          text        not null default '',
    created_at     timestamptz not null default now(),
    gone_at        timestamptz,
    number         bigint      not null default 0,
    check (kind is not null or btrim(words) <> ''),
    foreign key (observation_id, class_id) references fv.observation (id, class_id) on delete cascade
);
create index followup_by_observation on fv.followup (observation_id, class_id);
create index followup_by_class on fv.followup (class_id);

-- What a student sent back about the feedback on one piece of work, and the teacher's two answers, {"words", "at"}. Each
-- answer is given once (functions/thing-land.sql). The rest is the student's, and no device changes it.
create table fv.feedback (
    id               uuid        primary key,
    class_id         uuid        not null,
    student_id       uuid        not null,
    assessment_id    uuid        not null,
    makes_sense      boolean     not null,
    question         text,
    plan             text,
    plan_at          timestamptz,
    went_well        text,
    sent_at          timestamptz not null,
    answer           jsonb       check (char_length(btrim(answer->>'words')) between 1 and 2000),
    answer_seen_at   timestamptz,
    makes_sense_now  boolean,
    followup         text,       -- one more question
    followup_at      timestamptz,
    followup_answer  jsonb       check (char_length(btrim(followup_answer->>'words')) between 1 and 2000),
    followup_seen_at timestamptz,
    gone_at          timestamptz,
    number           bigint      not null default 0,
    unique (student_id, assessment_id),
    check (followup_answer is null or followup is not null),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index feedback_by_class on fv.feedback (class_id);
create index feedback_by_assessment on fv.feedback (assessment_id, class_id);
