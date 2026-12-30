// What shared/data-markup-student.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getStudentMarkup: typeof import('../../../shared/data-markup-student.ts').getStudentMarkup;
declare var getStudentMarkCounts: typeof import('../../../shared/data-markup-student.ts').getStudentMarkCounts;
