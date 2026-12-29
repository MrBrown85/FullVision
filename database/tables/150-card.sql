-- The printed cards that open a student's page. A card's code is never here, only its tag: made from the code with a key
-- this database doesn't have, so nobody who reads the table can open a page with it. Today's cards come over tag and all,
-- and go on working. One card a student is live; a new one stops it.
create table fv.card (
    id           uuid        primary key,
    class_id     uuid        not null,
    student_id   uuid        not null,
    seq          smallint    not null check (seq >= 1),  -- this student's first, second, third
    code_tag     text        unique check (code_tag ~ '^[0-9a-f]{64}$'),
    -- The card's own password's tag, for a student with no birthday or number to be asked for.
    password_tag text        check (password_tag ~ '^[0-9a-f]{64}$'),
    key_id       text        check (key_id ~ '^[0-9a-f]{8}$'),
    -- Its last day, unless the class's Cards Work Until says another.
    works_until  date        not null,
    made_at      timestamptz not null default now(),
    printed_at   timestamptz,
    opened_at    timestamptz,
    stopped_at   timestamptz,
    locked_at    timestamptz,
    wrong_tries  integer       not null default 0,       -- in a row
    wrong_times  timestamptz[] not null default '{}',    -- each wrong try of the last 7 days
    unique (student_id, seq),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    check (stopped_at is not null or (code_tag is not null and key_id is not null))
);
create unique index card_live on fv.card (student_id) where stopped_at is null;
create index card_by_class on fv.card (class_id);

-- The key the cards were last made or opened with, by its id. A card made with another has to be made again.
create table fv.card_key (
    is_only boolean primary key default true check (is_only),
    key_id  text    not null check (key_id ~ '^[0-9a-f]{8}$')
);
