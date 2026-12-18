// What shared/data-overrides.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _fillOverrideCalculated: typeof import('../../../shared/data-overrides.ts')._fillOverrideCalculated;
declare var getOverrides: typeof import('../../../shared/data-overrides.ts').getOverrides;
declare var saveOverrides: typeof import('../../../shared/data-overrides.ts').saveOverrides;
