// What teacher/page-assignments.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var PageAssignments: typeof import('../../../teacher/page-assignments.ts').PageAssignments;

// Set on window by teacher/page-assignments.ts; read by name in files not type-checked yet.
interface Window {
  /** Set by the assignments page while open; the sidebar's rows call it by name. */
  toggleFocusStudent?: typeof import('../../../teacher/assign-focus.ts').AssignFocus.toggleFocusStudent;
}
