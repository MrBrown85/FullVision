create table fv.rubric (
    id         uuid        primary key,
    class_id   uuid        not null references fv.class (id) on delete cascade,
    name       text        not null,
    style      text        not null default 'standard',
    deleted_at timestamptz,
    unique (id, class_id)
);
create index rubric_by_class on fv.rubric (class_id);

create table fv.criterion (
    id        uuid    primary key,
    class_id  uuid    not null,
    rubric_id uuid    not null,
    name      text    not null,
    position  integer not null default 0,
    unique (id, class_id),
    foreign key (rubric_id, class_id) references fv.rubric (id, class_id) on delete cascade
);
create index criterion_by_rubric on fv.criterion (rubric_id, class_id);

-- A box to tick under one level of a criterion.
create table fv.checkbox (
    id           uuid     primary key,
    class_id     uuid     not null,
    criterion_id uuid     not null,
    level        smallint not null check (level between 1 and 4),
    label        text     not null,
    position     integer  not null default 0,
    unique (id, class_id),
    foreign key (criterion_id, class_id) references fv.criterion (id, class_id) on delete cascade
);
create index checkbox_by_criterion on fv.checkbox (criterion_id, class_id);
