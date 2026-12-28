-- What a student has been given of one mark: a copy, made when it was returned. Students read this and never the marks,
-- so nothing reaches them by being saved. The mark is a Draft while it differs from the copy.
create table fv.mark_return (
    class_id      uuid not null,
    student_id uuid not null,
    assessment_id uuid not null,
    given         jsonb,       -- the parts the student has; null: nothing, or taken back
    before        jsonb,       -- the copy they had before it, when it was changed after they had it
    returned_at   timestamptz,
    updated_at    timestamptz, -- set when the student should see Updated
    seen_at       timestamptz,
    taken_back_at timestamptz,
    -- The last Return or Take Back: when it was pressed, and which change it was. The newer stands.
    pressed_at    timestamptz not null default '-infinity',
    change_id     uuid        not null,
    number        bigint      not null,
    -- The Note for the Report the copy goes with. It stays as it was from the first change to a returned grade until the
    -- next Return, for the report's comment. No student is ever given it.
    note          text,
    primary key (student_id, assessment_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade,
    check ((given is null) = (returned_at is null)),
    check (taken_back_at is null or given is null)
);
create index mark_return_by_number on fv.mark_return (class_id, number);
create index mark_return_by_assessment on fv.mark_return (assessment_id, class_id);
