// What shared/data-gradebook-from-server.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _gradebookCellsToScoreCache: typeof import('../../../shared/data-gradebook-from-server.ts')._gradebookCellsToScoreCache;
declare var _v2GradebookToCache: typeof import('../../../shared/data-gradebook-from-server.ts')._v2GradebookToCache;
