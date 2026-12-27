-- What a class's work is sorted by, and what proficiency is judged on. Words as in GLOSSARY.md.
create table fv.category (
    id       uuid    primary key,
    class_id uuid    not null references fv.class (id) on delete cascade,
    name     text    not null check (btrim(name) <> ''),
    weight   numeric not null default 0 check (weight between 0 and 100),
    -- Whether its scores are added up as points or averaged as percents.
    counting text    not null default 'points' check (counting in ('points', 'percent')),
    position integer not null default 0,
    gone_at  timestamptz,
    number   bigint  not null default 0,
    unique (id, class_id)
);
create index category_by_class on fv.category (class_id);

create table fv.unit (
    id       uuid    primary key,
    class_id uuid    not null references fv.class (id) on delete cascade,
    name     text    not null check (btrim(name) <> ''),
    colour   text    check (colour ~ '^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$'),
    position integer not null default 0,
    gone_at  timestamptz,
    number   bigint  not null default 0,
    unique (id, class_id)
);
create index unit_by_class on fv.unit (class_id);

-- One BC course of a class. A combined class has several.
create table fv.course (
    id       uuid    primary key,
    class_id uuid    not null references fv.class (id) on delete cascade,
    name     text    not null check (btrim(name) <> ''),
    colour   text    check (colour ~ '^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$'),
    position integer not null default 0,
    gone_at  timestamptz,
    number   bigint  not null default 0,
    unique (id, class_id)
);
create index course_by_class on fv.course (class_id);

create table fv.folder (
    id       uuid    primary key,
    class_id uuid    not null references fv.class (id) on delete cascade,
    name     text    not null check (btrim(name) <> ''),
    colour   text    check (colour ~ '^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$'),
    -- Its competencies are averaged first, and count as one.
    is_one   boolean not null default true,
    position integer not null default 0,
    gone_at  timestamptz,
    number   bigint  not null default 0,
    unique (id, class_id)
);
create index folder_by_class on fv.folder (class_id);

-- Removed from its class it is only gone: its marks stay, and come back with it.
create table fv.competency (
    id        uuid    primary key,
    class_id  uuid    not null references fv.class (id) on delete cascade,
    name      text    not null check (btrim(name) <> ''),
    code      text,
    words     text,
    source    text,   -- the Ministry's words, when they came from the bank
    i_can     text[]  not null default '{}',
    heading   text,
    bank_id   text,
    colour    text    check (colour ~ '^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$'),
    course_id uuid,
    folder_id uuid,
    position  integer not null default 0,
    gone_at   timestamptz,
    number    bigint  not null default 0,
    unique (id, class_id),
    foreign key (course_id, class_id) references fv.course (id, class_id) on delete set null (course_id),
    foreign key (folder_id, class_id) references fv.folder (id, class_id) on delete set null (folder_id)
);
create index competency_by_class on fv.competency (class_id);
create index competency_by_course on fv.competency (course_id, class_id) where course_id is not null;
create index competency_by_folder on fv.competency (folder_id, class_id) where folder_id is not null;
