// What shared/saved-copy-cleanup.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _purgeStaleSavedCopies: typeof import('../../../shared/saved-copy-cleanup.ts')._purgeStaleSavedCopies;
declare var _evictOldestSavedCopy: typeof import('../../../shared/saved-copy-cleanup.ts')._evictOldestSavedCopy;
