// What teacher/page-assignments.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var PageAssignments: typeof import('../../../teacher/page-assignments.js').PageAssignments;

// Set on window by teacher/page-assignments.js; read by name in files not type-checked yet.
declare var toggleFocusStudent: any;
