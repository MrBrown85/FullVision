// What shared/quiz-match.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizMatchItems: typeof import('../../../shared/quiz-match.ts').quizMatchItems;
declare var quizMatchForm: typeof import('../../../shared/quiz-match.ts').quizMatchForm;
declare var quizMatchWords: typeof import('../../../shared/quiz-match.ts').quizMatchWords;
