// What shared/build-flags.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var BuildFlags: typeof import('../../../shared/build-flags.js').BuildFlags;
