-- What a device may change, thing by thing, and the column each is kept in. What isn't here can't be changed by a device
-- at all. Every thing also has 'here': made, deleted, or put back. Read only (a * before it below): a student or the
-- server writes it, and a device only reads it. Fixed: given when the thing is
-- made and never changed. Apart (a ~ before it): too big to send with the class, so it is asked for by itself. Key (a ^
-- before it): there is one of the thing for each, and whatever is first written on it makes it.
create table fv.field (
    thing       text not null,
    field       text not null,
    column_name text not null,
    read_only   boolean not null default false,
    is_fixed    boolean not null default false,
    is_apart    boolean not null default false,
    is_key      boolean not null default false,
    primary key (thing, field)
);
insert into fv.field (thing, field, column_name, read_only, is_fixed, is_apart, is_key)
select t.thing, ltrim(x.field, '*~^'), x.column_name,
       x.field like '*%' or t.thing in ('reply', 'feedback', 'team') and x.field = 'here',
       t.thing = 'printed' and x.field <> 'here' or t.thing = 'try' and x.field in ('here', 'student', 'work', 'place')
           or t.thing = 'handin' and x.field = 'writing' or t.thing = 'sticker' and x.field in ('student', 'code'), x.field like '~%', x.field like '^%'
  from (values
    ('class', 'name name, grade grade_level, block block, description description, lateWork late_work, colour colour, '
           || 'timeZone time_zone, isArchived is_archived, courses courses, tags tags, terms terms, gradingStyle grading_style, '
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
    ('noschool', '^day day, moves moves'),
    ('person', 'firstName first_name, lastName last_name, preferred preferred_name, pronouns pronouns, '
            || 'schoolNumber school_number, born born'),
    ('student', 'person person_id, position position, designations designations, isFlagged is_flagged, '
             || 'showOverall show_overall, pagePaused page_paused, note note'),
    ('sticker', 'student student_id, code code, isRetired is_retired'),
    ('rubric', 'name name, style style, levels levels, competencies competencies, comments comments, '
            || 'copyGroup copy_group, position position'),
    ('criterion', 'rubric rubric_id, copyOf copy_of, name name, words words, points points, weight weight, '
               || 'competencies competencies, comments comments, isEach is_each, position position'),
    ('checkbox', 'criterion criterion_id, copyOf copy_of, level level, label label, position position'),
    ('assessment', 'title title, description description, category category_id, unit unit_id, assigned assigned, '
                || 'due due, isDraft is_draft, position position, copyGroup copy_group, scoring scoring, '
                || 'outOf max_points, rubric rubric_id, competencies competencies, core core, kind kind, '
                || 'factor factor, showsFactored shows_factored, way way, groups groups, groupCount group_count, '
                || 'leftOut left_out, eachStudent each_student, selfGroups self_groups, '
                || 'selfGroupMax self_group_max, takes takes, recordingMinutes recording_minutes, '
                || 'recordingPer recording_per, afterDue after_due, acceptUntil accept_until, '
                || 'groupWork group_work, showsMarkup shows_markup, quiz quiz, fixesClosed fixes_closed'),
    ('passage', 'work assessment_id, title title, words words'),
    ('question', 'work assessment_id, passage passage_id, competency competency_id, kind kind, prompt prompt, '
              || 'points points, isMultiple is_multiple, choices choices, body body, answer answer, '
              || 'forEveryone for_everyone, position position'),
    ('handin', 'student student_id, work assessment_id, version version, onPaper on_paper, *isByStudent by_student, '
            || '*isLate is_late, *note note, *followedPlan followed_plan, *link link, writing writing, '
            || '*recording recording, transcript transcript'),
    ('file', 'handin handin_id, work assessment_id, bulletin bulletin_id, partOf part_of, kind kind, position position, rotation rotation, title title, '
          || 'url url, type type, bytes bytes, smallBytes small_bytes, sha256 sha256, width width, height height, '
          || '*audio audio, *storedAs stored_as, *isByStudent by_student, *arrivedAt arrived_at'),
    ('markup', 'handin handin_id, file file_id, put put, *isGiven is_given, *wasGiven was_given, *givenBefore given_before'),
    -- A teacher may give a student another try, and no device touches one that is there but to let them go on with it.
    ('try', 'student student_id, work assessment_id, place place, *asked asked, *answers answers, *fixes fixes, '
         || '*startedAt started_at, *sentAt sent_at, *changed changed, isReopened is_reopened'),
    -- Students make these, and a teacher only answers.
    ('team', '*work assessment_id, *code code, *startedBy started_by, *members members, *needsOk needs_ok, *askedAt asked_at, '
          || 'answer answer'),
    ('report', '^student student_id, ^report report, words words, approved approved, record record, basis basis, '
            || 'deadline deadline, completes completes, ready ready, others others, part part, feedback feedback, '
            || 'devices devices, absences absences, lates lates, piece piece_id, quotes quotes'),
    ('printed', 'student student_id, report report, work assessment_id, copy copy_id, paper paper, sheets sheets, '
             || 'hash hash, printedAt printed_at, ~pages pages'),
    ('observation', 'student student_id, words words, type type, context context, tags tags, day day, '
                 || 'work assessment_id, competency competency_id, starter starter'),
    ('followup', 'observation observation_id, kind kind, words words'),
    ('progress', '^student student_id, ^competency competency_id, goal goal, said said, level level'),
    ('selfassessment', '^student student_id, ^term term, COM com, COL col, CT ct, CRT crt, PPI ppi, PAR par, SAR sar'),
    ('form', 'kind kind, title title, about about, report report, template template, parent parent_id, opens opens, '
          || 'closes closes, isOn is_on, familyWords family_words'),
    ('ask', 'form form_id, words words, kind kind, options options, cores cores, repeated repeated, '
         || 'isPrivate is_private, translations translations, position position'),
    ('reply', '*form form_id, *student student_id, *answers answers, *sentAt sent_at'),
    ('feedback', '*student student_id, *work assessment_id, *makesSense makes_sense, *question question, *plan plan, '
              || '*planAt plan_at, *wentWell went_well, *sentAt sent_at, answer answer, *answerSeenAt answer_seen_at, '
              || '*makesSenseNow makes_sense_now, *followUp followup, *followUpAt followup_at, followUpAnswer followup_answer, '
              || '*followUpSeenAt followup_seen_at'),
    ('bulletin', 'kind kind, words words, link link, linkTitle link_title, files files, isPinned is_pinned, '
              || 'pinnedUntil pinned_until, work assessment_id, reactionsOn reactions_on, editedAt edited_at, '
              || '*postedAt posted_at'),
    ('reminder', 'bulletin bulletin_id, student student_id'),
    ('starter', 'words words, type type, context context, tags tags, position position'),
    ('sentence', 'words words, slots slots, condition condition, uses uses'),
    ('wording', '^key key, ^level level, words words'),
    ('preference', '^key key, put put')) t (thing, list),
       lateral (select split_part(e, ' ', 1), split_part(e, ' ', 2)
                  from unnest(string_to_array(t.list || ', here gone_at', ', ')) e) x (field, column_name);
