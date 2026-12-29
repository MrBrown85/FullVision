-- Every edit of a thing's fields ever made: a setting, a category's weight, a delete. As with marks (120-mark-line.sql),
-- what stands is the newest line whose change is not withdrawn, so the order lines arrive in never matters, and Undo
-- withdraws. The row itself holds what stands.
create table fv.field_line (
    class_id  uuid        not null references fv.class (id) on delete cascade,
    -- Null: what the field held before any change, kept so Undo can go back to it.
    change_id uuid        references fv.change (id) on delete cascade,
    made_at   timestamptz not null,
    thing     text        not null,
    id        uuid        not null,
    field     text        not null,
    put       jsonb,
    unique nulls not distinct (change_id, thing, id, field),
    foreign key (thing, field) references fv.field (thing, field)
);
create index field_line_by_thing on fv.field_line (id, field);
create index field_line_by_class on fv.field_line (class_id);
