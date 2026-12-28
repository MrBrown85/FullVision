-- What is a teacher's own and in no class. It is kept in a place of theirs, made at their first sign-in: a row of fv.class
-- under the teacher's own id, which no list of classes has. So it is saved, undone and sent as everything else is. The key to
-- fv.teacher keeps these out of a real class.

-- A sentence to start an observation with, and what it sets.
create table fv.starter (
    id       uuid    primary key,
    class_id uuid    not null references fv.class (id) on delete cascade references fv.teacher (id) on delete cascade,
    words    text    not null check (btrim(words) <> ''),
    type     text    check (type in ('strength', 'growth', 'concern', 'note')),
    context  text,
    tags     text[]  not null default '{}',
    position integer not null default 0,
    gone_at  timestamptz,
    number   bigint  not null default 0
);
create index starter_by_class on fv.starter (class_id);

-- A sentence kept for report comments, with blanks for a student's own facts, and when to offer it.
create table fv.sentence (
    id        uuid    primary key,
    class_id  uuid    not null references fv.class (id) on delete cascade references fv.teacher (id) on delete cascade,
    words     text    not null check (btrim(words) <> '' and char_length(words) <= 400),
    slots     text[]  not null default '{}',
    condition jsonb   not null default '{}' check (jsonb_typeof(condition) = 'object'),
    uses      integer not null default 0 check (uses >= 0),
    created_at timestamptz not null default now(),
    gone_at   timestamptz,
    number    bigint  not null default 0
);
create index sentence_by_class on fv.sentence (class_id);

-- What one level of a competency means, in the teacher's words. The id is made from the teacher, the key and the level.
create table fv.wording (
    id       uuid     primary key,
    class_id uuid     not null references fv.class (id) on delete cascade references fv.teacher (id) on delete cascade,
    key      text     not null check (char_length(key) between 1 and 400),
    level    smallint not null check (level between 1 and 4),
    words    text     check (char_length(words) <= 2000),
    gone_at  timestamptz,
    number   bigint   not null default 0,
    unique (class_id, key, level)
);

-- How the teacher likes a screen, by name. The page says what each means. The id is made from the teacher and the name.
create table fv.preference (
    id       uuid   primary key,
    class_id uuid   not null references fv.class (id) on delete cascade references fv.teacher (id) on delete cascade,
    key      text   not null check (char_length(key) between 1 and 200),
    put      jsonb,
    gone_at  timestamptz,
    number   bigint not null default 0,
    unique (class_id, key)
);
