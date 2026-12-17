// What shared/data-quiz-passages.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizPassagesProblem: typeof import('../../../shared/data-quiz-passages.ts').quizPassagesProblem;
declare var quizPassageOf: typeof import('../../../shared/data-quiz-passages.ts').quizPassageOf;
declare var quizPassagesKept: typeof import('../../../shared/data-quiz-passages.ts').quizPassagesKept;
declare var quizPassagesCopied: typeof import('../../../shared/data-quiz-passages.ts').quizPassagesCopied;
