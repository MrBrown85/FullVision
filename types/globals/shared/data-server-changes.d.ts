// What shared/data-server-changes.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _courseSyncChannel: typeof import('../../../shared/data-server-changes.ts')._courseSyncChannel;
declare var _courseSyncCourseId: typeof import('../../../shared/data-server-changes.ts')._courseSyncCourseId;
declare var _isGradebookField: typeof import('../../../shared/data-server-changes.ts')._isGradebookField;
declare var _refreshState: typeof import('../../../shared/data-server-changes.ts')._refreshState;
declare var _handleExternalCourseUpdate: typeof import('../../../shared/data-server-changes.ts')._handleExternalCourseUpdate;
declare var _runCourseRefresh: typeof import('../../../shared/data-server-changes.ts')._runCourseRefresh;
declare var _waitForQuietCourse: typeof import('../../../shared/data-server-changes.ts')._waitForQuietCourse;
declare var _refreshMustSkip: typeof import('../../../shared/data-server-changes.ts')._refreshMustSkip;
declare var _ECHO_SAFE_RPCS: typeof import('../../../shared/data-server-changes.ts')._ECHO_SAFE_RPCS;
declare var _echoNeedsReload: typeof import('../../../shared/data-server-changes.ts')._echoNeedsReload;
declare var _noteOutboxSend: typeof import('../../../shared/data-server-changes.ts')._noteOutboxSend;
declare var _isOwnChangeEcho: typeof import('../../../shared/data-server-changes.ts')._isOwnChangeEcho;
declare var _unsubscribeCourseSyncCursor: typeof import('../../../shared/data-server-changes.ts')._unsubscribeCourseSyncCursor;
declare var _subscribeCourseSyncCursor: typeof import('../../../shared/data-server-changes.ts')._subscribeCourseSyncCursor;
declare var _initVisibilityRefresh: typeof import('../../../shared/data-server-changes.ts')._initVisibilityRefresh;
