// What shared/data-resources-state.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var RESOURCE_MAX_PAGES: typeof import('../../../shared/data-resources-state.ts').RESOURCE_MAX_PAGES;
declare var RESOURCE_TITLE_MAX: typeof import('../../../shared/data-resources-state.ts').RESOURCE_TITLE_MAX;
declare var RESOURCE_URL_MAX: typeof import('../../../shared/data-resources-state.ts').RESOURCE_URL_MAX;
declare var _HANDOUT_UPLOADS_KEY: typeof import('../../../shared/data-resources-state.ts')._HANDOUT_UPLOADS_KEY;
declare var _RES_REFRESH_MS: typeof import('../../../shared/data-resources-state.ts')._RES_REFRESH_MS;
declare var _resMemo: typeof import('../../../shared/data-resources-state.ts')._resMemo;
declare var _resReadAt: typeof import('../../../shared/data-resources-state.ts')._resReadAt;
declare var _resReading: typeof import('../../../shared/data-resources-state.ts')._resReading;
declare var _resMissing: typeof import('../../../shared/data-resources-state.ts')._resMissing;
