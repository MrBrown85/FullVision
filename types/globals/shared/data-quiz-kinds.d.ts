// What shared/data-quiz-kinds.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QUIZ_SHORT_MAX: typeof import('../../../shared/data-quiz-kinds.ts').QUIZ_SHORT_MAX;
declare var QUIZ_SHORT_ANSWERS_MAX: typeof import('../../../shared/data-quiz-kinds.ts').QUIZ_SHORT_ANSWERS_MAX;
declare var QUIZ_BLANKS_MAX: typeof import('../../../shared/data-quiz-kinds.ts').QUIZ_BLANKS_MAX;
declare var QUIZ_KINDS: typeof import('../../../shared/data-quiz-kinds.ts').QUIZ_KINDS;
declare var QUIZ_CHOICE_KINDS: typeof import('../../../shared/data-quiz-kinds.ts').QUIZ_CHOICE_KINDS;
declare var quizKeyProblem: typeof import('../../../shared/data-quiz-kinds.ts').quizKeyProblem;
declare var _quizKeyOf: typeof import('../../../shared/data-quiz-kinds.ts')._quizKeyOf;
