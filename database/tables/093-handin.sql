-- Work a student has handed in, or that their teacher put in for them or has on paper. One stands for each version: the
-- first, and then one for each time it was sent back for revision. What was replaced or unsubmitted is only gone.
create table fv.handin (
    id            uuid        primary key,
    class_id      uuid        not null,
    student_id    uuid        not null,
    assessment_id uuid        not null,
    version       smallint    not null default 1 check (version between 1 and 1000),
    on_paper      boolean     not null default false,

    -- What a student sent with it. No teacher's device writes these.
    by_student    boolean     not null default false,
    is_late       boolean     not null default false,
    note          text        check (char_length(note) <= 1000),
    followed_plan text        check (followed_plan in ('yes', 'partly', 'no')),
    -- { url, by, at }. by: whoever in the group sent it. at: it can come after the work itself. The same goes for the recording.
    link          jsonb       check (char_length(link->>'url') between 12 and 2000 and link->>'url' ~ '^https://[!-~]+$'),
    writing       jsonb       check (jsonb_typeof(writing) = 'object' and octet_length(writing::text) <= 600000),
    -- { ms, by, at, isLate, transcript }: what is heard of it, and the students' own transcript. Its parts are files.
    recording     jsonb       check ((recording->>'ms')::bigint > 0 and (recording->>'transcript' is null
                                                                         or fv.is_transcript(recording->'transcript'))),
    transcript    jsonb       check (fv.is_transcript(transcript)),  -- one their teacher made, that students never see
    request_id    uuid,      -- the page's own for sending it, so a finish sent twice is answered as it was
    created_at    timestamptz not null default now(),  -- when it was handed in
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    check (not (on_paper and by_student)),
    -- So work sent while another device was sending some too can't stand beside it, or take its place unseen. Looked at
    -- once the whole change has landed (fv.land_change): a Replace, or its Undo, takes one out and puts one in.
    constraint already_in exclude (student_id with =, assessment_id with =, version with =) where (gone_at is null)
        deferrable initially immediate,
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index handin_by_student on fv.handin (student_id, class_id);
create index handin_by_assessment on fv.handin (assessment_id, class_id);
create index handin_by_class on fv.handin (class_id, number);
