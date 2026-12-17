// What s/rec-data.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var RecData: typeof import('../../../s/rec-data.ts').RecData;
