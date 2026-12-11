// What shared/data-landing.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _attemptInitialBootstrap: typeof import('../../../shared/data-landing.js')._attemptInitialBootstrap;
declare var _bootstrapWithRetry: typeof import('../../../shared/data-landing.js')._bootstrapWithRetry;
declare var _enterDegradedMode: typeof import('../../../shared/data-landing.js')._enterDegradedMode;
declare var _scheduleRecoveryProbe: typeof import('../../../shared/data-landing.js')._scheduleRecoveryProbe;
declare var _attemptRecoveryProbe: typeof import('../../../shared/data-landing.js')._attemptRecoveryProbe;
declare var retrySupabaseRecovery: typeof import('../../../shared/data-landing.js').retrySupabaseRecovery;
declare var _exitDegradedMode: typeof import('../../../shared/data-landing.js')._exitDegradedMode;
declare var _migrateAssignmentStatusFormat: typeof import('../../../shared/data-landing.js')._migrateAssignmentStatusFormat;
declare var _scopeLocalDataToTeacher: typeof import('../../../shared/data-landing.js')._scopeLocalDataToTeacher;
declare var _purgeUnlistedCourseData: typeof import('../../../shared/data-landing.js')._purgeUnlistedCourseData;
declare var _releaseDiscardsByClassList: typeof import('../../../shared/data-landing.js')._releaseDiscardsByClassList;
declare var _removeLocalKeys: typeof import('../../../shared/data-landing.js')._removeLocalKeys;
declare var _configFromTeacher: typeof import('../../../shared/data-landing.js')._configFromTeacher;
declare var _takeBootstrap: typeof import('../../../shared/data-landing.js')._takeBootstrap;
declare var _signInWait: typeof import('../../../shared/data-landing.js')._signInWait;
declare var _savedClassListFor: typeof import('../../../shared/data-landing.js')._savedClassListFor;
declare var _holdForSignIn: typeof import('../../../shared/data-landing.js')._holdForSignIn;
declare var _serverClassListAfterDraw: typeof import('../../../shared/data-landing.js')._serverClassListAfterDraw;
declare var initAllCourses: typeof import('../../../shared/data-landing.js').initAllCourses;
