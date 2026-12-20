// What shared/bulletin-reactions.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var BULLETIN_REACTIONS: typeof import('../../../shared/bulletin-reactions.ts').BULLETIN_REACTIONS;
