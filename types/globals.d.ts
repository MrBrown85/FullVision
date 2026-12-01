/// <reference path="./audio-engine.d.ts" />
/// <reference path="./recordings-seam.d.ts" />
/// <reference path="./rec-student.d.ts" />
/// <reference path="./rec-teacher.d.ts" />
/// <reference path="./rec-phone.d.ts" />
/// <reference path="./rec-assign.d.ts" />
/// <reference path="./teams.d.ts" />
/// <reference path="./writing-marks.d.ts" />
/// <reference path="./transcripts.d.ts" />
// One file per slice of docs/plans/audio-submissions-plan.md, so two pull requests never edit the same lines here.
// Globals other files set with window.X = ..., which TypeScript can't see.
declare function getReturnedScores(cid: string): Record<string, Score[]> | null;
interface Window {
  // Build flags (shared/build-flags.js): unfinished work stays behind one.
  BuildFlags: { on(name: string): boolean };
  // Draws markup into a place, keeping the parts that did not change (teacher/keep-dom.js).
  KeepDom: { patch(root: Element, html: string | DocumentFragment, opts?: any): void };
  // The top bar (teacher/top-bar.js): drawn once, then only its lit tab changes.
  TopBar: { draw(activePage: string): void; barKey(html: string): string };
  SegGlide: {
    run(track: HTMLElement, from: { left: number; width: number }, to: DOMRect, ms?: number): void;
    lit(track: Element): HTMLElement | null;
    trackOf(el: any): HTMLElement | null;
    motionOK(): boolean;
    MS: number;
  };
  // The grader grows out of what was pressed to open it (shared/open-glide.js).
  OpenGlide: {
    run(el: Element | null, rect: DOMRect | null): Animation | null;
    boxOf(el: any): DOMRect | null;
    MS: number;
  };
  // The data layer's namespace (shared/data.js and the data-*.js files).
  // Only what a checked file calls is typed; the rest is unknown until
  // those files are checked.
  v2: {
    saveSectionOverride(studentId: string, sectionId: string, level: number, reason: string): unknown;
    clearSectionOverride(studentId: string, sectionId: string): unknown;
    // The category and profile calls (shared/data-rpc-wrappers.js). Each
    // resolves with what _rpcOrNoop resolves with.
    listCategories(courseId: string): Promise<RpcResult<'list_categories'>>;
    reorderCategories(ids: string[]): Promise<RpcResult<'reorder_categories'>>;
    saveCategories(courseId: string, rows: unknown, options?: unknown): Promise<RpcResult<'save_categories'>>;
    getStudentProfile(enrollmentId: string): Promise<RpcResult<'get_student_profile'>>;
    listCourseStudentProfiles(courseId: string): Promise<RpcResult<'list_course_student_profiles'>>;
    // The learning map, modules, notes, goals, ratings and preferences calls
    // (shared/data-rpc-wrappers.js; saveTermRating is in shared/data.js).
    upsertSubject(params: V2UpsertSubjectParams, options?: unknown): Promise<RpcResult<'upsert_subject'>>;
    upsertCompetencyGroup(
      params: V2UpsertCompetencyGroupParams,
      options?: unknown,
    ): Promise<RpcResult<'upsert_competency_group'>>;
    upsertSection(params: V2UpsertSectionParams, options?: unknown): Promise<RpcResult<'upsert_section'>>;
    upsertTag(params: V2UpsertTagParams, options?: unknown): Promise<RpcResult<'upsert_tag'>>;
    upsertModule(params: V2UpsertModuleParams, options?: unknown): Promise<RpcResult<'upsert_module'>>;
    deleteSubject(id: string): Promise<RpcResult<'delete_subject'>>;
    deleteCompetencyGroup(id: string): Promise<RpcResult<'delete_competency_group'>>;
    deleteSection(id: string): Promise<RpcResult<'delete_section'>>;
    deleteTag(id: string): Promise<RpcResult<'delete_tag'>>;
    deleteModule(id: string): Promise<RpcResult<'delete_module'>>;
    removeSection(id: string): Promise<RpcResult<'remove_section'>>;
    restoreSection(id: string): Promise<RpcResult<'restore_section'>>;
    addNote(enrollmentId: string, body: string): Promise<RpcResult<'upsert_note'>>;
    deleteNote(noteId: string): Promise<RpcResult<'delete_note'>>;
    listCourseGoalDates(courseId: string): Promise<RpcResult<'list_course_goal_dates'>>;
    listCourseTermAttendance(courseId: string): Promise<RpcResult<'list_course_term_attendance'>>;
    saveTermAttendance(enrollmentId: string, term: number, absences: number | null, lates: number | null): unknown;
    listCourseCoreSelfAssessments(courseId: string): Promise<RpcResult<'list_course_core_self_assessments'>>;
    saveCoreSelfAssessment(
      enrollmentId: string,
      coreId: string,
      termKey: string,
      level: unknown,
      text: string | null,
      goal: string | null,
    ): unknown;
    saveTermRating(enrollmentId: string, term: number, payload: unknown): unknown;
    saveTeacherPreferences(patch: import('./database').Json): unknown;
    deleteRubric(id: string): Promise<RpcResult<'delete_rubric'>>;
    [name: string]: unknown;
  };
  // Set by shared/calc.js for tests and the console. Nothing checked reads it.
  Calc: unknown;
  CATEGORY_PALETTE: typeof CATEGORY_PALETTE;
  categoryTintByIndex: typeof categoryTintByIndex;
}

