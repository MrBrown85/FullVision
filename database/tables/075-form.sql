-- A reflection form students answer on their page: About Me, one for a report, or a teacher's own. A Goal Check-In rides
-- on another form, and is answered with it.
create table fv.form (
    id           uuid        primary key,
    class_id     uuid        not null references fv.class (id) on delete cascade,
    kind         text        not null default 'custom' check (kind in ('about_me', 'core_reflection', 'goal_checkin', 'custom')),
    title        text        not null check (btrim(title) <> '' and char_length(title) <= 300),
    about        text,
    report       smallint    check (report between 1 and 6),
    template     text,       -- the ready-made one it began as
    parent_id    uuid,       -- the form it rides on
    opens        date,
    closes       date,
    is_on        boolean     not null default false,
    family_words text,       -- what the teacher may send home about it
    created_at   timestamptz not null default now(),
    gone_at      timestamptz,
    number       bigint      not null default 0,
    unique (id, class_id),
    check (parent_id <> id),
    foreign key (parent_id, class_id) references fv.form (id, class_id) on delete cascade
);
create index form_by_class on fv.form (class_id);
create index form_by_parent on fv.form (parent_id, class_id) where parent_id is not null;

-- One question. Taken out of its form it is only gone, so the answers given to it can still be read.
create table fv.ask (
    id           uuid    primary key,
    class_id     uuid    not null,
    form_id      uuid    not null,
    words        text    not null default '',
    kind         text    not null check (kind in ('text', 'short_set', 'scale4', 'choice', 'goal_status', 'core_pick',
                                                  'rating', 'date', 'ranking', 'likert', 'section')),
    options      jsonb   not null default '{}' check (jsonb_typeof(options) = 'object'),
    cores        text[]  not null default '{}',
    repeated     text,       -- the same name in every form that asks it again
    is_private   boolean not null default false,  -- between the student and their teacher
    translations jsonb   not null default '{}' check (jsonb_typeof(translations) = 'object'),
    position     integer not null default 0,
    gone_at      timestamptz,
    number       bigint  not null default 0,
    foreign key (form_id, class_id) references fv.form (id, class_id) on delete cascade
);
create index ask_by_form on fv.ask (form_id, class_id);
create index ask_by_class on fv.ask (class_id);

-- What one student sent, whole: {"<question>": {"num", "text", "json"}}. They send a form once, and no device changes it.
create table fv.reply (
    id         uuid        primary key,
    class_id   uuid        not null,
    form_id    uuid        not null,
    student_id uuid        not null,
    answers    jsonb       not null check (jsonb_typeof(answers) = 'object'),
    sent_at    timestamptz not null,
    gone_at    timestamptz,
    number     bigint      not null default 0,
    unique (form_id, student_id),
    foreign key (form_id, class_id) references fv.form (id, class_id) on delete cascade,
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade
);
create index reply_by_student on fv.reply (student_id, class_id);
create index reply_by_class on fv.reply (class_id);
