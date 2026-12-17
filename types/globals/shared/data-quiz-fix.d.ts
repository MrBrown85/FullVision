// What shared/data-quiz-fix.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QuizFixData: typeof import('../../../shared/data-quiz-fix.ts').QuizFixData;
