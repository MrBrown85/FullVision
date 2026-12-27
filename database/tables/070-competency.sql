create table fv.competency (
    id       uuid    primary key,
    class_id uuid    not null references fv.class (id) on delete cascade,
    name     text    not null,
    position integer not null default 0,
    unique (id, class_id)
);
create index competency_by_class on fv.competency (class_id);
