// @ts-check
/* storage-kinds.js — every key the app keeps in this browser's localStorage, and what kind of value it is
   (docs/plans/class-copies-indexeddb-plan.md, "Three kinds of value").

   - A copy: a load from the server brings it back. Read and written only through shared/class-copies.js, which takes
     its parts from COPIES below.
   - Only here: the teacher's or the student's own, nowhere else. Losing it loses something.
   - A view setting: how the screen is set, or a note this device keeps for itself. Losing it loses no work.

   In Demo Mode there is no server, so every key is only on the device, the copies too.
   tests/storage-kinds.test.js reads every app file and fails on a key that is not here. */

export type StorageKind = 'copy' | 'only-here' | 'view';
export type CopyRow = {
  part: string; // 'scores' is kept as gb-scores-<class id>
  of: 'class' | 'teacher';
  load: string; // what brings it back from the server
  has?: string; // what it also carries that the server does not have, or that its load does not bring back
  early?: string; // why it is read before anything can wait for ClassCopies.ready
};
export type StorageRow = { key: string; kind: StorageKind; part?: string };

/* Any list here can also hold a row made on this device whose create still waits in the outbox (its id is a local
   one until it lands), and any part a change not yet sent. The server has neither until the outbox sends them. */
const BUNDLE = 'get_class_bundle (or the older read of each part)';

export const COPIES: CopyRow[] = [
  { part: 'students', of: 'class', load: BUNDLE },
  { part: 'categories', of: 'class', load: BUNDLE },
  { part: 'assessments', of: 'class', load: BUNDLE },
  { part: 'scores', of: 'class', load: BUNDLE },
  { part: 'statuses', of: 'class', load: BUNDLE },
  { part: 'rubrics', of: 'class', load: BUNDLE },
  { part: 'rubric-checks', of: 'class', load: BUNDLE },
  { part: 'rubric-prints', of: 'class', load: BUNDLE },
  { part: 'overrides', of: 'class', load: BUNDLE },
  { part: 'flags', of: 'class', load: BUNDLE },
  { part: 'goals', of: 'class', load: BUNDLE },
  { part: 'reflections', of: 'class', load: BUNDLE },
  { part: 'quick-obs', of: 'class', load: BUNDLE },
  { part: 'student-profile-summaries', of: 'class', load: BUNDLE },
  { part: 'notes', of: 'class', load: BUNDLE, has: 'notes the answer leaves out are kept' },
  { part: 'modules', of: 'class', load: BUNDLE, has: 'modules the answer leaves out are kept' },
  { part: 'units', of: 'class', load: BUNDLE, has: 'the old name of modules, moved there the first time it is read' },
  { part: 'custom-tags', of: 'class', load: BUNDLE, has: 'tags the answer leaves out are kept' },
  {
    part: 'learningmap',
    of: 'class',
    load: BUNDLE,
    has: '_customized and _version, this device’s own marks: without them the built-in map is shown until the load',
  },
  {
    part: 'term-ratings',
    of: 'class',
    load: BUNDLE,
    has:
      'a reporting basis or IE deadline the answer leaves out; absences and lates, from their own ' +
      'read; a rating the server never got, sent up at the next load',
  },
  {
    part: 'courseconfig',
    of: 'class',
    load: BUNDLE,
    has:
      'gradingScale, categoryWeights, reportingTerms, roundPercent and the calculation method set only on this ' +
      'device, sent up at the next load (_applyBundleCourseConfig); Return Grades of a class still being made',
  },
  { part: 'report-config', of: 'class', load: BUNDLE, has: 'a report layout saved only on this device' },
  {
    part: 'assign-cal-noschool',
    of: 'class',
    load: 'list_no_school_days, when the Assignments calendar opens',
    has: 'a No School day marked in a class still being made, or before the server kept them: sent at that read',
  },
  {
    part: 'quiz-written',
    of: 'class',
    load: 'list_quiz_written, with a quiz’s tries',
    has: 'what Confirm wrote in Demo Mode, or before the server kept it: sent when the quiz’s tries are next read',
  },
  {
    part: 'withdrawn',
    of: 'class',
    load: BUNDLE,
    has: 'each withdrawn student’s records and place in the roster; a student withdrawn before reaching the server',
  },
  {
    part: 'obs-templates', // gb-obs-templates-teacher: the teacher's, not a class's
    of: 'class',
    load: BUNDLE,
    has: 'in Demo Mode, a class’s own list from before starters belonged to the teacher (_foldClassStarters)',
  },
  {
    part: 'bundle-meta',
    of: 'class',
    load: 'written with each load of the class: owner, schema, settings, version, savedAt, olderFrom',
    has: 'dirty, lastOpenedAt, and noSendUp: the lock a discarded save leaves until the class is read again',
  },
  { part: 'grade-returns', of: 'class', load: 'list_course_grade_returns' },
  { part: 'dibels', of: 'class', load: 'list_course_dibels, when a page that shows them opens' },
  { part: 'goal-dates', of: 'class', load: 'list_course_goal_dates, with every class load' },
  { part: 'core-self', of: 'class', load: 'list_course_core_self_assessments, with every class load' },
  { part: 'removed-sections', of: 'class', load: 'list_removed_sections, when Re-link opens' },
  {
    part: 'assessment-resources',
    of: 'class',
    load: 'list_course_resources',
    has: 'a handout whose upload is on its way, and the ids of those removed here',
  },
  {
    part: 'report-issues',
    of: 'class',
    load: 'list_report_issues',
    has: 'an issue made offline, until its copy is sent',
  },
  {
    part: 'courses',
    of: 'teacher',
    load: 'list_teacher_courses',
    has: 'a class still being made, and a curriculum link never sent, sent up at the next start',
    early: 'shared/data.js reads the class list as it loads, and start-up draws it before the server answers',
  },
  {
    part: 'competency-descriptors',
    of: 'teacher',
    load: 'list_competency_descriptors, once a session',
    has: 'texts whose save is still waiting',
  },
  {
    part: 'comment-templates', // gb-comment-templates-demo in Demo Mode
    of: 'teacher',
    load: 'list_comment_templates',
    has: 'a sentence kept here whose save has not landed',
  },
];

