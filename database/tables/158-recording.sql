-- A recording being made: its parts, each a file of its own, in one order for everyone who hands it in together. Sending it
-- copies the parts as they are then to the hand-in's own files (094-file.sql), which play the same stored files: nothing
-- stored is ever cut or copied. A part deleted is only gone.
create table fv.recording_part (
    id            uuid        primary key,
    class_id      uuid        not null,
    student_id    uuid        not null,  -- who recorded it
    assessment_id uuid        not null,
    request_id    uuid        not null,  -- the page's own, so asking twice makes one
    position      integer     not null check (position between 1 and 100000),
    name          text        check (char_length(name) between 1 and 30 and name collate "C" !~ '[[:cntrl:]]'),
    ms            integer     not null check (ms between 1 and 10800000),
    keep          jsonb       not null,  -- the ranges of it that are heard
    peaks         jsonb       not null default '[]' check (jsonb_typeof(peaks) = 'array' and jsonb_array_length(peaks) <= 400),
    speakers      uuid[]      not null check (cardinality(speakers) between 1 and 60),
    type          text        not null check (type ~ '^audio/[a-z0-9-]+$'),
    bytes         bigint      not null check (bytes between 1 and 104857600),  -- until it has arrived, the most it may be
    sha256        text        check (sha256 ~ '^[0-9a-f]{64}$'),  -- null: too big for the page's server to read whole
    plays         uuid,       -- whose stored file it plays, when it is half of another; null: its own
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now(),
    arrived_at    timestamptz,
    gone_at       timestamptz,
    check (fv.are_ranges(keep, ms)),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create unique index recording_part_asked on fv.recording_part (student_id, request_id) where gone_at is null;
create index recording_part_by_assessment on fv.recording_part (assessment_id, class_id);
create index recording_part_by_class on fv.recording_part (class_id, created_at);
create index recording_part_by_file on fv.recording_part ((coalesce(plays, id)));
create trigger upload_dropped after delete on fv.recording_part for each row execute function fv.upload_dropped();

-- A recording as it is being made, saved a piece at a time, so one cut off can be gone on with. Its pieces are in a bucket
-- of their own, "student-takes", which takes no piece over 256 KB: <class>/<work>/<student>/<take>/<0, 1, 2 …>. A student has
-- one for a piece of work at a time, for 30 days after its last piece.
create table fv.take (
    id            uuid        primary key,  -- the device's own, made when the recording began
    class_id      uuid        not null,
    student_id    uuid        not null,
    assessment_id uuid        not null,
    type          text        not null check (type ~ '^audio/[a-z0-9-]+$'),
    device        text        not null check (device ~ '^[0-9a-f]{64}$'),  -- a hash: which device its last piece came from
    lengths       integer[]   not null default '{}' check (cardinality(lengths) <= 1100),  -- of each piece, in milliseconds
    named         integer     not null default 0 check (named between 0 and 1100),  -- how many pieces were given a name
    named_at      timestamptz not null default now(),
    started_at    timestamptz not null default now(),
    unique (student_id, assessment_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index take_by_assessment on fv.take (assessment_id, class_id);
create index take_by_class on fv.take (class_id);

create function fv.take_folder(p fv.take) returns text
language sql immutable set search_path = '' as $$
    select concat_ws('/', p.class_id, p.assessment_id, p.student_id, p.id, '')
$$;

create function fv.take_dropped() returns trigger
language plpgsql set search_path = '' as $$
begin
    insert into fv.file_to_remove (file_id, class_id, folder) values (old.id, old.class_id, fv.take_folder(old)) on conflict do nothing;
    return null;
end;
$$;
create trigger take_dropped after delete on fv.take for each row execute function fv.take_dropped();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-takes', 'student-takes', false, 262144, array['application/octet-stream'])
    on conflict (id) do nothing;  -- today's app has one by this name, for the same

-- What each of the page's calls about a recording asks first. refusal: why nothing may be sent, though it may be read.
create type fv.sound_call as (error text, refusal text, visit fv.visit, work fv.assessment, members uuid[],
                              closes date, is_open boolean, is_late boolean);
