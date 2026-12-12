// What s/student.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var StudentPage: typeof import('../../../s/student.js').StudentPage;
// The page's state, which s/student.js describes and the student page's classic files read by this name.
type StudentPageState = import('../../../s/student.js').StudentPageState;
