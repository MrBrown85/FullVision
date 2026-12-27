-- A passage of a quiz, and its questions. A question taken out is only gone: its answers stay, and come back with it.
create table fv.passage (
    id            uuid        primary key,
    class_id      uuid        not null,
    assessment_id uuid        not null,
    title         text        not null check (char_length(title) between 1 and 200),
    words         text        not null check (char_length(words) between 1 and 10000),
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade
);
create index passage_by_assessment on fv.passage (assessment_id, class_id);
create index passage_by_class on fv.passage (class_id);

create table fv.question (
    id            uuid        primary key,
    class_id      uuid        not null,
    assessment_id uuid        not null,
    passage_id    uuid,
    competency_id uuid,
    kind          text        not null
                  check (kind in ('choice', 'true_false', 'number', 'text', 'short', 'blanks', 'match', 'order')),
    prompt        text        not null check (char_length(prompt) between 1 and 1000),
    points        numeric     not null default 1 check (points between 0 and 100),
    is_multiple   boolean     not null default false,
    choices       jsonb       check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) between 2 and 20),
    body          jsonb       check (jsonb_typeof(body) = 'object'),  -- what else a student is shown
    -- The right answer, how it is marked and why. The teacher's alone until it is returned.
    answer        jsonb       check (jsonb_typeof(answer) = 'object'),
    for_everyone  text        check (for_everyone in ('full_points', 'dropped')),  -- however they answered
    position      integer     not null default 0,
    -- One more each time what a student is shown of it changes (functions/student-quiz.sql), so they are told to look again.
    version       integer     not null default 1,
    gone_at       timestamptz,
    number        bigint      not null default 0,
    unique (id, class_id),
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade,
    foreign key (passage_id, class_id) references fv.passage (id, class_id) on delete set null (passage_id),
    foreign key (competency_id, class_id) references fv.competency (id, class_id) on delete set null (competency_id),
    check (kind not in ('choice', 'match', 'order') or choices is not null)
);
create index question_by_assessment on fv.question (assessment_id, class_id);
create index question_by_class on fv.question (class_id);
create index question_by_passage on fv.question (passage_id, class_id) where passage_id is not null;
create index question_by_competency on fv.question (competency_id, class_id) where competency_id is not null;
