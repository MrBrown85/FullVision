-- A rubric, its rows (criteria) and the boxes to tick in them. Deleted, each is only gone (gone_at): the marks on it stay,
-- and come back with it.
create table fv.rubric (
    id           uuid        primary key,
    class_id     uuid        not null references fv.class (id) on delete cascade,
    name         text        not null check (btrim(name) <> ''),
    style        text        not null default 'standard' check (style in ('standard', 'advanced', 'single_point')),
    -- Levels of its own, 2 to 6, the lowest first; null: the four every class has.
    levels       jsonb       check (jsonb_typeof(levels) = 'array' and jsonb_array_length(levels) between 2 and 6),
    competencies uuid[]      not null default '{}',  -- those the whole rubric is about
    comments     text[]      not null default '{}',  -- the teacher's, to give again
    copy_group   uuid,                               -- shared with its copies in the teacher's other classes
    position     integer     not null default 0,     -- the order they were made in
    gone_at      timestamptz,
    number       bigint      not null default 0,
    unique (id, class_id)
);
create index rubric_by_class on fv.rubric (class_id);

create table fv.criterion (
    id           uuid        primary key,
    class_id     uuid        not null,
    rubric_id    uuid        not null,
    -- In a copy of a rubric, the row it was first copied from. Marks are kept under that one, so work moved to a copy
    -- keeps its marks, a late one from a device that never heard of the copy too, and no mark is ever moved.
    copy_of      uuid,
    name         text        not null default '',
    words        jsonb       check (jsonb_typeof(words) = 'object'),   -- what each level looks like, by level
    points       jsonb       check (jsonb_typeof(points) = 'object'),  -- what each is worth; null: 4, 3, 2 and 1
    weight       numeric     not null default 1 check (weight >= 0),
    competencies uuid[]      not null default '{}',
    comments     jsonb       check (jsonb_typeof(comments) = 'array'),
    is_each      boolean     not null default false,  -- on pair or group work, it starts graded for each student
    position     integer     not null default 0,
    gone_at      timestamptz,
    number       bigint      not null default 0,
    unique (id, class_id),
    foreign key (rubric_id, class_id) references fv.rubric (id, class_id) on delete cascade,
    foreign key (copy_of, class_id) references fv.criterion (id, class_id)
);
create index criterion_by_rubric on fv.criterion (rubric_id, class_id);
create index criterion_by_class on fv.criterion (class_id);
create index criterion_by_first on fv.criterion (copy_of, class_id) where copy_of is not null;

-- A box to tick under one level of a criterion.
create table fv.checkbox (
    id           uuid        primary key,
    class_id     uuid        not null,
    criterion_id uuid        not null,
    copy_of      uuid,       -- as a criterion's
    level        smallint    not null check (level between 1 and 6),
    label        text        not null,
    position     integer     not null default 0,
    gone_at      timestamptz,
    number       bigint      not null default 0,
    unique (id, class_id),
    foreign key (criterion_id, class_id) references fv.criterion (id, class_id) on delete cascade,
    foreign key (copy_of, class_id) references fv.checkbox (id, class_id)
);
create index checkbox_by_criterion on fv.checkbox (criterion_id, class_id);
create index checkbox_by_class on fv.checkbox (class_id);
create index checkbox_by_first on fv.checkbox (copy_of, class_id) where copy_of is not null;
