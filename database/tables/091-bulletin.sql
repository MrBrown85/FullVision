-- Whether this is a bulletin's list of files: [{"name", "kind": photo or pdf, "pages": [the id of each page's file]}], a photo of
-- one page, and 20 pages at most in all.
create function fv.are_papers(p_put jsonb) returns boolean
language sql immutable set search_path = '' as $$
    select case when jsonb_typeof(p_put) <> 'array' then false else
        coalesce((select bool_and(case when jsonb_typeof(e) <> 'object' or jsonb_typeof(e->'pages') is distinct from 'array' then false
                                       else coalesce(e->>'kind' in ('photo', 'pdf')
                                                     and char_length(e->>'name') between 1 and 200
                                                     and jsonb_array_length(e->'pages') between 1
                                                         and case when e->>'kind' = 'photo' then 1 else 20 end, false) end)
                    from jsonb_array_elements(p_put) e), true)
        and (select count(*) from jsonb_path_query(p_put, 'lax $[*].pages[*]')) <= 20 end
$$;

-- One post to a class. Students see it once every page of its files is stored. posted_at is when the server had it, so one
-- written with no internet comes after those the class has already read.
create table fv.bulletin (
    id            uuid        primary key,
    class_id      uuid        not null references fv.class (id) on delete cascade,
    kind          text        not null default 'announcement' check (kind in ('announcement', 'reminder')),
    words         text        not null default '' check (char_length(words) <= 2000),
    link          text        check (char_length(link) <= 2000 and link ~* '^https?://[^[:space:]]+$'),
    link_title    text        check (char_length(link_title) <= 200),
    files         jsonb       not null default '[]' check (fv.are_papers(files)),
    is_pinned     boolean     not null default false,
    pinned_until  date,       -- its last day at the top
    assessment_id uuid,       -- the work it is about
    reactions_on  boolean     not null default false,
    edited_at     timestamptz,
    posted_at     timestamptz not null default clock_timestamp(),
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    check (btrim(words) <> '' or link is not null or files <> '[]'),
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete set null (assessment_id)
);
create index bulletin_by_class on fv.bulletin (class_id);
create index bulletin_by_assessment on fv.bulletin (assessment_id, class_id) where assessment_id is not null;

-- Shown again: to one student, or with none named to everyone who hasn't seen it.
create table fv.reminder (
    id          uuid        primary key,
    class_id    uuid        not null,
    bulletin_id uuid        not null,
    student_id  uuid,
    created_at  timestamptz not null default now(),
    gone_at     timestamptz,
    number      bigint      not null default 0,
    foreign key (bulletin_id, class_id) references fv.bulletin (id, class_id) on delete cascade,
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade
);
create index reminder_by_bulletin on fv.reminder (bulletin_id, class_id);
create index reminder_by_student on fv.reminder (student_id, class_id) where student_id is not null;
create index reminder_by_class on fv.reminder (class_id);

-- Which students have seen a bulletin, and the one reaction each may leave. Students write it, and it doesn't come with the
-- class: a teacher's page asks for it (functions/bulletin-readers.sql).
create table fv.bulletin_reader (
    class_id    uuid        not null,
    bulletin_id uuid        not null,
    student_id  uuid        not null,
    seen_at     timestamptz not null,
    reaction    text        check (reaction in ('heart', 'thumbs_up', 'thumbs_down', 'haha', 'emphasize', 'question')),
    primary key (bulletin_id, student_id),
    foreign key (bulletin_id, class_id) references fv.bulletin (id, class_id) on delete cascade,
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade
);
create index bulletin_reader_by_student on fv.bulletin_reader (student_id, class_id);
