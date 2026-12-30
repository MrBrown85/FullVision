// What shared/data-reflect.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getCourseFeedbackOptions: typeof import('../../../shared/data-reflect.ts').getCourseFeedbackOptions;
declare var getReflectOnFeedback: typeof import('../../../shared/data-reflect.ts').getReflectOnFeedback;
declare var setCourseFeedbackOptions: typeof import('../../../shared/data-reflect.ts').setCourseFeedbackOptions;
declare var getStudentPageOptions: typeof import('../../../shared/data-reflect.ts').getStudentPageOptions;
declare var effectiveShowOverallGrade: typeof import('../../../shared/data-reflect.ts').effectiveShowOverallGrade;
