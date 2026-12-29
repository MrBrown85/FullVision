-- A file: a page of work or of a bulletin, the document pages were made from, a part of a recording, a handout, a picture in a quiz. The row is
-- made by a change; the file itself goes up on its own, to the bucket "work" as <class>/<id> (and <class>/<id>-small). The
-- device that has it keeps it until arrived_at is set.
create table fv.file (
    id            uuid        primary key,
    class_id      uuid        not null,
    handin_id     uuid,       -- for a page, a document or a recording
    assessment_id uuid,       -- for a handout or a picture
    bulletin_id   uuid,       -- for a page of a file posted with it
    part_of       uuid,       -- for a page of a handout, that handout
    kind          text        not null check (kind in ('page', 'original', 'audio', 'handout', 'link', 'picture')),
    position      integer     not null default 0,
    rotation      smallint    not null default 0 check (rotation in (0, 90, 180, 270)),
    title         text        check (char_length(title) between 1 and 300),
    url           text        check (char_length(url) <= 2000 and url ~* '^https?://'),  -- a handout that is only a link

    type          text        check (char_length(type) between 1 and 200),  -- "image/jpeg"
    bytes         bigint      check (bytes between 1 and case when kind in ('page', 'picture') then 2097152
                                                              when kind = 'audio' then 104857600 else 20971520 end),
    small_bytes   integer     check (small_bytes between 1 and 2097152),
    sha256        text        check (sha256 ~ '^[0-9a-f]{64}$'),
    width         integer     check (width between 1 and 20000),
    height        integer     check (height between 1 and 20000),
    -- For a part of a recording: { part, name, by, speakers, ms, keep, peaks }, as it was when it was sent. stored_as: what
    -- it is in the bucket, in place of its id, since the same sound can be in two parts, or be sent again.
    audio         jsonb       check (jsonb_typeof(audio) = 'object'),
    stored_as     uuid,

    by_student    boolean     not null default false,
    arrived_at    timestamptz,
    cleared_at    timestamptz,  -- when what was stored was taken away, though the row stays (functions/clear-out.sql)
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    check (num_nonnulls(handin_id, assessment_id, bulletin_id) = 1),
    check (bulletin_id is null or kind = 'page'),
    check ((kind in ('handout', 'link', 'picture') or part_of is not null) = (assessment_id is not null)),
    check (part_of is null or kind = 'page'),
    -- A handout from before may be only its pages, with nothing kept of the document they were made from.
    check ((kind = 'audio') = (num_nonnulls(audio, stored_as) = 2) and num_nonnulls(audio, stored_as) <> 1),
    check (kind <> 'audio' or type is not null and bytes is not null),  -- a long one has no sha256
    check (kind = 'audio' or (kind = 'link') = (url is not null) and num_nulls(type, bytes, sha256) in (0, 3)
           and case num_nulls(type, bytes, sha256) when 3 then kind in ('link', 'handout') else kind <> 'link' end),
    foreign key (handin_id, class_id) references fv.handin (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade,
    foreign key (bulletin_id, class_id) references fv.bulletin (id, class_id) on delete cascade,
    foreign key (part_of, class_id) references fv.file (id, class_id) on delete cascade
);
create index file_by_handin on fv.file (handin_id, class_id) where handin_id is not null;
create index file_by_assessment on fv.file (assessment_id, class_id) where assessment_id is not null;
create index file_by_bulletin on fv.file (bulletin_id, class_id) where bulletin_id is not null;
create index file_by_whole on fv.file (part_of, class_id) where part_of is not null;
create index file_by_class on fv.file (class_id, number);
create index file_by_stored on fv.file (stored_as) where stored_as is not null;

-- Stored files whose rows are gone for good, to be removed from the bucket (functions/removal.sql).
create table fv.file_to_remove (
    file_id  uuid        primary key,
    number   bigint      not null generated always as identity,
    class_id uuid        not null,
    folder   text,       -- for a take (158-recording.sql): every piece of it, in the bucket "student-takes"
    asked_at timestamptz not null default now()
);

-- A teacher's mark on a student's work (fv.is_markup), one row each, so two devices on one page both keep theirs.
create table fv.markup (
    id        uuid    primary key,
    class_id  uuid    not null,
    handin_id uuid    not null,
    file_id   uuid,   -- the page; null: on its writing or recording
    put       jsonb   not null,
    -- What the student has: a copy, made when it was returned. They read this and never put.
    given     jsonb,
    given_at  timestamptz,
    is_given  boolean generated always as (case when gone_at is null then put end is not distinct from given) stored,
    was_given boolean generated always as (given is not null) stored,
    -- What the student has, where it isn't what is there now.
    given_before jsonb generated always as (case when case when gone_at is null then put end is distinct from given then given end) stored,
    gone_at   timestamptz,
    number    bigint  not null default 0,
    unique (id, class_id),
    check (fv.is_markup(put, file_id is not null)),
    foreign key (handin_id, class_id) references fv.handin (id, class_id) on delete cascade,
    foreign key (file_id, class_id) references fv.file (id, class_id) on delete cascade
);
create index markup_by_handin on fv.markup (handin_id, class_id);
create index markup_by_file on fv.markup (file_id, class_id) where file_id is not null;
create index markup_by_class on fv.markup (class_id, number);
