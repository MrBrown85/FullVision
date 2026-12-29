-- One row for each class: the number its last change took. Every writer locks it first, so numbers commit in order and a
-- device asking for "everything after N" misses nothing. whole_after: the last time rows were removed for good; a device
-- older than that takes the whole class again.
create table fv.class_log (
    class_id    uuid   primary key references fv.class (id) on delete cascade,
    number      bigint not null default 0,
    whole_after bigint not null default 0
);

-- A browser or phone, for one teacher: on a shared computer each teacher's is another.
create table fv.device (
    id         uuid primary key,
    teacher_id uuid not null references fv.teacher (id) on delete cascade
);
create index device_by_teacher on fv.device (teacher_id);

-- When a device's last change to a class was made, which keeps its changes there in the order they were made.
create table fv.device_class (
    device_id    uuid        not null references fv.device (id) on delete cascade,
    class_id     uuid        not null references fv.class (id) on delete cascade,
    last_made_at timestamptz not null default '-infinity',
    primary key (device_id, class_id)
);
create index device_class_by_class on fv.device_class (class_id);

-- Every change a device has sent, so one sent twice counts once and gets the answer it got before.
create table fv.change (
    id           uuid        primary key,
    class_id     uuid        not null references fv.class (id) on delete cascade,
    number       bigint,
    device_id    uuid        not null,
    made_by      uuid        not null,
    made_at      timestamptz not null,
    landed_at    timestamptz not null default clock_timestamp(),
    undoes       uuid,
    -- Undone, and not brought back since. What it did no longer stands.
    is_withdrawn boolean     not null default false,
    outcome      jsonb       not null,
    -- What was sent, kept when any of it did not land, so what a teacher typed can still be found.
    kept_body    jsonb,
    unique (class_id, number)
);