// Server calls (shared/data-rpc-wrappers.js). The database's own functions
// come from types/database.d.ts, which is generated.
type RpcFunctions = import('./database').Database['public']['Functions'];
type RpcName = keyof RpcFunctions;
// Any argument may be sent as null: PostgREST passes JSON null as SQL NULL.
// The generator types arguments without null, so this adds it back.
type RpcNullable<T> = { [K in keyof T]: T[K] | null };
type RpcArgs<N extends RpcName> = RpcNullable<RpcFunctions[N]['Args']>;
// What a call resolves with. error is Supabase's, or one the data layer
// makes (blocked, refused, handledSessionExpired); only those keys are named.
type RpcError = {
  message?: string;
  handledSessionExpired?: boolean;
  blocked?: boolean;
  [key: string]: unknown;
};
type RpcResult<N extends RpcName> = {
  data: RpcFunctions[N]['Returns'] | null;
  error: RpcError | null;
};
// shared/data.js defines these two as plain functions, and that file is not
// checked. A var of the same name gives every call in a checked file the
// typed signature; the function in shared/data.js still runs as it is.
declare var _rpcOrNoop: <N extends RpcName>(name: N, params: RpcArgs<N>, options?: unknown) => Promise<RpcResult<N>>;
declare var _callRpcWithAuthGuard: <N extends RpcName>(
  name: N,
  params: RpcArgs<N>,
  options?: unknown,
) => Promise<RpcResult<N>>;
// Set by shared/supabase.js (window.getSupabase): the client, or null.
declare function getSupabase(): FvSupabase | null;
// The Comment Bank's engine (teacher/comment-bank.js, not checked yet). Only
// the members a checked file uses are typed.
declare var CommentBank: {
  STANDING: Record<string, string>;
  SKILLS: Record<string, { key: string; name: string }[]>;
  HABITS: { key: string; name: string }[];
  aOrAn(word: string): string;
  gradeOf(facts: unknown): { kind: string; letter?: string; standing?: string; next?: string; word?: string } | null;
  angle(facts: unknown, picks: unknown): { id: string };
  stepOf(sentence: unknown): string | null;
  // Called by the grader's Note for the Report (teacher/assign-grader-notes.js).
  bestPieceSentence(...args: any[]): any;
  bestPieceSkillOf(...args: any[]): any;
  studentRef(...args: any[]): any;
  facts(...args: any[]): any;
  [key: string]: any;
};
// Browse Sentences' cases (teacher/report-qn-browse-cases.js) and the
// Observations card, the student's Voice and the class's report parts
// (teacher/report-qn-voice-observations.js).
interface Window {
  // A rubric's own level columns (shared/rubric-scale.js).
  RubricScale: any;
  ReportQnBrowseCases: unknown;
  ReportQnVoiceObservations: unknown;
  ReportQnMotion: any;
  CmStdHelp: unknown;
  CmKeepDraw: unknown;
  CmKeepMenu: unknown;
  FocusBack: { from(el: Element | null): () => void };
  CmTerms: unknown;
  DashCompetencies: unknown;
  DashRecent: unknown;
  DashInboxModel: unknown;
  DashInbox: unknown;
  DashInboxDrop: unknown;
  DashInboxQueue: unknown;
  DashInboxStacks: unknown;
  PageDashboard: unknown;
  DashInboxRollCall: unknown;
  CmGradingBars: unknown;
  CmGrading: unknown;
  CmPtsModel: unknown;
  CmImportPronouns: unknown;
  CmPtsRuler: unknown;
  CmPtsEdit: unknown;
  CmPctEdit: unknown;
  CmPctView: unknown;
  CmPtsSave: unknown;
  CmPtsPointer: unknown;
  ReportOneZoom: unknown;
  ReportOneHead: unknown;
  ReportOneOpts: unknown;
  ReportResponse: any;
  ReportLegend: any;
  ReportStudentPage: any;
  ReportPrintPaper: unknown;
  ReportPrintBox: unknown;
  // The Overview's picture of the grade (teacher/student-overview.js).
  StudentOverview: unknown;
  // Your Competencies on the student Overview, and the ranking the Competencies tab shares (teacher/student-comps.js).
  StudentComps: { html(m: unknown): string; rank(items: unknown[]): { hi: any[]; lo: any[] } };
  // The phone's tab bar and last tab (teacher-mobile/tab-bar.js).
  MTabBar: unknown;
  MBulletins: unknown;
  MBulletinsModel: unknown;
  // Share on a reminder (teacher/bulletin-share.js) and a Standard rubric's Words (teacher/rubric-words.js).
  BulletinShare: { itemHtml(b: unknown): string; text(b: unknown): string };
  RubricWords: unknown;
  BulletinSeen: { bodyHtml(b: unknown, st: unknown, nameOf: (id: string) => string, manageHref: string): string };
}
declare var BulletinSeen: Window['BulletinSeen'];
declare var BulletinShare: Window['BulletinShare'];
// One Report's model (teacher/report-one.js, not checked yet). Only the
// members the Voice and Observations piece uses are typed.
declare var ReportOne: {
  FEEDBACK: { key: string; opt: string; label: string }[];
  modelFor(reportConfig: unknown): { titles?: Record<string, string> };
  available(key: string, cid: string): boolean;
  isOn(model: unknown, key: string, sid?: string): boolean;
  order(model: unknown, sid?: string): string[];
  offParts(model: unknown, cid: string, sid?: string): string[];
  label(key: string, cid: string): string;
  // The reflections' wording, edited on the page (report-one-words.js, report-one-copy.js).
  wordingOf(model: unknown, key: string): any;
  setWording(model: unknown, key: string, wording: unknown): any;
  normalize(model: unknown): any;
  forConfig(reportConfig: unknown): any;
};
// The observation card (shared/obs-card.js, not checked yet). Only the
// members the Voice and Observations piece uses are typed.
declare var ObsCard: {
  obDay(ob: unknown): string;
  context(cid: string, opts?: unknown): unknown;
  html(ob: unknown, ctx: unknown, opts?: unknown): string;
  cardWhen(ob: unknown, dayOnly?: boolean): string;
  TRASH_SVG: string;
};
// The offline queue (shared/offline-queue.js sets window.v2Queue). Only the
// member the checked data files call is typed.
// __fvPerf: shared/data-courses-terms.js keeps the last 50 load timings here.
interface Window {
  v2Queue: {
    dropBlockedOn(localId: string, opts?: unknown): number;
    remove(id: string): boolean;
    has(id: string): boolean;
    deadLetter(): any[];
    dismissDeadLetter(id: string): void;
    subscribe(listener: (evt: { kind: string; meta: any }) => void): () => void;
    markReloaded(classId: string): number;
    // shared/data-categories.js reads why waiting writes have not gone (queued, signedOut, owner).
    stats(): { queued: number; signedOut: boolean; owner: boolean; [k: string]: unknown };
  };
  __fvPerf: unknown[];
  // shared/overwrite-count.js: lets a test (standing for a reload) detach it.
  OverwriteCount?: { detach(): void };
}
// The grade state (shared/grade-state.js, not checked yet). Only the members
// the checked data files use are typed.
declare var GradeState: {
  RETURNED: string;
  DRAFT: string;
  holds(klass: unknown): boolean;
  stateOf(cid: string, sid: string, aid: string): string | null;
  copyOf(grade: unknown): unknown;
  sameCopy(a: unknown, b: unknown): boolean;
  partInUse(copy: unknown, scoring: unknown): unknown;
  returnNGraded(...args: any[]): any;
  draftsSentence(...args: any[]): any;
  returnQuestion(...args: any[]): any;
  returnTogether(...args: any[]): any;
};
// shared/reporting-term-presets.js (not checked yet): the school whose preset
// a class's terms come from, or null.
declare function reportingTermsSchoolMatch(terms: unknown): {
  school: { id: string; terms: { label?: string; starts_on: string; ends_on: string; report?: string }[] };
} | null;
// The same file's other members, as teacher/cm-terms.js uses them.
declare var REPORTING_TERM_PRESETS: { schoolYear: string; defaultSchool: string };
declare function reportingTermSchools(): { id: string; name: string; assumed: unknown; notes: string }[];
declare function reportingTermPreset(
  schoolId: string | null,
  date?: string,
): { ordinal: number; label: string; starts_on: string; ends_on: string }[] | null;
declare function reportingTermReportNames(terms: unknown): string[] | null;
// teacher/ui.js (not checked yet): a segmented button's state attributes.
declare function segAttr(on: boolean, role?: string): string;
// Second batch of data files: what window.X = ... sets and what other
// files define. Only the members the checked data files use are typed.
// The Sentry browser SDK (shared/sentry-init.js loads it).
interface Window {
  Sentry?: { captureMessage?(message: string, level?: string): unknown };
  // The curriculum index (curriculum_data.js).
  _CURRICULUM_DATA?: Record<string, unknown>;
  // Set by the data files themselves (shared/data-assessments.js, data-roster.js).
  // Each resolves with undefined when it did nothing (no client or a bad id).
  duplicateAssessment(srcAssessmentId: string): Promise<RpcResult<'duplicate_assessment'> | undefined>;
  saveAssessmentTags(assessmentId: string, tagIds: string[]): Promise<RpcResult<'save_assessment_tags'> | undefined>;
  saveCollab(assessmentId: string, mode: unknown, config: unknown): Promise<RpcResult<'save_collab'> | undefined>;
  reorderRoster(enrollmentIds: string[]): Promise<RpcResult<'reorder_roster'> | undefined>;
  bulkApplyPronouns(
    studentIds: string[],
    pronouns: string | null,
  ): Promise<RpcResult<'bulk_apply_pronouns'> | undefined>;
  importRosterCsv(cid: string, rows: unknown[]): Promise<RpcResult<'import_roster_csv'> | undefined>;
  setEnrollmentFlag(enrollmentId: string, flagged: unknown): Promise<RpcResult<'update_enrollment'> | undefined>;
}
// The sync toast (teacher/ui.js, not checked yet).
declare function showSyncToast(message: string, type?: string): void;
// The sample class's bulletins (shared/seed-data.js, loaded in Demo Mode only).
declare function seedDemoBulletins(): boolean;
// The desktop sidebar and the confirm dialog (teacher/ui.js, not checked yet).
declare function renderSidebar(activeCourse: string, selectedStudentId?: string, onStudentClick?: string): string;
declare function initSidebarToggle(): void;
declare function showConfirm(
  title: string,
  message: string,
  okLabel?: string,
  okStyle?: string,
  onConfirm?: () => void,
  cancelLabel?: string,
): void;
// What each window.v2.upsert* call reads from its params (shared/data-rpc-wrappers.js).
type V2UpsertSubjectParams = {
  id: string | null;
  courseId: string;
  name?: string;
  color?: string | null;
  displayOrder?: number | string | null;
};
type V2UpsertModuleParams = V2UpsertSubjectParams;
type V2UpsertCompetencyGroupParams = V2UpsertSubjectParams & { countsAsOne?: boolean | null };
type V2UpsertSectionParams = {
  id: string | null;
  subjectId: string;
  name?: string;
  color?: string | null;
  competencyGroupId?: string | null;
  displayOrder?: number | string | null;
};
type V2UpsertTagParams = {
  id: string | null;
  sectionId: string;
  label?: string;
  code?: string | null;
  iCanText?: string | null;
  displayOrder?: number | string | null;
  iCanStatements?: string[] | null;
  sourceText?: string | null;
  bankId?: string | null;
};
// shared/data.js holds this while getRevisionFirstCell reads a first version.
declare var _firstVersionScope: { cid: string; sid: string; aid: string; entries: unknown } | null;
// Third batch of data files: what window.X = ... sets and what other files
// define. Only the members the checked data files use are typed.
interface Window {
  createObservationRich(params: {
    courseId: string;
    body?: string;
    sentiment?: string | null;
    contextType?: string | null;
    assessmentId?: string | null;
    enrollmentIds?: string[];
    tagIds?: string[];
    customTagIds?: string[];
    localId?: string;
  }): Promise<RpcResult<'create_observation'> | undefined>;
  updateObservationRich(
    obId: string,
    patch: import('./database').Json | null | undefined,
    joins?: { enrollmentIds?: string[]; tagIds?: string[]; customTagIds?: string[] },
  ): Promise<RpcResult<'update_observation'> | undefined>;
  upsertObservationTemplate(
    cid: string,
    payload: {
      id?: string | null;
      body?: string;
      defaultSentiment?: string | null;
      defaultContextType?: string | null;
      displayOrder?: number | string | null;
      defaultDims?: string[] | null;
    },
    options?: unknown,
  ): Promise<RpcResult<'upsert_observation_template'> | undefined>;
  deleteObservationTemplate(tplId: string): Promise<RpcResult<'delete_observation_template'> | undefined>;
  createCustomTag(cid: string, label: string): Promise<RpcResult<'create_custom_tag'> | undefined>;
}
// The Supabase client (shared/supabase.js), with only the members the data
// files call. A query is awaited for { data, error }.
interface FvSupabaseQuery extends PromiseLike<{
  data: Record<string, string | null>[] | null;
  error: RpcError | null;
}> {
  select(columns: string): FvSupabaseQuery;
  eq(column: string, value: unknown): FvSupabaseQuery;
  in(column: string, values: unknown[]): FvSupabaseQuery;
}
interface FvSupabase {
  from(table: string): FvSupabaseQuery;
  auth: { getSession(): Promise<{ data: { session: { access_token?: string } | null } }> };
}
// shared/supabase.js sets these on window; the data files call them by name.
declare function refreshSupabaseSession(): Promise<{ session?: { access_token?: string } | null }>;
declare function showSessionExpiredToast(): void;
declare function isDemoMode(): boolean;
declare function signOut(opts?: { force?: boolean; redirect?: string }): Promise<unknown>;
// seed-data.js (loaded in Demo Mode only): the sample class and its seeder.
declare var DEFAULT_COURSES: Record<string, unknown>;
declare function seedIfNeeded(): void;
declare function seedDemoDrafts(): boolean;
interface Window {
  // Set by the Netlify edge function (inject-env.js).
  __ENV?: { SUPABASE_URL?: string; SUPABASE_KEY?: string };
  // shared/photo-queue.js. Only the member the data files call is typed.
  PhotoQueue: { wipe(): Promise<unknown> };
  // Set by shared/data-demo.js.
  loadSeedIfNeeded(): Promise<unknown>;
  resetDemoData(): Promise<void>;
  leaveDemoMode(href: string, opts?: { force?: boolean }): Promise<unknown>;
  leaveDemoUnsentText(n: number): string;
}
// shared/add-work-files.js, and what it and teacher/add-work-class.js call
// from files outside this check. Only the members they use are typed.
declare var AddWorkFiles: {
  prepare(
    files: unknown[],
    opts?: { word?: boolean },
  ): Promise<{ pages: any[]; said: string; writing: any; original: any }>;
  hand(
    cid: string,
    sid: string,
    aid: string,
    got: { pages: any[]; writing: any; original?: any },
  ): Promise<{ result?: string; said?: string }>;
  refusal(res: unknown): string;
  answer(res: { result?: string }): string;
};
// shared/name-match.js and teacher/add-work-tray.js (B3).
declare var NameMatch: {
  match(fileName: string, students: unknown[]): any;
  compare(a: string, b: string): number;
  plain(text: string): string;
  FILLER: string[];
};
declare var AddWorkTray: { create(host: any): any; MAX_FILES: number };
declare var AddWorkStage: {
  stage(list: { id: string; had?: string }[]): any;
  run(s: any, api: any, opts?: any): Promise<any>;
};
declare var AddWorkSplitModel: any; // teacher/add-work-split-model.js, for teacher/add-work-split.js
// B5's touches, for teacher/add-work-split.js, add-work-split-move.js and add-work-tray.js
declare var AddWorkSplitSetup: any; // teacher/add-work-split-setup.js
declare var AddWorkSplitMove: any; // teacher/add-work-split-move.js
declare var AddWorkSplitTurn: any; // teacher/add-work-split-turn.js
declare var AddWorkSplitStickers: any; // teacher/add-work-split-stickers.js (B4)
declare var AddWorkPageView: any; // teacher/add-work-page-view.js
declare var AddWorkTargets: any; // teacher/add-work-targets.js (B6)
declare var AddWorkTwoClasses: any; // teacher/add-work-two-classes.js (B6)
declare var PhotoExpiry: any; // shared/photo-expiry.js, for shared/data-courses-terms.js
declare var PhotoShrink: { prepare(file: unknown, opts?: unknown): Promise<any>; REASONS: Record<string, string> };
declare var PhotoReaders: { openPdf: unknown };
declare var GraderWork: {
  workShown(cid: string, a: unknown): boolean;
  draftsIn(cid: string, aid: string, shownIds: unknown): any[];
  workOnInClass(cid: string): boolean;
  workCounts(cid: string, aid: string, shownIds: unknown): any;
  draftsReturned(...args: any[]): any;
  // Called by the Assignments pieces (teacher/assign-*.js).
  deleteWork(...args: any[]): any;
  returnArea(...args: any[]): any;
  revisionsOnInClass(...args: any[]): any;
  samePhotoAs(...args: any[]): any;
  setToFromPaper(...args: any[]): any;
  unsubmitAsk(...args: any[]): any;
  workInIds(...args: any[]): any;
  workOn(...args: any[]): any;
  workStateOf(...args: any[]): any;
};
// A dialog gives the focus back to what opened it (teacher/focus-back.js).
declare var FocusBack: { from(el: Element | null): () => void };
declare function showConfirm(
  title: string,
  message: string,
  okLabel?: string,
  okStyle?: string,
  onConfirm?: () => void,
  cancelLabel?: string,
): void;
interface Window {
  AddWorkFiles?: typeof AddWorkFiles;
  AddWorkStage?: typeof AddWorkStage;
  PhotoShrink?: typeof PhotoShrink;
  PhotoReaders?: typeof PhotoReaders;
  GraderWork?: typeof GraderWork;
}
// The phone's Split a Scan (teacher-mobile/split-scan.js, B7) and the
// modules it calls, which are not typed.
declare var AddWorkClass: any;
declare var AddWorkSplit: any;
declare var MSplitScanModel: any;
declare var MComponents: any;
declare var MGrade: any;
declare var MGradePhotos: any;
// Class Settings and the modules the Students list calls
// (teacher/student-page-students.js), which are not typed.
declare var DashClassManager: any;
declare var DashOverview: any; // teacher/dash-overview.js
declare var DashTileRedraw: any; // teacher/dash-tile-redraw.js
declare var DashNextReport: any; // teacher/dash-next-report.js
declare var DashInboxQuestions: any; // teacher/dash-inbox-questions.js
declare var DashBulletinsStrip: any; // teacher/dash-bulletins-strip.js
declare var DashRowFit: any; // teacher/dash-row-fit.js
declare var DashNotesNeed: any; // teacher/dash-notes-need.js
declare var DashRowSize: any; // teacher/dash-row-size.js
declare var DashComingUp: any; // teacher/dash-coming-up.js
declare var DashInsights: any; // teacher/dash-insights.js
declare var DashInboxModel: any; // teacher/dash-inbox-model.js
declare var DashInboxDrop: any; // teacher/dash-inbox-drop.js
declare var DashInbox: any; // teacher/dash-inbox.js
declare var DashInboxQueue: any; // teacher/dash-inbox-queue.js
declare var DashInboxStacks: any; // teacher/dash-inbox-stacks.js
declare var PageDashboard: any; // teacher/page-dashboard.js
declare var BuildFlags: { on(name: string): boolean };
declare var WorkThumbs: any;
declare var WorkWall: any;
declare var WritingWork: any;
declare var WritingRule: any;
declare var RubricComments: any;
declare var WorkGlance: any;
declare var PageAssignments: any;
declare function segSelect(btn: Element): void; // teacher/ui.js
declare var StudentCards: any;
declare var CmStudentPage: any;
declare var StudentView: any;
declare var PreviewStudent: any;
declare var ViewAsStudent: any;
declare var StudentPageView: any;
declare var Questionnaires: any;
declare function showUndoToast(message: string, undoFn?: () => void, commitFn?: () => void, durationMs?: number): void;
declare function dismissUndoToast(): void;
// The student page's Settings helpers (s/settings.js): Text Size's words and
// classes, and the keys for Settings and Log Out? over the page.
interface Window {
  StudentSettings: unknown;
}

