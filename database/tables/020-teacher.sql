create table fv.teacher (
    id         uuid        primary key,  -- their sign-in's. No key to it: that would take everything the moment a sign-in is deleted
    name       text        not null default '',
    created_at timestamptz not null default now(),
    gone_at    timestamptz  -- when the operator deleted their account: 30 days later all of it goes (functions/clear-out.sql)
);
