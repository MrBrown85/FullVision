// What shared/student-view.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var StudentView: typeof import('../../../shared/student-view.ts').StudentView;
