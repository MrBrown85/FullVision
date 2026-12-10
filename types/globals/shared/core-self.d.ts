// What shared/core-self.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var coreSelfTerm: typeof import('../../../shared/core-self.js').coreSelfTerm;
declare var coreSelfRatings: typeof import('../../../shared/core-self.js').coreSelfRatings;
