-- Who may open a class. The owner made it. edit: everything but giving others a place. view: looks, changes nothing.
create table fv.class_adult (
    class_id   uuid not null references fv.class (id) on delete cascade,
    teacher_id uuid not null references fv.teacher (id) on delete cascade,
    role       text not null check (role in ('owner', 'edit', 'view')),
    primary key (class_id, teacher_id)
);
create unique index class_has_one_owner on fv.class_adult (class_id) where role = 'owner';
create index class_adult_by_teacher on fv.class_adult (teacher_id);
