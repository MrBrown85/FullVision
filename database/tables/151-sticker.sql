-- The codes on students' sticker sheets. One goes on the first page of a paper, so a scanned pile names whose each piece is.
-- It opens nothing and says nothing of the student: only their own class knows it. A lost sheet's code is retired and kept,
-- so a scan can say whose it was.
create table fv.sticker (
    id         uuid    primary key,
    class_id   uuid    not null,
    student_id uuid    not null,
    code       text    not null unique check (code ~ '^[2-9A-HJ-NP-Z]{12}$'),
    is_retired boolean not null default false,
    gone_at    timestamptz,
    number     bigint  not null default 0,
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade
);
create index sticker_by_student on fv.sticker (student_id, class_id);
create index sticker_by_class on fv.sticker (class_id, number);
