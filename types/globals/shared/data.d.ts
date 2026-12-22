// What shared/data.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _cache: typeof import('../../../shared/data.ts')._cache;
declare var _DATA_KEYS: typeof import('../../../shared/data.ts')._DATA_KEYS;
declare var _useSupabase: typeof import('../../../shared/data.ts')._useSupabase;
declare var _teacherId: typeof import('../../../shared/data.ts')._teacherId;
declare var _initPromise: typeof import('../../../shared/data.ts')._initPromise;
declare var _storageFullKeys: typeof import('../../../shared/data.ts')._storageFullKeys;
declare var _outboxRefused: typeof import('../../../shared/data.ts')._outboxRefused;
declare var getSaveProblem: typeof import('../../../shared/data.ts').getSaveProblem;
declare var _supabaseDegraded: typeof import('../../../shared/data.ts')._supabaseDegraded;
declare var _degradedReason: typeof import('../../../shared/data.ts')._degradedReason;
declare var _recoveryProbeTimer: typeof import('../../../shared/data.ts')._recoveryProbeTimer;
declare var _recoveryProbeInFlight: typeof import('../../../shared/data.ts')._recoveryProbeInFlight;
declare var _BOOTSTRAP_RETRY_DELAYS_MS: typeof import('../../../shared/data.ts')._BOOTSTRAP_RETRY_DELAYS_MS;
declare var _RECOVERY_PROBE_INTERVAL_MS: typeof import('../../../shared/data.ts')._RECOVERY_PROBE_INTERVAL_MS;
declare var _pendingLocalCids: typeof import('../../../shared/data.ts')._pendingLocalCids;
declare var _localWrites: typeof import('../../../shared/data.ts')._localWrites;
declare var _REFRESH_QUIET_MS: typeof import('../../../shared/data.ts')._REFRESH_QUIET_MS;
declare var _markLocalWrite: typeof import('../../../shared/data.ts')._markLocalWrite;
declare var _localWriteCount: typeof import('../../../shared/data.ts')._localWriteCount;
declare var _syncStatus: typeof import('../../../shared/data.ts')._syncStatus;
declare var _pendingSyncs: typeof import('../../../shared/data.ts')._pendingSyncs;
declare var _lastSyncedAt: typeof import('../../../shared/data.ts')._lastSyncedAt;
declare var getSyncStatus: typeof import('../../../shared/data.ts').getSyncStatus;
declare var getLastSyncedAt: typeof import('../../../shared/data.ts').getLastSyncedAt;
declare var isLongFormAuthContextActive: typeof import('../../../shared/data.ts').isLongFormAuthContextActive;
declare var setLongFormAuthContext: typeof import('../../../shared/data.ts').setLongFormAuthContext;
declare var clearLongFormAuthContext: typeof import('../../../shared/data.ts').clearLongFormAuthContext;
declare var markLongFormSessionExpired: typeof import('../../../shared/data.ts').markLongFormSessionExpired;
declare var waitForPendingSyncs: typeof import('../../../shared/data.ts').waitForPendingSyncs;
declare var _trackPendingSync: typeof import('../../../shared/data.ts')._trackPendingSync;
declare var _trackWriteSync: typeof import('../../../shared/data.ts')._trackWriteSync;
declare var _withTimeout: typeof import('../../../shared/data.ts')._withTimeout;
declare var getSyncDotState: typeof import('../../../shared/data.ts').getSyncDotState;
declare var _updateSyncIndicator: typeof import('../../../shared/data.ts')._updateSyncIndicator;
declare var retryFromSyncDot: typeof import('../../../shared/data.ts').retryFromSyncDot;
declare var isSupabaseDegraded: typeof import('../../../shared/data.ts').isSupabaseDegraded;
declare var _migrateCourseDataLocalToCanonical: typeof import('../../../shared/data.ts')._migrateCourseDataLocalToCanonical;
declare var _courseSyncChannel: typeof import('../../../shared/data.ts')._courseSyncChannel;
declare var _courseSyncCourseId: typeof import('../../../shared/data.ts')._courseSyncCourseId;
declare var _isGradebookField: typeof import('../../../shared/data.ts')._isGradebookField;
declare var _refreshState: typeof import('../../../shared/data.ts')._refreshState;
declare var _handleExternalCourseUpdate: typeof import('../../../shared/data.ts')._handleExternalCourseUpdate;
declare var _runCourseRefresh: typeof import('../../../shared/data.ts')._runCourseRefresh;
declare var _waitForQuietCourse: typeof import('../../../shared/data.ts')._waitForQuietCourse;
declare var _refreshMustSkip: typeof import('../../../shared/data.ts')._refreshMustSkip;
declare var _ECHO_SAFE_RPCS: typeof import('../../../shared/data.ts')._ECHO_SAFE_RPCS;
declare var _echoNeedsReload: typeof import('../../../shared/data.ts')._echoNeedsReload;
declare var _noteOutboxSend: typeof import('../../../shared/data.ts')._noteOutboxSend;
declare var _isOwnChangeEcho: typeof import('../../../shared/data.ts')._isOwnChangeEcho;
declare var _unsubscribeCourseSyncCursor: typeof import('../../../shared/data.ts')._unsubscribeCourseSyncCursor;
declare var _subscribeCourseSyncCursor: typeof import('../../../shared/data.ts')._subscribeCourseSyncCursor;
declare var _initCrossTab: typeof import('../../../shared/data.ts')._initCrossTab;
declare var _broadcastChange: typeof import('../../../shared/data.ts')._broadcastChange;
declare var _applyingRemoteRekey: typeof import('../../../shared/data.ts')._applyingRemoteRekey;
declare var _applyRemoteRekey: typeof import('../../../shared/data.ts')._applyRemoteRekey;
declare var _rerenderDeferred: typeof import('../../../shared/data.ts')._rerenderDeferred;
declare var _invalidateAndRerender: typeof import('../../../shared/data.ts')._invalidateAndRerender;
declare var _initVisibilityRefresh: typeof import('../../../shared/data.ts')._initVisibilityRefresh;
declare var _revalidateActiveClass: typeof import('../../../shared/data.ts')._revalidateActiveClass;
declare var _classLoads: typeof import('../../../shared/data.ts')._classLoads;
declare var isClassLoaded: typeof import('../../../shared/data.ts').isClassLoaded;
declare var loadClass: typeof import('../../../shared/data.ts').loadClass;
declare var classesToPreload: typeof import('../../../shared/data.ts').classesToPreload;
declare var _preloadFull: typeof import('../../../shared/data.ts')._preloadFull;
declare var preloadClasses: typeof import('../../../shared/data.ts').preloadClasses;
declare var initData: typeof import('../../../shared/data.ts').initData;
declare var _initClassData: typeof import('../../../shared/data.ts')._initClassData;
declare var _hasUnsentWrites: typeof import('../../../shared/data.ts')._hasUnsentWrites;
declare var _hasLocalCopy: typeof import('../../../shared/data.ts')._hasLocalCopy;
declare var courseDayOf: typeof import('../../../shared/data.ts').courseDayOf;
declare var courseToday: typeof import('../../../shared/data.ts').courseToday;
declare var _settingsRead: typeof import('../../../shared/data.ts')._settingsRead;
declare var _persistLoadedField: typeof import('../../../shared/data.ts')._persistLoadedField;
declare var _SERVER_STATE_FIELDS: typeof import('../../../shared/data.ts')._SERVER_STATE_FIELDS;
declare var _serverState: typeof import('../../../shared/data.ts')._serverState;
declare var _cloneValue: typeof import('../../../shared/data.ts')._cloneValue;
declare var _rememberServerState: typeof import('../../../shared/data.ts')._rememberServerState;
declare var _hasServerState: typeof import('../../../shared/data.ts')._hasServerState;
declare var _serverStateOr: typeof import('../../../shared/data.ts')._serverStateOr;
declare var _forgetServerState: typeof import('../../../shared/data.ts')._forgetServerState;
declare var _keptText: typeof import('../../../shared/data.ts')._keptText;
declare var _scoresApart: typeof import('../../../shared/data.ts')._scoresApart;
declare var _keepText: typeof import('../../../shared/data.ts')._keepText;
declare var _keptValue: typeof import('../../../shared/data.ts')._keptValue;
declare var _baselineUndo: typeof import('../../../shared/data.ts')._baselineUndo;
declare var _dismissOverriddenScoreWrites: typeof import('../../../shared/data.ts')._dismissOverriddenScoreWrites;
declare var _dismissOverriddenStatusWrites: typeof import('../../../shared/data.ts')._dismissOverriddenStatusWrites;
declare var _writeRefusals: typeof import('../../../shared/data.ts')._writeRefusals;
declare var _onWriteRefused: typeof import('../../../shared/data.ts')._onWriteRefused;
declare var _idRekeys: typeof import('../../../shared/data.ts')._idRekeys;
declare var _applyIdRekeysToScores: typeof import('../../../shared/data.ts')._applyIdRekeysToScores;
declare var _applyIdRekeysToStatuses: typeof import('../../../shared/data.ts')._applyIdRekeysToStatuses;
declare var _idmapRaw: typeof import('../../../shared/data.ts')._idmapRaw;
declare var _idmapCache: typeof import('../../../shared/data.ts')._idmapCache;
declare var _idmap: typeof import('../../../shared/data.ts')._idmap;
declare var _writeIdmap: typeof import('../../../shared/data.ts')._writeIdmap;
declare var _newEntryId: typeof import('../../../shared/data.ts')._newEntryId;
declare var _pendingKey: typeof import('../../../shared/data.ts')._pendingKey;
declare var _registerPendingCreate: typeof import('../../../shared/data.ts')._registerPendingCreate;
declare var _unregisterPendingCreate: typeof import('../../../shared/data.ts')._unregisterPendingCreate;
declare var _pendingCreateFor: typeof import('../../../shared/data.ts')._pendingCreateFor;
declare var _pendingCreatesByEntry: typeof import('../../../shared/data.ts')._pendingCreatesByEntry;
declare var _isPendingLocalId: typeof import('../../../shared/data.ts')._isPendingLocalId;
declare var _isSendableId: typeof import('../../../shared/data.ts')._isSendableId;
declare var _P_ID_KINDS: typeof import('../../../shared/data.ts')._P_ID_KINDS;
declare var _paramKind: typeof import('../../../shared/data.ts')._paramKind;
declare var _blockedLocalIds: typeof import('../../../shared/data.ts')._blockedLocalIds;
declare var _resolveKnownId: typeof import('../../../shared/data.ts')._resolveKnownId;
declare var _applyKnownRekeys: typeof import('../../../shared/data.ts')._applyKnownRekeys;
declare var _rekeyField: typeof import('../../../shared/data.ts')._rekeyField;
declare var _rekeyRowId: typeof import('../../../shared/data.ts')._rekeyRowId;
declare var _rekeyObjectKey: typeof import('../../../shared/data.ts')._rekeyObjectKey;
declare var _rekey: typeof import('../../../shared/data.ts')._rekey;
declare var _onCreateLanded: typeof import('../../../shared/data.ts')._onCreateLanded;
declare var _onCreateAbandoned: typeof import('../../../shared/data.ts')._onCreateAbandoned;
declare var _onOutboxEvent: typeof import('../../../shared/data.ts')._onOutboxEvent;
declare var _prunePendingCreates: typeof import('../../../shared/data.ts')._prunePendingCreates;
declare var _registerLocalRows: typeof import('../../../shared/data.ts')._registerLocalRows;
declare var _isMissingRpcError: typeof import('../../../shared/data.ts')._isMissingRpcError;
declare var _canonicalRosterRowsToStudents: typeof import('../../../shared/data.ts')._canonicalRosterRowsToStudents;
declare var _assessmentFromDetail: typeof import('../../../shared/data.ts')._assessmentFromDetail;
declare var _pushHydratedScore: typeof import('../../../shared/data.ts')._pushHydratedScore;
declare var _scoreEntryFromCanonical: typeof import('../../../shared/data.ts')._scoreEntryFromCanonical;
declare var _assessmentById: typeof import('../../../shared/data.ts')._assessmentById;
declare var _rubricForAssessment: typeof import('../../../shared/data.ts')._rubricForAssessment;
declare var _rubricCriterionById: typeof import('../../../shared/data.ts')._rubricCriterionById;
declare var _noteOnlyScoreKey: typeof import('../../../shared/data.ts')._noteOnlyScoreKey;
declare var scoreKeyInfo: typeof import('../../../shared/data.ts').scoreKeyInfo;
declare var _gradebookCellsToScoreCache: typeof import('../../../shared/data.ts')._gradebookCellsToScoreCache;
declare var _v2GradebookToCache: typeof import('../../../shared/data.ts')._v2GradebookToCache;
declare var _loadError: typeof import('../../../shared/data.ts')._loadError;
declare var _courseLoadFailed: typeof import('../../../shared/data.ts')._courseLoadFailed;
declare var _loadRetryTimer: typeof import('../../../shared/data.ts')._loadRetryTimer;
declare var _loadRetryCount: typeof import('../../../shared/data.ts')._loadRetryCount;
declare var retryActiveCourseLoad: typeof import('../../../shared/data.ts').retryActiveCourseLoad;
declare var courseLoadFailed: typeof import('../../../shared/data.ts').courseLoadFailed;
declare var _loadCourseFromLS: typeof import('../../../shared/data.ts')._loadCourseFromLS;
declare var _safeParseLS: typeof import('../../../shared/data.ts')._safeParseLS;
declare var _safeLSSet: typeof import('../../../shared/data.ts')._safeLSSet;
declare var _readCopy: typeof import('../../../shared/data.ts')._readCopy;
declare var _saveCopy: typeof import('../../../shared/data.ts')._saveCopy;
declare var _loadCoursesFromLS: typeof import('../../../shared/data.ts')._loadCoursesFromLS;
declare var _saveCourseField: typeof import('../../../shared/data.ts')._saveCourseField;
declare var _loadPersistedCourseFieldSnapshot: typeof import('../../../shared/data.ts')._loadPersistedCourseFieldSnapshot;
declare var _canonicalCoursesToBlob: typeof import('../../../shared/data.ts')._canonicalCoursesToBlob;
declare var _coursesBeforeBoot: typeof import('../../../shared/data.ts')._coursesBeforeBoot;
declare var loadCourses: typeof import('../../../shared/data.ts').loadCourses;
declare var saveCourses: typeof import('../../../shared/data.ts').saveCourses;
declare var COURSES: typeof import('../../../shared/data.ts').COURSES;
declare var getConfig: typeof import('../../../shared/data.ts').getConfig;
declare var _rubricKeyedScores: typeof import('../../../shared/data.ts')._rubricKeyedScores;
declare var _rubricsRev: typeof import('../../../shared/data.ts')._rubricsRev;
declare var _noteRubricsSet: typeof import('../../../shared/data.ts')._noteRubricsSet;
declare var _returnedSets: typeof import('../../../shared/data.ts')._returnedSets;
declare var _gradeReturnsLoadedFor: typeof import('../../../shared/data.ts')._gradeReturnsLoadedFor;
declare var _gradeReturnsReadThisSession: typeof import('../../../shared/data.ts')._gradeReturnsReadThisSession;
declare var _gradeReturnsStale: typeof import('../../../shared/data.ts')._gradeReturnsStale;
declare var _movingClass: typeof import('../../../shared/data.ts')._movingClass;
declare var _serverStudentPage: typeof import('../../../shared/data.ts')._serverStudentPage;
declare var START_HOLDING_WAIT_MS: typeof import('../../../shared/data.ts').START_HOLDING_WAIT_MS;
declare var RETURN_SETTINGS_ASK_MS: typeof import('../../../shared/data.ts').RETURN_SETTINGS_ASK_MS;
declare var _gradeReturnsRefresh: typeof import('../../../shared/data.ts')._gradeReturnsRefresh;
declare var _returnedHere: typeof import('../../../shared/data.ts')._returnedHere;
declare var RETURNED_NOT_LOADED: typeof import('../../../shared/data.ts').RETURNED_NOT_LOADED;
declare var _groupWriteDepth: typeof import('../../../shared/data.ts')._groupWriteDepth;
declare var getActiveCourse: typeof import('../../../shared/data.ts').getActiveCourse;
declare var isCourseArchived: typeof import('../../../shared/data.ts').isCourseArchived;
declare var _callRpcWithAuthGuard: typeof import('../../../shared/data.ts')._callRpcWithAuthGuard;
declare var _reportMissingRpc: typeof import('../../../shared/data.ts')._reportMissingRpc;
declare var _writesEnabled: typeof import('../../../shared/data.ts')._writesEnabled;
declare var _isDemoSession: typeof import('../../../shared/data.ts')._isDemoSession;
declare var _outboxConfigured: typeof import('../../../shared/data.ts')._outboxConfigured;
declare var _outbox: typeof import('../../../shared/data.ts')._outbox;
declare var _writeRpc: typeof import('../../../shared/data.ts')._writeRpc;
declare var _rpcOrNoop: typeof import('../../../shared/data.ts')._rpcOrNoop;
declare var DIBELS_PERIODS: typeof import('../../../shared/data.ts').DIBELS_PERIODS;
declare var _DIBELS_FIELDS: typeof import('../../../shared/data.ts')._DIBELS_FIELDS;
declare var _studentWorkRekeyed: typeof import('../../../shared/data.ts')._studentWorkRekeyed;
declare var _firstVersionScope: typeof import('../../../shared/data.ts')._firstVersionScope;
declare var _studentsTodayScope: typeof import('../../../shared/data.ts')._studentsTodayScope;
declare var withStudentsToday: typeof import('../../../shared/data.ts').withStudentsToday;
declare var hasPendingLocalCid: typeof import('../../../shared/data.ts').hasPendingLocalCid;
declare var RESOURCE_MAX_PAGES: typeof import('../../../shared/data.ts').RESOURCE_MAX_PAGES;
declare var RESOURCE_TITLE_MAX: typeof import('../../../shared/data.ts').RESOURCE_TITLE_MAX;
declare var RESOURCE_URL_MAX: typeof import('../../../shared/data.ts').RESOURCE_URL_MAX;
declare var _HANDOUT_UPLOADS_KEY: typeof import('../../../shared/data.ts')._HANDOUT_UPLOADS_KEY;
declare var _RES_REFRESH_MS: typeof import('../../../shared/data.ts')._RES_REFRESH_MS;
declare var _resMemo: typeof import('../../../shared/data.ts')._resMemo;
declare var _resReadAt: typeof import('../../../shared/data.ts')._resReadAt;
declare var _resReading: typeof import('../../../shared/data.ts')._resReading;
declare var _resMissing: typeof import('../../../shared/data.ts')._resMissing;
declare var getReturnedScores: typeof import('../../../shared/data.ts').getReturnedScores;
declare var getReturnedRubricCheckIds: typeof import('../../../shared/data.ts').getReturnedRubricCheckIds;
declare var v2: typeof import('../../../shared/data.ts').v2;
declare var GB: typeof import('../../../shared/data.ts').GB;
declare var submitSupportReport: typeof import('../../../shared/data.ts').submitSupportReport;