/* A class's copies that hold only what its load brings back: all a full or stale device may remove
   (shared/saved-copy-cleanup.js). A copy with `has` keeps something the server does not have, so it stays. */
export const PLAIN_CLASS_COPIES = COPIES.filter(row => row.of === 'class' && !row.has).map(row => row.part);

/* The 14 parts a class download writes whole, with nothing a download does not bring back: the saved class copies keep
   them in IndexedDB when the classCopiesIdb switch is on. Written out, not computed: a test checks each. */
export const CACHED_CLASS_COPIES = [
  'students',
  'categories',
  'assessments',
  'scores',
  'statuses',
  'rubrics',
  'rubric-checks',
  'rubric-prints',
  'overrides',
  'flags',
  'goals',
  'reflections',
  'quick-obs',
  'student-profile-summaries',
];

/** What a class's `store` names: a different list makes every older copy unusable. */
export const CACHED_PARTS_NAME = CACHED_CLASS_COPIES.join(',');

/* A key that ends in - _ or : is how the key starts: a class id, a student, a code or a name follows. */
const ONLY_HERE = [
  // Signed in: work on its way to the server, or that the server never gets.
  'gb-category-draft-', // categories changed and not yet saved
  'gb-reflection-draft-', // a reflection half built (data-api/reflections.ts)
  'gb-new-class', // a class half made in New Class (data-api/newClass.ts)
  'gb-quiz-unsent-', // a quiz save waiting to be sent
  'gb-quiz-pictures-', // a quiz's pictures waiting to upload
  'gb-bulletins-draft-', // a bulletin half written (teacher/bulletin-draft.ts)
  'gb-bulletins-pending-', // a post waiting to be sent
  'gb-bulletins-returned-', // a post the server sent back, to try again
  'gb-handout-uploads', // handouts waiting to upload
  'gb-work-uploads', // student work waiting to upload
  'gb-work-dropped', // uploads given up on, to tell the teacher
  'gb-cards-printed-here', // which cards this device printed
  'gb-comment-templates-removed', // kept sentences removed before their save landed
  'gb-comment-templates-removed-demo',
  // Sentences suggested from approved comments, and the teacher's answers: sent to the server and read back
  // (shared/data-bank-review.js), but named by class and report, which the copies' doorway cannot say.
  'gb-bank-suggest:',
  'gb-bank-suggest-demo:',
  'gb_rowStatus_', // what Mark Row changed, to undo it
  'gb_bulkStatus_', // what a bulk mark changed, to undo it
  'gb-mig-bak-', // an old backup before a change of shape: no longer written, removed at start-up
  // Self-assessments and goal dates this device held that the server's first answer lacked, set aside unsent
  // (shared/student-records-sync.js, _setAsideServerLacks). Shown nowhere; counted each day.
  'gb-core-self-held-',
  'gb-goal-dates-held-',
  'fv-idmap-v1', // local ids and the server ids they became
  'fv-sync-queue-v1', // the outbox, when IndexedDB is off
  'fv-sync-dead-letter-v1', // its refused saves
  'fv-outbox-aside-', // another teacher's, until they sign in here again (outbox-aside.ts)
  'fv-oq-j:', // its notes
  // Demo Mode and a class with no server: the only place these are kept.
  'gb-student-cards-',
  'gb-cards-work-until-',
  'gb-scan-labels-',
  'gb-student-page-options-',
  'gb-student-work-',
  'gb-student-feedback-',
  'gb-student-writing-',
  'gb-student-recordings-',
  'gb-teams-',
  'gb-bulletins-',
  'gb-quizzes-',
  'gb-quiz-keys-',
  'gb-quiz-tries-',
  'gb-deleted-', // Recently Deleted in Demo Mode (shared/data-recently-deleted.js)
  'gb-quiz-extras-',
  'gb-questionnaires-',
  'gb-responses-',
  'gb-student-quiz-demo',
];

