// What shared/data-quiz-later.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var canFillBlank: typeof import('../../../shared/data-quiz-later.ts').canFillBlank;
declare var quizLaterItem: typeof import('../../../shared/data-quiz-later.ts').quizLaterItem;
declare var quizLaterHold: typeof import('../../../shared/data-quiz-later.ts').quizLaterHold;
declare var QuizLater: typeof import('../../../shared/data-quiz-later.ts').QuizLater;
