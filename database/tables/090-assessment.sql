create table fv.assessment (
    id         uuid        primary key,
    class_id   uuid        not null references fv.class (id) on delete cascade,
    title      text        not null check (btrim(title) <> ''),
    -- What a score on it is.
    scoring    text        not null check (scoring in ('levels', 'points', 'complete', 'reading')),
    max_points numeric     check (max_points > 0 and max_points <= 100000),
    rubric_id  uuid,
    is_draft   boolean     not null default false,
    created_at timestamptz not null default now(),
    deleted_at timestamptz,
    unique (id, class_id),
    check (rubric_id is null or scoring = 'levels'),
    foreign key (rubric_id, class_id) references fv.rubric (id, class_id) on delete set null (rubric_id)
);
create index assessment_by_class on fv.assessment (class_id);
create index assessment_by_rubric on fv.assessment (rubric_id, class_id) where rubric_id is not null;

create table fv.assessment_competency (
    assessment_id uuid not null,
    competency_id uuid not null,
    class_id      uuid not null,
    primary key (assessment_id, competency_id),
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade,
    foreign key (competency_id, class_id) references fv.competency (id, class_id) on delete cascade
);
create index assessment_competency_by_competency on fv.assessment_competency (competency_id, class_id);
