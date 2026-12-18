// What teacher/dash-bulletins.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var DashBulletins: typeof import('../../../teacher/dash-bulletins.ts').DashBulletins;
