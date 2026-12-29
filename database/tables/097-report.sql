-- What one student's report says that isn't a mark: the comment, how they work, their attendance. One row for a student and
-- a report; report N goes home at the end of the class's term N. The device makes its id from those two, so two devices
-- that each write on it write on the same one.
create table fv.report (
    id         uuid        primary key,
    class_id   uuid        not null,
    student_id uuid        not null,
    report     smallint    not null check (report between 1 and 6),

    words      text,       -- the comment, plain
    -- When it was approved, and the words that were: {"at", "words"}. Other words than those are not approved.
    approved   jsonb       check (jsonb_typeof(approved) = 'object'),
    record     jsonb       check (jsonb_typeof(record) = 'object' and octet_length(record::text) <= 65536),  -- what it was built from
    basis      text        check (basis in ('grade', 'ie', 'language_goals', 'iep_goals')),  -- null: a grade
    deadline   date,       -- the day an IE becomes a grade

    -- Six habits: 1 Rarely to 4 Consistently, 5 Not Seen.
    completes  smallint    check (completes between 1 and 5),
    ready      smallint    check (ready between 1 and 5),
    others     smallint    check (others between 1 and 5),
    part       smallint    check (part between 1 and 5),
    feedback   smallint    check (feedback between 1 and 5),
    devices    smallint    check (devices between 1 and 5),

    absences   integer     check (absences >= 0),  -- both the year's totals so far, as copied from MyEd
    lates      integer     check (lates >= 0),
    piece_id   uuid,       -- the work the teacher named as the best
    quotes     uuid[],     -- the observations its comment quotes

    gone_at    timestamptz,
    number     bigint      not null default 0,
    unique (student_id, report),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade
);
create index report_by_class on fv.report (class_id);

-- What was printed for one student: their pages of a report, or their finished rubric. A copy is the pages of every student
-- printed together, as they went home, and no mark changed later changes them. `hash` tells whether they would print
-- differently now.
create table fv.printed (
    id            uuid        primary key,
    class_id      uuid        not null,
    student_id    uuid        not null,
    report        smallint    check (report between 1 and 6),
    assessment_id uuid,       -- a rubric's
    copy_id       uuid,       -- the same for everyone in one copy
    paper         text        check (paper in ('letter', 'legal')),
    sheets        smallint    check (sheets between 1 and 20),
    hash          text        not null check (char_length(hash) between 1 and 64),
    printed_at    timestamptz not null,
    pages         text,       -- as printed, in HTML
    gone_at       timestamptz,
    number        bigint      not null default 0,
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade,
    check (num_nonnulls(report, assessment_id) = 1),
    check (num_nonnulls(report, copy_id, paper, sheets, pages) in (0, 5))
);
create index printed_by_class on fv.printed (class_id);
create index printed_by_student on fv.printed (student_id);
create index printed_by_assessment on fv.printed (assessment_id, class_id) where assessment_id is not null;
