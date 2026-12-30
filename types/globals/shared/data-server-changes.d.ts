// What shared/data-server-changes.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _refreshState: typeof import('../../../shared/data-server-changes.ts')._refreshState;
declare var _handleExternalCourseUpdate: typeof import('../../../shared/data-server-changes.ts')._handleExternalCourseUpdate;
declare var _waitForQuietCourse: typeof import('../../../shared/data-server-changes.ts')._waitForQuietCourse;
declare var _refreshMustSkip: typeof import('../../../shared/data-server-changes.ts')._refreshMustSkip;
declare var _ECHO_SAFE_RPCS: typeof import('../../../shared/data-server-changes.ts')._ECHO_SAFE_RPCS;
declare var _echoNeedsReload: typeof import('../../../shared/data-server-changes.ts')._echoNeedsReload;
declare var _initVisibilityRefresh: typeof import('../../../shared/data-server-changes.ts')._initVisibilityRefresh;
