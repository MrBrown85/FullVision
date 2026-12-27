-- A piece of work. Deleted, it is only gone (gone_at), with everything on it. What it is about is kept as it was chosen: a
-- rubric or competency since deleted counts for nothing until it comes back.
create table fv.assessment (
    id             uuid        primary key,
    class_id       uuid        not null references fv.class (id) on delete cascade,
    title          text        not null check (btrim(title) <> ''),
    description    text,
    category_id    uuid,
    unit_id        uuid,
    -- Null only on work from before, which counts from the day a mark was first given on it.
    assigned       date,
    due            date,
    is_draft       boolean     not null default false,
    position       integer     not null default 0,
    copy_group     uuid,       -- shared with its copies in the teacher's other classes

    scoring        text        not null check (scoring in ('levels', 'points', 'complete', 'reading')),
    max_points     numeric     check (max_points > 0 and max_points <= 100000),
    rubric_id      uuid,
    competencies   uuid[]      not null default '{}',
    core           text[]      not null default '{}'
                               check (core <@ array['COM', 'COL', 'CT', 'CRT', 'PPI', 'PAR', 'SAR']),
    kind           text,       -- "written", or a word of the teacher's own
    factor         numeric     not null default 1 check (factor >= 0),
    shows_factored boolean     not null default false,

    way            text        not null default 'alone' check (way in ('alone', 'pair', 'group')),
    groups         jsonb       check (jsonb_typeof(groups) = 'array'),  -- lists of students
    group_count    smallint    check (group_count between 1 and 100),
    left_out       uuid[]      not null default '{}',
    each_student   uuid[]      not null default '{}',  -- rows graded for each student, not for the group
    self_groups    text        not null default 'no' check (self_groups in ('no', 'yes', 'ok')),
    self_group_max smallint    check (self_group_max between 2 and 100),

    -- What students may send in, if anything.
    takes          text[]      not null default '{}'
                               check (takes <@ array['photos', 'files', 'writing', 'recording', 'link']),
    recording_minutes smallint check (recording_minutes between 1 and 600),  -- how long one is to be, for a guide only
    recording_per  text        not null default 'all' check (recording_per in ('all', 'each')),  -- the whole group, or each student
    after_due      text        not null default 'keep' check (after_due in ('keep', 'until', 'stop', 'term')),
    accept_until   date,
    group_work     text        not null default 'each' check (group_work in ('each', 'group')),
    shows_markup   boolean     not null default true,
    quiz           jsonb       check (fv.is_quiz(quiz)),  -- a quiz's settings; null: it is not one
    fixes_closed   date,                                  -- the day everyone was given the answers: corrections are over

    -- When the change that made it was made: of two on one day, the later made counts later in a grade.
    created_at     timestamptz not null default now(),
    gone_at        timestamptz,
    number         bigint      not null default 0,
    unique (id, class_id),
    foreign key (category_id, class_id) references fv.category (id, class_id) on delete set null (category_id),
    foreign key (unit_id, class_id) references fv.unit (id, class_id) on delete set null (unit_id),
    foreign key (rubric_id, class_id) references fv.rubric (id, class_id) on delete set null (rubric_id)
);
create index assessment_by_class on fv.assessment (class_id);
create index assessment_by_category on fv.assessment (category_id, class_id) where category_id is not null;
create index assessment_by_unit on fv.assessment (unit_id, class_id) where unit_id is not null;
create index assessment_by_rubric on fv.assessment (rubric_id, class_id) where rubric_id is not null;
