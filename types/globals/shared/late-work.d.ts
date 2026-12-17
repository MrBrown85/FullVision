// What shared/late-work.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var LateWork: typeof import('../../../shared/late-work.ts').LateWork;
