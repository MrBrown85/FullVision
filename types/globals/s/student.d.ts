// What s/student.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var StudentPage: typeof import('../../../s/student.ts').StudentPage & StudentPageExtras;
// The page's state, which s/student.ts describes and the student page's classic files read by this name.
type StudentPageState = import('../../../s/student.ts').StudentPageState;
type StudentSlip = import('../../../s/student.ts').StudentSlip;
