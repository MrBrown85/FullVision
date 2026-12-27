-- A class's No School days. `moves`: the work whose dates the day moved, each {"work", "from", "to"} with its due date and
-- when late work closes either side, so taking the day off puts back what is still where it was put. The device makes the
-- id from the class and the day.
create table fv.noschool (
    id       uuid   primary key,
    class_id uuid   not null references fv.class (id) on delete cascade,
    day      date   not null,
    moves    jsonb  not null default '[]' check (jsonb_typeof(moves) = 'array' and octet_length(moves::text) <= 262144),
    gone_at  timestamptz,
    number   bigint not null default 0,
    unique (class_id, day)
);
