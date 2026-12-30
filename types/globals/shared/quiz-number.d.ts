// What shared/quiz-number.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizNumberRead: typeof import('../../../shared/quiz-number.ts').quizNumberRead;
declare var quizNumberUnit: typeof import('../../../shared/quiz-number.ts').quizNumberUnit;
