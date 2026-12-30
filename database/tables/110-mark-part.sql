-- One part of one student's mark on one assessment, with the time it was made. A part that was cleared stays as an empty
-- row, so an older one arriving late can't bring it back.
--   score, status, comment, note     the whole mark
--   level                            one criterion or competency, or the whole piece when it has neither
--   line, beyond, own                one criterion or competency (line: its comment)
--   tick                             one checkbox
--   separate                         graded apart from the group: on the whole work, or on one criterion or competency
--   reading                          one benchmark period: words right, errors, maze right, maze wrong
--   assessed, review, remark         one question of one try at a quiz: what the teacher gave an answer only they can
--                                    mark, how they changed what the key gave, and their note on it
--   quiz                             how the try that counts was marked, once confirmed; the student is given this
--   wrote                            the scores Confirm wrote, to tell them from those given by hand; and a comment
--                                    written for one student of a group alone, to tell it from the group's (layer/group.ts)
--   writeOn                          the day this student writes the quiz, when it isn't the class's
--   revision                         what the student was asked to do again, and whether that is over
--   cleared, cleared_all             a Clear, kept only among the lines (mark_line)
create table fv.mark_part (
    class_id      uuid not null,
    student_id uuid not null,
    assessment_id uuid not null,
    part          text not null check (part in ('score', 'status', 'comment', 'note', 'level', 'line', 'beyond', 'own',
                                                'tick', 'separate', 'reading', 'cleared', 'cleared_all', 'assessed', 'review',
                                                'remark', 'quiz', 'wrote', 'writeOn', 'revision')),
    criterion_id  uuid,
    competency_id uuid,
    checkbox_id   uuid,
    period        text check (period in ('start', 'middle', 'end')),
    try_id        uuid,
    question_id   uuid,

    points        numeric  check (points between 0 and 1000000),
    out_of        numeric  check (out_of > 0 and out_of <= 100000),
    complete      boolean,
    status        text     check (status in ('missing', 'excused', 'late')),
    level         smallint check (level between 1 and 4),
    sign          smallint check (sign between -1 and 1),
    words         text     check (words <> ''),
    is_on         boolean,
    reading       integer[] check (cardinality(reading) = 4 and 0 <= all (array_remove(reading, null))),
    put           jsonb,    -- of a part about a quiz or a revision (fv.is_work_mark)

    made_at       timestamptz not null,
    change_id     uuid        not null,
    number        bigint      not null,

    unique nulls not distinct (student_id, assessment_id, part, criterion_id, competency_id, checkbox_id, period, try_id,
                               question_id),
    foreign key (student_id, class_id) references fv.student (id, class_id) on delete cascade,
    foreign key (assessment_id, class_id) references fv.assessment (id, class_id) on delete cascade,
    foreign key (criterion_id, class_id) references fv.criterion (id, class_id) on delete cascade,
    foreign key (competency_id, class_id) references fv.competency (id, class_id) on delete cascade,
    foreign key (checkbox_id, class_id) references fv.checkbox (id, class_id) on delete cascade,
    foreign key (try_id, student_id, assessment_id) references fv.try (id, student_id, assessment_id) on delete cascade,
    foreign key (question_id, class_id) references fv.question (id, class_id) on delete cascade,

    constraint part_is_about_the_right_thing check (
        case when part in ('level', 'separate') then num_nonnulls(criterion_id, competency_id) <= 1
             when part = 'line' then num_nonnulls(criterion_id, competency_id) = 1
             when part in ('beyond', 'own') then criterion_id is not null and competency_id is null
             else num_nonnulls(criterion_id, competency_id) = 0 end
        and (part = 'tick') = (checkbox_id is not null)
        and (part = 'reading') = (period is not null)
        and (part in ('assessed', 'review', 'remark')) = (try_id is not null)
        and (try_id is null) = (question_id is null)),
    constraint part_holds_its_own_kind check (
        (part = 'score' or num_nonnulls(points, out_of, complete) = 0)
        and num_nonnulls(points, complete) <= 1 and (out_of is null or points is not null)
        and (part = 'status' or status is null)
        and (part = 'level' or num_nonnulls(level, sign) = 0) and num_nonnulls(level, sign) <> 1
        and (part in ('comment', 'note', 'line', 'beyond', 'own') or words is null)
        and (part in ('tick', 'separate', 'cleared', 'cleared_all') or is_on is null)
        and (part = 'reading' or reading is null)
        and (put is null or fv.is_work_mark(part, put))),
    -- Only a rubric with levels of its own has a step above Extending or below Emerging.
    constraint level_is_on_the_scale check (criterion_id is not null or level is null or level + sign * 0.5 between 1 and 4),
    constraint note_fits_the_report check (part <> 'note' or char_length(words) <= 300)
);
create index mark_part_by_number on fv.mark_part (class_id, number);
create index mark_part_by_assessment on fv.mark_part (assessment_id, class_id);
create index mark_part_by_criterion on fv.mark_part (criterion_id, class_id) where criterion_id is not null;
create index mark_part_by_competency on fv.mark_part (competency_id, class_id) where competency_id is not null;
create index mark_part_by_try on fv.mark_part (try_id) where try_id is not null;
create index mark_part_by_question on fv.mark_part (question_id, class_id) where question_id is not null;
create index mark_part_by_checkbox on fv.mark_part (checkbox_id, class_id) where checkbox_id is not null;