const VIEW = [
  // The teacher's settings; the server has them too (save_teacher_preferences).
  'gb-config', // the open class, the term, filters and view choices
  'm-card-widgets', // the phone's cards, moved into gb-config when read
  // View choices from before they moved into gb-config: read, no longer written.
  'gb-roster-sort-',
  'gb-roster-show-',
  'gb-sidebar-vis',
  'gb-report-paper-',
  'gb_rubricColumns_',
  'gb_newestFirst',
  'gb_headerHeight',
  'gb_nameWidth',
  // Where the teacher was and how a screen is set.
  'gb-student-tab',
  'gb-tq-student-',
  'gb-grade-filters-',
  'gb-report-zoom-',
  'gb-copy-targets-',
  'gb-assign-modules-closed-',
  'gb-assign-cal-hidden-',
  'gb-assign-cal-nodue-',
  'gb-sweep-order',
  'gb-sweep-skipped-', // today's skipped students
  'fv-add-from-',
  'fv-add-work-class-layout',
  'fv-add-work-split-setup',
  'fv-assess-comp-view',
  'fv-assign-calendar',
  'fv-assign-view',
  'fv-browse-sentences-height',
  'fv-crit-last:',
  'fv-dash-comp-page:',
  'fv-dash-comp-span:',
  'fv-dash-inbox-rollpiece:',
  'fv-dash-inbox-seen:',
  'fv-dash-inbox-view:',
  'fv-grader-narrow',
  'fv-grader-rubric-place',
  'fv-grader-rubric-w-',
  'fv-grader-work-fit',
  'fv-grader-work-zoom',
  'fv-obs-view', // old, removed when found
  'fv-rec-prefs',
  'fv-rec-seen-',
  'fv-quiz-seen-',
  'fv-writing-recent-symbols',
  'grades-print-options',
  'rubric-print-options',
  'rubric-bank-selected',
  'rubric-bank-stats',
  'rsg-checklists',
  'rsg-words',
  'td-help-open',
  'td-mobile-pref',
  'td-mobile-tab',
  // Tips and notes already seen or put away.
  'fv-legal-print-quiet',
  'fv-one-words-tip',
  'fv-tq-habit-keep',
  'fv-rec-voice-memos-closed',
  'fv-s-pins-done',
  'fv-t-pins-done',
  'sp-a2hs-dismissed',
  // Recently Deleted's count for a class, as its last load said: shows the ⋯ menu's item (shared/data-recently-deleted.js).
  'gb-deleted-count-',
  // Notes this device keeps for itself.
  'gb-owner', // the teacher whose copies these are, the last signed in here (outbox-aside.ts asks it too)
  'fv-sent-up:', // a first send this device has made for a class, by part (student-records-sync.js, server-copy.js)
  'device-only-count', // the day of its last report and its tallies, counts only (shared/device-only-count.js)
  'gb-class-opened', // when each class was last opened, for what to load first
  'gb-data-wiped',
  'gb-client-errors',
  'gb-retry-queue', // old, removed at start-up
  'gb-demo-mode',
  'gb-demo-mode-token',
  'gb-demo-student-page',
  'gb-demo-quiz-returned',
  'gb-demo-quiz-types-returned',
  'gb-demo-unit2-reflection',
  'fv-demo-photo-expiry',
  'fv-app-badge',
  'fv-app-badge-sent',
  'fv-build-', // build switches
  'fv-perf',
  'fv-sync-owner-v1', // which tab sends the outbox
  'fv-outbox-v2-owner',
  'fv-photo-queue-owner-v1',
  'fv-reflect-preview', // a questionnaire handed to its preview tab
  'fv-take-device',
  'fv-s-session', // a student's sign-in on this device
  'fv-s-ended', // the sign-in that last ended by itself here, by a part of its token, until the next one
  'fv-s-locked-',
  'sb-', // Supabase's own sign-in
];

