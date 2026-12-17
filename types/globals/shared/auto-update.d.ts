// What shared/auto-update.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _autoUpdate: typeof import('../../../shared/auto-update.ts')._autoUpdate;
declare var _autoUpdateSafeNow: typeof import('../../../shared/auto-update.ts')._autoUpdateSafeNow;
