// What shared/data-class-loading.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _classLoads: typeof import('../../../shared/data-class-loading.ts')._classLoads;
declare var isClassLoaded: typeof import('../../../shared/data-class-loading.ts').isClassLoaded;
declare var loadClass: typeof import('../../../shared/data-class-loading.ts').loadClass;
declare var classesToPreload: typeof import('../../../shared/data-class-loading.ts').classesToPreload;
declare var _preloadFull: typeof import('../../../shared/data-class-loading.ts')._preloadFull;
declare var preloadClasses: typeof import('../../../shared/data-class-loading.ts').preloadClasses;
declare var initData: typeof import('../../../shared/data-class-loading.ts').initData;
declare var _initClassData: typeof import('../../../shared/data-class-loading.ts')._initClassData;
declare var _hasUnsentWrites: typeof import('../../../shared/data-class-loading.ts')._hasUnsentWrites;
declare var _hasLocalCopy: typeof import('../../../shared/data-class-loading.ts')._hasLocalCopy;
declare var _loadError: typeof import('../../../shared/data-class-loading.ts')._loadError;
declare var _courseLoadFailed: typeof import('../../../shared/data-class-loading.ts')._courseLoadFailed;
declare var _loadRetryTimer: typeof import('../../../shared/data-class-loading.ts')._loadRetryTimer;
declare var _loadRetryCount: typeof import('../../../shared/data-class-loading.ts')._loadRetryCount;
declare var courseLoadFailed: typeof import('../../../shared/data-class-loading.ts').courseLoadFailed;
