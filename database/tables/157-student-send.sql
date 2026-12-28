-- What a student is still writing for a piece of work, saved as they type. rev: one more each time, so a page left open
-- on another device can't save over what was written since.
create table fv.draft (
    student_id    uuid        not null,
    assessment_id uuid        not null,
    class_id      uuid        not null,
    body          jsonb       not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 600000),
    chars         integer     not null check (chars between 0 and 60000),
    rev           integer     not null default 1 check (rev >= 1),
    saved_at      timestamptz not null default now(),
    primary key (student_id, assessment_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index draft_by_assessment on fv.draft (assessment_id, class_id);

-- Work on its way: a student has started to send it, and its files are going up. It is no hand-in until all of them are
-- there. Its id is the hand-in's to be. A student has one for a piece at a time, and two hours to finish it.
create table fv.sending (
    id            uuid        primary key,
    class_id      uuid        not null,
    student_id    uuid        not null,
    assessment_id uuid        not null,
    request_id    uuid        not null,  -- the page's own, so asking twice starts one
    kind          text        not null check (kind in ('new', 'replace', 'revision')),
    version       smallint    not null default 1,
    replaces_id   uuid,                  -- for a replace, what was in when it was started
    note          text        check (char_length(note) <= 1000),
    followed_plan text        check (followed_plan in ('yes', 'partly', 'no')),
    is_late       boolean     not null,
    writing       jsonb,
    writing_rev   integer,
    started_at    timestamptz not null default now(),
    unique (student_id, assessment_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index sending_by_class on fv.sending (class_id, started_at);
create index sending_by_assessment on fv.sending (assessment_id, class_id);

-- Its files: pages, or one document sent as it is. bytes: the most each may be, as the page said when it started.
create table fv.sending_file (
    id          uuid     primary key,
    class_id    uuid     not null,
    sending_id  uuid     not null references fv.sending (id) on delete cascade,
    position    integer  not null,
    kind        text     not null check (kind in ('page', 'original')),
    type        text     not null,
    width       integer,
    height      integer,
    bytes       bigint   not null check (bytes > 0),
    small_bytes integer,
    sha256      text
);
create index sending_file_by_sending on fv.sending_file (sending_id);

-- The document writing came from, going up after the writing itself was handed in.
create table fv.original_upload (
    handin_id  uuid        primary key references fv.handin (id) on delete cascade,
    class_id   uuid        not null,
    file_id    uuid        not null,
    bytes      bigint      not null check (bytes between 1 and 20971520),
    started_at timestamptz not null default now()
);

-- A file that went up for something never finished has no row to say it is there, so its name is left for whoever clears
-- the bucket (functions/removal.sql). So is a recording's, once nothing plays it.
create function fv.upload_dropped() returns trigger
language plpgsql set search_path = '' as $$
declare
    _file uuid := coalesce(to_jsonb(old)->>'file_id', to_jsonb(old)->>'plays', to_jsonb(old)->>'stored_as', to_jsonb(old)->>'id')::uuid;
begin
    if not fv.file_is_used(_file) then
        insert into fv.file_to_remove (file_id, class_id) values (_file, old.class_id) on conflict do nothing;
    end if;
    return null;
end;
$$;
create trigger upload_dropped after delete on fv.file for each row when (old.kind <> 'link') execute function fv.upload_dropped();
create trigger upload_dropped after delete on fv.sending_file for each row execute function fv.upload_dropped();
create trigger upload_dropped after delete on fv.original_upload for each row execute function fv.upload_dropped();