interface Window {
  __MOBILE?: boolean;
  __V2_GRADEBOOK_READY?: boolean;
}
declare var __FV_CACHE_FIRST: boolean | undefined; // false turns cache-first off (shared/data-class-bundle.ts)
declare var __FV_CLASS_BUNDLE: boolean | undefined; // false turns the class bundle off

// The data layer's namespace (shared/data.ts and the data-*.js files), typed by hand. data.js's `v2` is
// `window.v2 || {}`, which reads itself, so data.js names this type for it. Only what a checked file calls is typed;
// the rest is unknown until those files are checked.
interface V2Api {
  listAssessmentCopies(copyGroup: string): Promise<RpcResult<'list_assessment_copies'>>;
  saveSectionOverride(studentId: string, sectionId: string, level: number, reason: string): unknown;
  clearSectionOverride(studentId: string, sectionId: string): unknown;
  // The category and profile calls (shared/data-rpc-wrappers.ts). Each
  // resolves with what _rpcOrNoop resolves with.
  listCategories(courseId: string): Promise<RpcResult<'list_categories'>>;
  reorderCategories(ids: string[]): Promise<RpcResult<'reorder_categories'>>;
  saveCategories(courseId: string, rows: unknown, options?: unknown): Promise<RpcResult<'save_categories'>>;
  getStudentProfile(enrollmentId: string): Promise<RpcResult<'get_student_profile'>>;
  listCourseStudentProfiles(courseId: string): Promise<RpcResult<'list_course_student_profiles'>>;
  // The learning map, modules, notes, goals, ratings and preferences calls
  // (shared/data-rpc-wrappers.ts; saveTermRating is in shared/data.ts).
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
  // Read by shared/data.ts.
  getAssessmentDetail(id: string): Promise<RpcResult<'get_assessment_detail'>>;
  getLearningMap(courseId: string): Promise<RpcResult<'get_learning_map'>>;
  [name: string]: unknown;
}
