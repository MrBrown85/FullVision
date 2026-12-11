// What teacher/team-hooks.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var TeamHooks: typeof import('../../../teacher/team-hooks.js').TeamHooks;
