create table fv.teacher (
    id         uuid        primary key references auth.users (id) on delete cascade,
    name       text        not null default '',
    created_at timestamptz not null default now()
);