// One Report's page (report-one-words.js, report-one-copy.js, report-one-undo.js).
interface Window {
  ReportOneWordOps: any;
  ReportOneWords: any;
  ReportOneCopy: {
    classes(cid: string, key: string): { cid: string; name: string; own: boolean }[];
    copy(key: string, wording: unknown, cids: string[]): void;
    dialog(api: unknown, key: string): void;
  };
  ReportOneUndo: any;
}
declare var ReportOneCopy: Window['ReportOneCopy'];
declare var ReportBlocks: { wordingOf(key: string): any; [key: string]: any };
declare var COURSES: Record<string, any>;
declare function getReportConfig(cid: string): any;
declare function saveReportConfig(cid: string, config: unknown): void;
declare function printClassName(course: unknown): string;
declare function isCourseArchived(cid: string): boolean;

// Printing on Legal paper (teacher/print-legal.js).
interface Window {
  PrintLegal: {
    browser(ua?: string): string;
    stepText(b: string): string;
    stepHtml(b?: string, lead?: string): string;
    after(opts: { paper: string; useLetter?: () => void }): void;
    close(): void;
  };
}
declare var PrintLegal: Window['PrintLegal'];

// One Print Box, the frame of every print dialog (teacher/print-box.js).
interface Window {
  PrintBox: any;
}
declare var PrintBox: Window['PrintBox'];

