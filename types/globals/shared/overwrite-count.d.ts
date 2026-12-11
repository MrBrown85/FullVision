// What shared/overwrite-count.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var OverwriteCount: typeof import('../../../shared/overwrite-count.js').OverwriteCount;
