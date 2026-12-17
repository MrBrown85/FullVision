// What teacher/team-change.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var TeamChangeDialog: typeof import('../../../teacher/team-change.ts').TeamChangeDialog;