// The Comment Bank per rubric (shared/rubric-comments.js).
interface Window {
  RubricComments: {
    at(criterion: any, level: number): string[];
    all(criterion: any): { level: number; text: string }[];
    fill(text: string, firstName: string): string;
    slot(text: string, firstName: string): string;
    newPart(text: string, bankTexts: string[], firstName: string): string;
    uses(cid: string, rubricId: string, criterion: any): Record<string, number>;
    overallUses(cid: string, rubricId: string): Record<string, number>;
    lastTime(cid: string, sid: string, aid: string, criterion: any): { text: string; title: string } | null;
    addCriterionComment(cid: string, rubricId: string, criterionId: string, level: number, text: string): boolean;
    addOverallComment(cid: string, rubricId: string, text: string): boolean;
    MAX_TEXT: number;
    MAX_COMMENTS: number;
  };
}

// Comments in the rubric editor (teacher/rubric-comment-lines.js).
interface Window {
  RubricCommentLines: {
    on(): boolean;
    init(api: { render: (sel?: string | null) => void; get: () => any; courseId: () => string }): void;
    tools(b: any, cid: string, i: number): string;
    cell(b: any, cid: string, c: any, i: number, lv: number): string;
    foot(b: any): string;
    overallRow(b: any, cid: string, cols: number): string;
    keep(a: Element | null): string | null;
    size(trs: ArrayLike<Element>): void;
    dropBlank(rubric: any): void;
    off(): void;
  };
}
declare var Router: any;
declare var SidebarKeep: { draw(html: string): void; release(): void; settle(): void };
// teacher/keep-dom.js, as teacher/assign-form-tips.js calls it (window.KeepDom above is the same object).
declare var KeepDom: Window['KeepDom'];
declare var CmRosterFile: any;
declare var closeColorPop: any;
declare var CmBlockPicker: any;
declare var renderBreadcrumb: any;
declare var CmKeepDraw: any;
declare var CmKeepMenu: any;
declare var _avatarColor: any;
declare var CmQuestionnaires: any;
declare var CmGradingBars: any;
declare var CmGrading: any;
declare var CmPtsModel: any;
declare var CmImportPronouns: any;
declare var CmPtsRuler: any;
declare var CmPtsEdit: any;
declare var CmPctEdit: any;
declare var CmPctView: any;
declare var CmPtsSave: any;
declare var CmPtsPointer: any;
declare var FVBackupRestore: any;
declare var openColorPop: any;
declare var CmTerms: any;
declare var CmTermsStart: any;
declare var CompetencyWording: any;
declare var RubricDraft: any;
declare var RubricPrint: any;
// The Assignments page's pieces (teacher/assign-*.js, cut from page-assignments.js)
// and the modules they call, which are not typed.
declare var FactorField: any;
declare var AssignShow: any;
declare var AssignList: any;
declare var CritComment: any;
declare var AssessmentCopy: any;
declare var AssessmentTypeField: any;
declare var AssignDraft: any;
declare var HandoutFiles: any;
interface Window {
  BANK_CORE_COMPETENCIES?: any;
  AssessmentCopy?: any;
  HandoutFiles?: any;
}
declare var RubricBank: any;
interface Window {
  RubricBank?: any;
}
declare var RubricChecks: any;
declare var RubricCommentLines: any;
declare var RubricGuard: any;
declare var RubricScale: any;
interface Window {
  RubricChecks?: any;
}
declare var RubricLibrary: any;
interface Window {
  RubricLibrary?: any;
}
declare var AssignCompPicker: any;
declare var GradeChange: any;
declare var Grader: any;
declare var QuizData: any;
declare var refreshSidebarGrades: any;
interface Window {
  QuizData?: any;
}
declare var rerenderKeeping: any;
declare var ExpandMotion: any;
interface Window {
  ExpandMotion?: any;
}
declare var AssignToolbar: any;
declare var printFileName: any;
declare var setPrintTitle: any;
declare var ClassResults: any;
interface Window {
  ClassResults?: any;
}
declare var RubricWords: any;
declare var ObsCapture: any;
declare var ObsFollowUps: any;
interface Window {
  ObsFollowUps?: any;
}
declare var MarkUp: any;
interface Window {
  MarkUp?: any;
}
declare var GraderTop: any;
declare var GraderView: any;
declare var GraderTools: any;
declare var GraderFoot: any;
declare var GraderDivider: any;
interface Window {
  GraderTop?: any;
  GraderView?: any;
  GraderTools?: any;
  GraderFoot?: any;
  GraderDivider?: any;
}
declare var CardMenu: any;
declare var CommentLint: any;
declare var ReportScores: any;
interface Window {
  CommentLint?: any;
}
declare var MarkupDraw: any;
interface Window {
  MarkupDraw?: any;
}