const copyKey = (row: CopyRow) => 'gb-' + row.part + (row.of === 'class' ? '-' : '');

/* A deleted class's values that are only on this device: _clearCourseLocalState (shared/data-courses-terms.js)
   removes them by these starts, after the class's copies. */
export const CLASS_ONLY_HERE = [
  'gb-category-draft-',
  'gb-reflection-draft-',
  'gb-student-cards-',
  // Per-student options on the Student Page (shared/data-reflect.js), kept on the device in Demo Mode.
  'gb-student-page-options-',
  'gb-student-work-',
  'gb-student-feedback-',
  // Bulletins (shared/data-bulletins.js): Demo Mode's, one half written, and a post waiting to be sent.
  'gb-bulletins-',
  'gb-bulletins-draft-',
  'gb-bulletins-pending-',
  'gb-bulletins-returned-',
  // Quizzes (shared/data-quizzes.js): Demo Mode's questions and answer key, and a save waiting to be sent.
  'gb-quizzes-',
  'gb-quiz-keys-',
  'gb-quiz-unsent-',
  // Quiz results (shared/data-quiz-tries.js): Demo Mode's sent tries.
  'gb-quiz-tries-',
  // Recently Deleted (shared/data-recently-deleted.js): Demo Mode's deleted pieces.
  'gb-deleted-',
];

/** Every row, longest key first, so gb-bulletins-pending- is found before gb-bulletins-.*/
export const STORAGE_KINDS: StorageRow[] = [
  ...COPIES.map(row => ({ key: copyKey(row), kind: 'copy', part: row.part }) as StorageRow),
  { key: 'gb-comment-templates-demo', kind: 'copy', part: 'comment-templates' } as StorageRow,
  ...ONLY_HERE.map(key => ({ key, kind: 'only-here' }) as StorageRow),
  ...VIEW.map(key => ({ key, kind: 'view' }) as StorageRow),
].sort((a, b) => b.key.length - a.key.length);

/** The row a key belongs to, or null for a key the app does not know.*/
export function storageRowOf(key: string) {
  return STORAGE_KINDS.find(row => (/[-_:]$/.test(row.key) ? key.startsWith(row.key) : key === row.key)) || null;
}
