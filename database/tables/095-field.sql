-- What a device may change, thing by thing, and the column each is kept in. What isn't here can't be changed by a device
-- at all. Every thing also has 'here': made, deleted, or put back.
create table fv.field (
    thing       text not null,
    field       text not null,
    column_name text not null,
    primary key (thing, field)
);
insert into fv.field (thing, field, column_name)
select t.thing, x.field, x.column_name
  from (values
    ('class', 'name name, grade grade_level, block block, description description, lateWork late_work, colour colour, '
           || 'timeZone time_zone, isArchived is_archived, courses courses, terms terms, gradingStyle grading_style, '
           || 'method method, decay decay, recentLimit recent_limit, levelOrder level_order, '
           || 'foldersAsOne folders_as_one, coursesEqual courses_equal, scale scale, typeWeights type_weights, '
           || 'roundPercent round_percent, studentPage student_page, returns returns, cardsWorkUntil cards_work_until, '
           || 'sendWork send_work, keepPhotos keep_photos, reflect reflect, showOverall show_overall'),
    ('category', 'name name, weight weight, counting counting, position position'),
    ('unit', 'name name, colour colour, position position'),
    ('course', 'name name, colour colour, position position'),
    ('folder', 'name name, colour colour, isOne is_one, position position'),
    ('competency', 'name name, code code, words words, source source, iCan i_can, heading heading, bankId bank_id, '
                || 'colour colour, course course_id, folder folder_id, position position'),
    ('person', 'firstName first_name, lastName last_name, preferred preferred_name, pronouns pronouns, '
            || 'schoolNumber school_number, born born'),
    ('student', 'person person_id, position position, designations designations, isFlagged is_flagged, '
             || 'showOverall show_overall, pagePaused page_paused')) t (thing, list),
       lateral (select split_part(e, ' ', 1), split_part(e, ' ', 2)
                  from unnest(string_to_array(t.list || ', here gone_at', ', ')) e) x (field, column_name);
