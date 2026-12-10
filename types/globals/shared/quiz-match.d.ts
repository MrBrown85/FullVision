// What shared/quiz-match.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizMatchItems: typeof import('../../../shared/quiz-match.js').quizMatchItems;
declare var quizMatchForm: typeof import('../../../shared/quiz-match.js').quizMatchForm;
declare var quizMatchWords: typeof import('../../../shared/quiz-match.js').quizMatchWords;
