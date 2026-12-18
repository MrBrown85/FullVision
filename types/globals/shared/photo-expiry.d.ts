// What shared/photo-expiry.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var PhotoExpiry: typeof import('../../../shared/photo-expiry.ts').PhotoExpiry;
