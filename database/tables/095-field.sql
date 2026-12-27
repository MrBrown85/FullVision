-- What a device may change, thing by thing, and the column each is kept in. What isn't here can't be changed by a device
-- at all. Every thing also has 'here': made, deleted, or put back. Read only (a * before it below): a student or the
-- server writes it, and a device only reads it. Fixed: given when the thing is
-- made and never changed. Apart (a ~ before it): too big to send with the class, so it is asked for by itself.
create table fv.field (
    thing       text not null,
    field       text not null,
    column_name text not null,
    read_only   boolean not null default false,
    is_fixed    boolean not null default false,
    is_apart    boolean not null default false,
    primary key (thing, field)
);
insert into fv.field (thing, field, column_name, read_only, is_fixed, is_apart)
select t.thing, ltrim(x.field, '*~'), x.column_name, x.field like '*%' or t.thing = 'try' and x.field = 'here',
       t.thing = 'printed' and x.field <> 'here', x.field like '~%'
  from (values
    ('class', 'name name, grade grade_level, block block, description description, lateWork late_work, colour colour, '
           || 'timeZone time_zone, isArchived is_archived, courses courses, terms terms, gradingStyle grading_style, '
           || 'method method, decay decay, recentLimit recent_limit, levelOrder level_order, '
           || 'foldersAsOne folders_as_one, coursesEqual courses_equal, scale scale, typeWeights type_weights, '
           || 'roundPercent round_percent, studentPage student_page, returns returns, cardsWorkUntil cards_work_until, '
           || 'sendWork send_work, keepPhotos keep_photos, reflect reflect, showOverall show_overall, '
           || 'reportSetup report_setup'),
    ('category', 'name name, weight weight, counting counting, position position'),
    ('unit', 'name name, colour colour, position position'),
    ('course', 'name name, colour colour, position position'),
    ('folder', 'name name, colour colour, isOne is_one, position position'),
    ('competency', 'name name, code code, words words, source source, iCan i_can, heading heading, bankId bank_id, '
                || 'colour colour, course course_id, folder folder_id, position position'),
    ('person', 'firstName first_name, lastName last_name, preferred preferred_name, pronouns pronouns, '
            || 'schoolNumber school_number, born born'),
    ('student', 'person person_id, position position, designations designations, isFlagged is_flagged, '
             || 'showOverall show_overall, pagePaused page_paused'),
    ('rubric', 'name name, style style, levels levels, competencies competencies, comments comments, '
            || 'copyGroup copy_group'),
    ('criterion', 'rubric rubric_id, copyOf copy_of, name name, words words, points points, weight weight, '
               || 'competencies competencies, comments comments, isEach is_each, position position'),
    ('checkbox', 'criterion criterion_id, copyOf copy_of, level level, label label, position position'),
    ('assessment', 'title title, description description, category category_id, unit unit_id, assigned assigned, '
                || 'due due, isDraft is_draft, position position, copyGroup copy_group, scoring scoring, '
                || 'outOf max_points, rubric rubric_id, competencies competencies, core core, kind kind, '
                || 'factor factor, showsFactored shows_factored, way way, groups groups, groupCount group_count, '
                || 'leftOut left_out, eachStudent each_student, selfGroups self_groups, '
                || 'selfGroupMax self_group_max, takes takes, afterDue after_due, acceptUntil accept_until, '
                || 'groupWork group_work, showsMarkup shows_markup, quiz quiz, fixesClosed fixes_closed'),
    ('passage', 'work assessment_id, title title, words words'),
    ('question', 'work assessment_id, passage passage_id, competency competency_id, kind kind, prompt prompt, '
              || 'points points, isMultiple is_multiple, choices choices, body body, answer answer, '
              || 'forEveryone for_everyone, position position'),
    ('handin', 'student student_id, work assessment_id, version version, onPaper on_paper, *isByStudent by_student, '
            || '*isLate is_late, *note note, *followedPlan followed_plan, *link link, *writing writing, '
            || '*recording recording'),
    ('file', 'handin handin_id, work assessment_id, kind kind, position position, rotation rotation, title title, '
          || 'url url, type type, bytes bytes, smallBytes small_bytes, sha256 sha256, width width, height height, '
          || 'audio audio, *isByStudent by_student, *arrivedAt arrived_at'),
    ('markup', 'handin handin_id, file file_id, put put, *isGiven is_given, *wasGiven was_given'),
    ('try', '*student student_id, *work assessment_id, *place place, *asked asked, *answers answers, *fixes fixes, '
         || '*startedAt started_at, *sentAt sent_at, isReopened is_reopened'),
    ('report', 'student student_id, report report, words words, approved approved, record record, basis basis, '
            || 'deadline deadline, completes completes, ready ready, others others, part part, feedback feedback, '
            || 'devices devices, absences absences, lates lates, piece piece_id'),
    ('printed', 'student student_id, report report, work assessment_id, copy copy_id, paper paper, sheets sheets, '
             || 'hash hash, printedAt printed_at, ~pages pages')) t (thing, list),
       lateral (select split_part(e, ' ', 1), split_part(e, ' ', 2)
                  from unnest(string_to_array(t.list || ', here gone_at', ', ')) e) x (field, column_name);
