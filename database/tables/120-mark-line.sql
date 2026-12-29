-- Every edit of a mark ever made, one row each: the history a teacher reads, and what decides the part that stands. What
-- stands is the newest line whose change is not withdrawn, unless a standing Clear is newer. So the order in which lines
-- arrive never matters. The same columns and rules as mark_part, but no key to the student or the work: it outlives them.
-- Kept 2 years; a line that still stands is kept as long as its mark.
create table fv.mark_line (
    like fv.mark_part including constraints,
    foreign key (change_id) references fv.change (id) on delete cascade,
    foreign key (class_id) references fv.class (id) on delete cascade,
    unique nulls not distinct (change_id, student_id, assessment_id, part, criterion_id, competency_id, checkbox_id,
                               period, try_id, question_id)
);
create index mark_line_by_mark on fv.mark_line (student_id, assessment_id, part);
create index mark_line_by_class on fv.mark_line (class_id);