// Write Comments (teacher/report-wc*.js), the Reports page's first tab.
declare var ReportWc: any;
declare var ReportWcParts: any;
declare var ReportWcBoxes: any;
declare var ReportWcBoxesMore: any;
declare var ReportWcDraw: any;
declare var ReportWcComment: any;
declare var ReportWcClass: any;
declare var ReportWcCard: any;
declare var ReportWcHost: any;
declare var ReportWcEnv: any;
declare var ReportWcAct: any;
declare var ReportWcLook: any;
declare var ReportWcHabits: any;
declare var CommentBankHabits: any;
declare var ReportQnMotion: any;
declare var COMMENT_BANK: { sentences: any[]; [key: string]: any };

// Write Your Work: a student's typed work as data (shared/writing-model.js, writing-rule.js,
// writing-html.js, writing-paste-lines.js, writing-paste.js).
interface Window {
  WritingModel: any;
  WritingRule: any;
  WritingHtml: any;
  // Write Your Work on the student's page (W4): s/writing-edit.js, writing-keys.js, writing-view.js,
  // writing-drafts.js and send-writing.js.
  WritingEdit: any;
  WritingKeys: any;
  WritingView: any;
  WritingDrafts: any;
  SendWriting: any;
  // A Word file becomes writing (docs/plans/word-files-plan.md): shared/word-writing.js, s/send-word.js, s/send-word-view.js.
  WordWriting: any;
  SendWord: any;
  SendWordView: any;
  SendWordKeep: any;
  SendWordFrom: any;
  // shared/data-teacher-writing.js (2026113001): a teacher's Add Work with a Word file.
  // The grader's comments on writing (W6): teacher/writing-marks.js, writing-comments-view.js, writing-comments.js.
  WritingMarks: any;
  WritingCommentsView: any;
  WritingComments: any;
  // Returned writing on the student's page (W7): s/writing-returned.js.
  WritingReturned: any;
  // The phone's grading card (W8): teacher-mobile/grade-writing.js.
  MGradeWriting: any;
  MGradeWritingComments: any;
  WritingPasteLines: any;
  WritingPaste: any;
}
