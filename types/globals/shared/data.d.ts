// What shared/data.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _cache: typeof import('../../../shared/data.js')._cache;
declare var _DATA_KEYS: typeof import('../../../shared/data.js')._DATA_KEYS;
declare var _useSupabase: typeof import('../../../shared/data.js')._useSupabase;
declare var _teacherId: typeof import('../../../shared/data.js')._teacherId;
declare var _initPromise: typeof import('../../../shared/data.js')._initPromise;
declare var _storageFullKeys: typeof import('../../../shared/data.js')._storageFullKeys;
declare var _outboxRefused: typeof import('../../../shared/data.js')._outboxRefused;
declare var getSaveProblem: typeof import('../../../shared/data.js').getSaveProblem;
declare var _supabaseDegraded: typeof import('../../../shared/data.js')._supabaseDegraded;
declare var _degradedReason: typeof import('../../../shared/data.js')._degradedReason;
declare var _recoveryProbeTimer: typeof import('../../../shared/data.js')._recoveryProbeTimer;
declare var _recoveryProbeInFlight: typeof import('../../../shared/data.js')._recoveryProbeInFlight;
declare var _BOOTSTRAP_RETRY_DELAYS_MS: typeof import('../../../shared/data.js')._BOOTSTRAP_RETRY_DELAYS_MS;
declare var _RECOVERY_PROBE_INTERVAL_MS: typeof import('../../../shared/data.js')._RECOVERY_PROBE_INTERVAL_MS;
declare var _pendingLocalCids: typeof import('../../../shared/data.js')._pendingLocalCids;
declare var _localWrites: typeof import('../../../shared/data.js')._localWrites;
declare var _REFRESH_QUIET_MS: typeof import('../../../shared/data.js')._REFRESH_QUIET_MS;
declare var _markLocalWrite: typeof import('../../../shared/data.js')._markLocalWrite;
declare var _localWriteCount: typeof import('../../../shared/data.js')._localWriteCount;
declare var _syncStatus: typeof import('../../../shared/data.js')._syncStatus;
declare var _pendingSyncs: typeof import('../../../shared/data.js')._pendingSyncs;
declare var _lastSyncedAt: typeof import('../../../shared/data.js')._lastSyncedAt;
declare var getSyncStatus: typeof import('../../../shared/data.js').getSyncStatus;
declare var getLastSyncedAt: typeof import('../../../shared/data.js').getLastSyncedAt;
declare var isLongFormAuthContextActive: typeof import('../../../shared/data.js').isLongFormAuthContextActive;
declare var setLongFormAuthContext: typeof import('../../../shared/data.js').setLongFormAuthContext;
declare var clearLongFormAuthContext: typeof import('../../../shared/data.js').clearLongFormAuthContext;
declare var markLongFormSessionExpired: typeof import('../../../shared/data.js').markLongFormSessionExpired;
declare var waitForPendingSyncs: typeof import('../../../shared/data.js').waitForPendingSyncs;
declare var _trackPendingSync: typeof import('../../../shared/data.js')._trackPendingSync;
declare var _trackWriteSync: typeof import('../../../shared/data.js')._trackWriteSync;
declare var _withTimeout: typeof import('../../../shared/data.js')._withTimeout;
declare var getSyncDotState: typeof import('../../../shared/data.js').getSyncDotState;
declare var _updateSyncIndicator: typeof import('../../../shared/data.js')._updateSyncIndicator;
declare var retryFromSyncDot: typeof import('../../../shared/data.js').retryFromSyncDot;
declare var isSupabaseDegraded: typeof import('../../../shared/data.js').isSupabaseDegraded;
declare var _migrateCourseDataLocalToCanonical: typeof import('../../../shared/data.js')._migrateCourseDataLocalToCanonical;
declare var _courseSyncChannel: typeof import('../../../shared/data.js')._courseSyncChannel;
declare var _courseSyncCourseId: typeof import('../../../shared/data.js')._courseSyncCourseId;
declare var _isGradebookField: typeof import('../../../shared/data.js')._isGradebookField;
declare var _refreshState: typeof import('../../../shared/data.js')._refreshState;
declare var _handleExternalCourseUpdate: typeof import('../../../shared/data.js')._handleExternalCourseUpdate;
declare var _runCourseRefresh: typeof import('../../../shared/data.js')._runCourseRefresh;
declare var _waitForQuietCourse: typeof import('../../../shared/data.js')._waitForQuietCourse;
declare var _refreshMustSkip: typeof import('../../../shared/data.js')._refreshMustSkip;
declare var _ECHO_SAFE_RPCS: typeof import('../../../shared/data.js')._ECHO_SAFE_RPCS;
declare var _echoNeedsReload: typeof import('../../../shared/data.js')._echoNeedsReload;
declare var _noteOutboxSend: typeof import('../../../shared/data.js')._noteOutboxSend;
declare var _isOwnChangeEcho: typeof import('../../../shared/data.js')._isOwnChangeEcho;
declare var _unsubscribeCourseSyncCursor: typeof import('../../../shared/data.js')._unsubscribeCourseSyncCursor;
declare var _subscribeCourseSyncCursor: typeof import('../../../shared/data.js')._subscribeCourseSyncCursor;
declare var _initCrossTab: typeof import('../../../shared/data.js')._initCrossTab;
declare var _broadcastChange: typeof import('../../../shared/data.js')._broadcastChange;
declare var _applyingRemoteRekey: typeof import('../../../shared/data.js')._applyingRemoteRekey;
declare var _applyRemoteRekey: typeof import('../../../shared/data.js')._applyRemoteRekey;
declare var _rerenderDeferred: typeof import('../../../shared/data.js')._rerenderDeferred;
declare var _invalidateAndRerender: typeof import('../../../shared/data.js')._invalidateAndRerender;
declare var _initVisibilityRefresh: typeof import('../../../shared/data.js')._initVisibilityRefresh;
declare var _classLoads: typeof import('../../../shared/data.js')._classLoads;
declare var isClassLoaded: typeof import('../../../shared/data.js').isClassLoaded;
declare var loadClass: typeof import('../../../shared/data.js').loadClass;
declare var classesToPreload: typeof import('../../../shared/data.js').classesToPreload;
declare var _preloadFull: typeof import('../../../shared/data.js')._preloadFull;
declare var preloadClasses: typeof import('../../../shared/data.js').preloadClasses;
declare var initData: typeof import('../../../shared/data.js').initData;
declare var _initClassData: typeof import('../../../shared/data.js')._initClassData;
declare var _hasUnsentWrites: typeof import('../../../shared/data.js')._hasUnsentWrites;
declare var _hasLocalCopy: typeof import('../../../shared/data.js')._hasLocalCopy;
declare var courseDayOf: typeof import('../../../shared/data.js').courseDayOf;
declare var courseToday: typeof import('../../../shared/data.js').courseToday;
declare var _settingsRead: typeof import('../../../shared/data.js')._settingsRead;
declare var _persistLoadedField: typeof import('../../../shared/data.js')._persistLoadedField;
declare var _SERVER_STATE_FIELDS: typeof import('../../../shared/data.js')._SERVER_STATE_FIELDS;
declare var _serverState: typeof import('../../../shared/data.js')._serverState;
declare var _cloneValue: typeof import('../../../shared/data.js')._cloneValue;
declare var _rememberServerState: typeof import('../../../shared/data.js')._rememberServerState;
declare var _hasServerState: typeof import('../../../shared/data.js')._hasServerState;
declare var _serverStateOr: typeof import('../../../shared/data.js')._serverStateOr;
declare var _forgetServerState: typeof import('../../../shared/data.js')._forgetServerState;
declare var _keptText: typeof import('../../../shared/data.js')._keptText;
declare var _scoresApart: typeof import('../../../shared/data.js')._scoresApart;
declare var _keepText: typeof import('../../../shared/data.js')._keepText;
declare var _keptValue: typeof import('../../../shared/data.js')._keptValue;
declare var _baselineUndo: typeof import('../../../shared/data.js')._baselineUndo;
declare var _dismissOverriddenScoreWrites: typeof import('../../../shared/data.js')._dismissOverriddenScoreWrites;
declare var _dismissOverriddenStatusWrites: typeof import('../../../shared/data.js')._dismissOverriddenStatusWrites;
declare var _writeRefusals: typeof import('../../../shared/data.js')._writeRefusals;
declare var _onWriteRefused: typeof import('../../../shared/data.js')._onWriteRefused;
declare var _idRekeys: typeof import('../../../shared/data.js')._idRekeys;
declare var _applyIdRekeysToScores: typeof import('../../../shared/data.js')._applyIdRekeysToScores;
declare var _applyIdRekeysToStatuses: typeof import('../../../shared/data.js')._applyIdRekeysToStatuses;
declare var _idmapRaw: typeof import('../../../shared/data.js')._idmapRaw;
declare var _idmapCache: typeof import('../../../shared/data.js')._idmapCache;
declare var _idmap: typeof import('../../../shared/data.js')._idmap;
declare var _writeIdmap: typeof import('../../../shared/data.js')._writeIdmap;
declare var _newEntryId: typeof import('../../../shared/data.js')._newEntryId;
declare var _pendingKey: typeof import('../../../shared/data.js')._pendingKey;
declare var _registerPendingCreate: typeof import('../../../shared/data.js')._registerPendingCreate;
declare var _unregisterPendingCreate: typeof import('../../../shared/data.js')._unregisterPendingCreate;
declare var _pendingCreateFor: typeof import('../../../shared/data.js')._pendingCreateFor;
declare var _pendingCreatesByEntry: typeof import('../../../shared/data.js')._pendingCreatesByEntry;
declare var _isPendingLocalId: typeof import('../../../shared/data.js')._isPendingLocalId;
declare var _isSendableId: typeof import('../../../shared/data.js')._isSendableId;
declare var _P_ID_KINDS: typeof import('../../../shared/data.js')._P_ID_KINDS;
declare var _paramKind: typeof import('../../../shared/data.js')._paramKind;
declare var _blockedLocalIds: typeof import('../../../shared/data.js')._blockedLocalIds;
declare var _resolveKnownId: typeof import('../../../shared/data.js')._resolveKnownId;
declare var _applyKnownRekeys: typeof import('../../../shared/data.js')._applyKnownRekeys;
declare var _rekeyField: typeof import('../../../shared/data.js')._rekeyField;
declare var _rekeyRowId: typeof import('../../../shared/data.js')._rekeyRowId;
declare var _rekeyObjectKey: typeof import('../../../shared/data.js')._rekeyObjectKey;
declare var _rekey: typeof import('../../../shared/data.js')._rekey;
declare var _onCreateLanded: typeof import('../../../shared/data.js')._onCreateLanded;
declare var _onCreateAbandoned: typeof import('../../../shared/data.js')._onCreateAbandoned;
declare var _onOutboxEvent: typeof import('../../../shared/data.js')._onOutboxEvent;
declare var _prunePendingCreates: typeof import('../../../shared/data.js')._prunePendingCreates;
declare var _registerLocalRows: typeof import('../../../shared/data.js')._registerLocalRows;
declare var _isMissingRpcError: typeof import('../../../shared/data.js')._isMissingRpcError;
declare var _canonicalRosterRowsToStudents: typeof import('../../../shared/data.js')._canonicalRosterRowsToStudents;
declare var _assessmentFromDetail: typeof import('../../../shared/data.js')._assessmentFromDetail;
declare var _pushHydratedScore: typeof import('../../../shared/data.js')._pushHydratedScore;
declare var _scoreEntryFromCanonical: typeof import('../../../shared/data.js')._scoreEntryFromCanonical;
declare var _assessmentById: typeof import('../../../shared/data.js')._assessmentById;
declare var _rubricForAssessment: typeof import('../../../shared/data.js')._rubricForAssessment;
declare var _rubricCriterionById: typeof import('../../../shared/data.js')._rubricCriterionById;
declare var _noteOnlyScoreKey: typeof import('../../../shared/data.js')._noteOnlyScoreKey;
declare var scoreKeyInfo: typeof import('../../../shared/data.js').scoreKeyInfo;
declare var _gradebookCellsToScoreCache: typeof import('../../../shared/data.js')._gradebookCellsToScoreCache;
declare var _v2GradebookToCache: typeof import('../../../shared/data.js')._v2GradebookToCache;
declare var _loadError: typeof import('../../../shared/data.js')._loadError;
declare var _courseLoadFailed: typeof import('../../../shared/data.js')._courseLoadFailed;
declare var _loadRetryTimer: typeof import('../../../shared/data.js')._loadRetryTimer;
declare var _loadRetryCount: typeof import('../../../shared/data.js')._loadRetryCount;
declare var retryActiveCourseLoad: typeof import('../../../shared/data.js').retryActiveCourseLoad;
declare var courseLoadFailed: typeof import('../../../shared/data.js').courseLoadFailed;
declare var _loadCourseFromLS: typeof import('../../../shared/data.js')._loadCourseFromLS;
declare var _safeParseLS: typeof import('../../../shared/data.js')._safeParseLS;
declare var _safeLSSet: typeof import('../../../shared/data.js')._safeLSSet;
declare var _readCopy: typeof import('../../../shared/data.js')._readCopy;
declare var _saveCopy: typeof import('../../../shared/data.js')._saveCopy;
declare var _loadCoursesFromLS: typeof import('../../../shared/data.js')._loadCoursesFromLS;
declare var _saveCourseField: typeof import('../../../shared/data.js')._saveCourseField;
declare var _loadPersistedCourseFieldSnapshot: typeof import('../../../shared/data.js')._loadPersistedCourseFieldSnapshot;
declare var _canonicalCoursesToBlob: typeof import('../../../shared/data.js')._canonicalCoursesToBlob;
declare var _coursesBeforeBoot: typeof import('../../../shared/data.js')._coursesBeforeBoot;
declare var loadCourses: typeof import('../../../shared/data.js').loadCourses;
declare var saveCourses: typeof import('../../../shared/data.js').saveCourses;
declare var COURSES: typeof import('../../../shared/data.js').COURSES;
declare var getConfig: typeof import('../../../shared/data.js').getConfig;
declare var _rubricKeyedScores: typeof import('../../../shared/data.js')._rubricKeyedScores;
declare var _rubricsRev: typeof import('../../../shared/data.js')._rubricsRev;
declare var _noteRubricsSet: typeof import('../../../shared/data.js')._noteRubricsSet;
declare var _returnedSets: typeof import('../../../shared/data.js')._returnedSets;
declare var _gradeReturnsLoadedFor: typeof import('../../../shared/data.js')._gradeReturnsLoadedFor;
declare var _gradeReturnsReadThisSession: typeof import('../../../shared/data.js')._gradeReturnsReadThisSession;
declare var _gradeReturnsStale: typeof import('../../../shared/data.js')._gradeReturnsStale;
declare var _movingClass: typeof import('../../../shared/data.js')._movingClass;
declare var _serverStudentPage: typeof import('../../../shared/data.js')._serverStudentPage;
declare var START_HOLDING_WAIT_MS: typeof import('../../../shared/data.js').START_HOLDING_WAIT_MS;
declare var RETURN_SETTINGS_ASK_MS: typeof import('../../../shared/data.js').RETURN_SETTINGS_ASK_MS;
declare var _gradeReturnsRefresh: typeof import('../../../shared/data.js')._gradeReturnsRefresh;
declare var _returnedHere: typeof import('../../../shared/data.js')._returnedHere;
declare var RETURNED_NOT_LOADED: typeof import('../../../shared/data.js').RETURNED_NOT_LOADED;
declare var _groupWriteDepth: typeof import('../../../shared/data.js')._groupWriteDepth;
declare var getActiveCourse: typeof import('../../../shared/data.js').getActiveCourse;
declare var isCourseArchived: typeof import('../../../shared/data.js').isCourseArchived;
declare var _callRpcWithAuthGuard: typeof import('../../../shared/data.js')._callRpcWithAuthGuard;
declare var _reportMissingRpc: typeof import('../../../shared/data.js')._reportMissingRpc;
declare var _writesEnabled: typeof import('../../../shared/data.js')._writesEnabled;
declare var _isDemoSession: typeof import('../../../shared/data.js')._isDemoSession;
declare var _outboxConfigured: typeof import('../../../shared/data.js')._outboxConfigured;
declare var _outbox: typeof import('../../../shared/data.js')._outbox;
declare var _writeRpc: typeof import('../../../shared/data.js')._writeRpc;
declare var _rpcOrNoop: typeof import('../../../shared/data.js')._rpcOrNoop;
declare var DIBELS_PERIODS: typeof import('../../../shared/data.js').DIBELS_PERIODS;
declare var _DIBELS_FIELDS: typeof import('../../../shared/data.js')._DIBELS_FIELDS;
declare var _studentWorkRekeyed: typeof import('../../../shared/data.js')._studentWorkRekeyed;
declare var _firstVersionScope: typeof import('../../../shared/data.js')._firstVersionScope;
declare var _studentsTodayScope: typeof import('../../../shared/data.js')._studentsTodayScope;
declare var withStudentsToday: typeof import('../../../shared/data.js').withStudentsToday;
declare var hasPendingLocalCid: typeof import('../../../shared/data.js').hasPendingLocalCid;
declare var RESOURCE_MAX_PAGES: typeof import('../../../shared/data.js').RESOURCE_MAX_PAGES;
declare var RESOURCE_TITLE_MAX: typeof import('../../../shared/data.js').RESOURCE_TITLE_MAX;
declare var RESOURCE_URL_MAX: typeof import('../../../shared/data.js').RESOURCE_URL_MAX;
declare var _HANDOUT_UPLOADS_KEY: typeof import('../../../shared/data.js')._HANDOUT_UPLOADS_KEY;
declare var _RES_REFRESH_MS: typeof import('../../../shared/data.js')._RES_REFRESH_MS;
declare var _resMemo: typeof import('../../../shared/data.js')._resMemo;
declare var _resReadAt: typeof import('../../../shared/data.js')._resReadAt;
declare var _resReading: typeof import('../../../shared/data.js')._resReading;
declare var _resMissing: typeof import('../../../shared/data.js')._resMissing;
declare var getReturnedScores: typeof import('../../../shared/data.js').getReturnedScores;
declare var getReturnedRubricCheckIds: typeof import('../../../shared/data.js').getReturnedRubricCheckIds;
declare var v2: typeof import('../../../shared/data.js').v2;
declare var GB: typeof import('../../../shared/data.js').GB;
declare var submitSupportReport: typeof import('../../../shared/data.js').submitSupportReport;

interface Window {
  __MOBILE?: boolean;
  __V2_GRADEBOOK_READY?: boolean;
}
declare var __FV_CACHE_FIRST: any;
declare var __FV_CLASS_BUNDLE: any;

// The data layer's namespace (shared/data.js and the data-*.js files), typed by hand. data.js's `v2` is
// `window.v2 || {}`, which reads itself, so data.js names this type for it. Only what a checked file calls is typed;
// the rest is unknown until those files are checked.
interface V2Api {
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
  setStudentNote(enrollmentId: string, body: string): Promise<RpcResult<'set_student_note'>>;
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
  saveTermRating(enrollmentId: string, term: number, payload: unknown, opts?: { madeAt?: string | null }): unknown;
  saveTeacherPreferences(patch: import('../../database').Json): unknown;
  deleteRubric(id: string): Promise<RpcResult<'delete_rubric'>>;
  // Read by shared/data.js.
  getAssessmentDetail(id: string): Promise<any>;
  getLearningMap(courseId: string): Promise<any>;
  [name: string]: unknown;
}
