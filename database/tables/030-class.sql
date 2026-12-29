-- A class and every setting of it. Like each thing a device may change (145-field.sql) it carries the number of the
-- change that last touched it, and gone_at: when it was deleted. It can come back until it is removed for good.
create table fv.class (
    id               uuid        primary key,
    class_id         uuid        not null generated always as (id) stored,
    name             text        not null check (btrim(name) <> '' and char_length(name) <= 200),
    grade_level      text,
    block            text        check (char_length(block) between 1 and 24),
    description      text,
    late_work        text,
    colour           text        check (colour ~ '^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$'),
    time_zone        text        not null default 'America/Vancouver',
    is_archived      boolean     not null default false,
    -- The BC courses it teaches, by their short names in the bank.
    courses          text[]      not null default '{}',
    -- The teacher's own words to tag an observation with, beside FullVision's.
    tags             text[]      not null default '{}',
    terms            jsonb       check (fv.are_terms(terms)),

    grading_style    text        not null default 'proficiency' check (grading_style in ('proficiency', 'letter', 'both')),
    method           text        not null default 'average'
                                 check (method in ('average', 'median', 'mostRecent', 'highest', 'mode', 'decayingAvg')),
    decay            numeric     check (decay between 0 and 1),
    recent_limit     smallint    check (recent_limit between 1 and 20),
    level_order      text        not null default 'desc' check (level_order in ('asc', 'desc')),
    folders_as_one   boolean     not null default true,
    courses_equal    boolean     not null default false,
    scale            jsonb       check (jsonb_typeof(scale) = 'object'),
    type_weights     jsonb       check (jsonb_typeof(type_weights) = 'object'),
    round_percent    boolean,

    student_page     boolean     not null default false,
    -- When a student sees a grade: once the teacher returns it, or as soon as it is saved. Null: never chosen, on save.
    returns          text        check (returns in ('on_return', 'on_save')),
    cards_work_until date,
    send_work        boolean     not null default false,
    keep_photos      text        not null default 'end_of_year' check (keep_photos in ('end_of_year', 'end_of_term')),
    reflect          boolean     not null default false,
    show_overall     boolean     not null default false,
    report_setup     jsonb       check (jsonb_typeof(report_setup) = 'object'),  -- what Print Reports prints, and how

    created_at       timestamptz not null default now(),
    -- When a device last asked for it, to the day (functions/exchange.sql). A year later its photos go (clear-out.sql).
    opened_at        timestamptz not null default now(),
    gone_at          timestamptz,
    number           bigint      not null default 0
);
