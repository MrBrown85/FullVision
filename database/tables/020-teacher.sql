create table fv.teacher (
    id         uuid        primary key references auth.users (id) on delete cascade,
    name       text        not null default '',
    created_at timestamptz not null default now(),
    gone_at    timestamptz  -- when the operator deleted their account: 30 days later all of it goes (functions/clear-out.sql)
);
