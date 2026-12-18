// What shared/class-copies.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var ClassCopies: typeof import('../../../shared/class-copies.ts').ClassCopies;
// A test sets it so a cached part read before ready() throws.
declare var __FV_COPIES_STRICT: boolean | undefined;
