-- A group students made for a piece of work, with a code. A student is in the one they joined last, while it stands
-- (functions/team.sql). It is never written into the teacher's own groups (fv.assessment.groups), so neither can undo the other.
create table fv.team (
    id            uuid        primary key,
    class_id      uuid        not null,
    assessment_id uuid        not null,
    code          text        not null check (code ~ '^[BCDFGHJKMNPQRSTVWXYZ]{4}$'),
    started_by    uuid,
    -- { student, joined, left, by }, in the order they joined. left: when they did, or were taken out by another member.
    members       jsonb       not null check (jsonb_typeof(members) = 'array'),
    needs_ok      boolean     not null,
    asked_at      timestamptz not null default clock_timestamp(),  -- anew each time someone joins one that needs an OK
    -- { said, of }, the teacher's: ok, no, or changed (they put its students in other groups). of: the asked_at they saw,
    -- so an answer never counts for a student who joined since.
    answer        jsonb       check (answer is null or coalesce(answer->>'said' in ('ok', 'no', 'changed')
                                     and pg_input_is_valid(answer->>'of', 'timestamptz'), false)),
    created_at    timestamptz not null default clock_timestamp(),
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    unique (assessment_id, code),
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index team_by_class on fv.team (class_id, number);
