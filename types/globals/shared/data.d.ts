// What shared/data.js sets for other files to use, as the type check sees it.
declare function getReturnedScores(cid: string): Record<string, Score[]> | null;
interface Window {
  // The data layer's namespace (shared/data.js and the data-*.js files).
  // Only what a checked file calls is typed; the rest is unknown until
  // those files are checked.
  v2: {
    listAssessmentCopies(copyGroup: string): Promise<RpcResult<'list_assessment_copies'>>;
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
    saveTeacherPreferences(patch: import('../../database').Json): unknown;
    deleteRubric(id: string): Promise<RpcResult<'delete_rubric'>>;
    [name: string]: unknown;
  };
}
// shared/data.js defines these two as plain functions, and that file is not
// checked. A var of the same name gives every call in a checked file the
// typed signature; the function in shared/data.js still runs as it is.
declare var _rpcOrNoop: <N extends RpcName>(name: N, params: RpcArgs<N>, options?: unknown) => Promise<RpcResult<N>>;
declare var _callRpcWithAuthGuard: <N extends RpcName>(
  name: N,
  params: RpcArgs<N>,
  options?: unknown,
) => Promise<RpcResult<N>>;
// shared/data.js holds this while getRevisionFirstCell reads a first version.
declare var _firstVersionScope: { cid: string; sid: string; aid: string; entries: unknown } | null;
declare var COURSES: Record<string, any>;
declare function isCourseArchived(cid: string): boolean;
// Set on window by shared/data.js; read by name in files not type-checked yet.
declare var GB: any;
declare var __FV_CACHE_FIRST: any;
declare var __FV_CLASS_BUNDLE: any;
declare var clearColumnScores: any;
declare var clearRowScores: any;
declare var clearScore: any;
declare var fillRubric: any;
declare var getReturnedRubricCheckIds: any;
declare var setCellStatus: any;
declare var submitSupportReport: any;
declare var upsertCellScore: any;
