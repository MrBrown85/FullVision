-- One student on one competency, beside their marks: a goal, what they say of it, and the level the teacher set over the
-- one worked out. Each is put whole with when it was: {"words", "at"}, {"words", "confidence", "at"} and
-- {"level", "reason", "at"}. The reason is the teacher's own, and goes on nothing a family reads. The device makes the id
-- from the two, so two devices write on the same row.
create table fv.progress (
    id            uuid   primary key,
    class_id      uuid   not null,
    student_id    uuid   not null,
    competency_id uuid   not null,
    goal          jsonb  check (jsonb_typeof(goal) = 'object'),
    said          jsonb  check (jsonb_typeof(said) = 'object'),
    level         jsonb  check (level is null or coalesce(level->'level' in ('1', '2', '3', '4')
                                                          and btrim(level->>'reason') <> '', false)),
    gone_at       timestamptz,
    number        bigint not null default 0,
    unique (student_id, competency_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (competency_id, class_id) references fv.competency (id, class_id) on delete cascade
);
create index progress_by_class on fv.progress (class_id);
create index progress_by_competency on fv.progress (competency_id, class_id);

-- A student on BC's seven Core Competencies in one term, as they told their teacher: {"step", "words", "goal", "at"} for
-- each. No grade comes from it. Term 0: the class has no terms. The id is made from the student and the term.
create table fv.selfassessment (
    id         uuid     primary key,
    class_id   uuid     not null,
    student_id uuid     not null,
    term       smallint not null check (term between 0 and 6),
    com        jsonb    check (jsonb_typeof(com) = 'object'),
    col        jsonb    check (jsonb_typeof(col) = 'object'),
    ct         jsonb    check (jsonb_typeof(ct) = 'object'),
    crt        jsonb    check (jsonb_typeof(crt) = 'object'),
    ppi        jsonb    check (jsonb_typeof(ppi) = 'object'),
    par        jsonb    check (jsonb_typeof(par) = 'object'),
    sar        jsonb    check (jsonb_typeof(sar) = 'object'),
    gone_at    timestamptz,
    number     bigint   not null default 0,
    unique (student_id, term),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade
);
create index selfassessment_by_class on fv.selfassessment (class_id);
