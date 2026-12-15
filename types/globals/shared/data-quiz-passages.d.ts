// What shared/data-quiz-passages.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QUIZ_PASSAGES_MAX: typeof import('../../../shared/data-quiz-passages.js').QUIZ_PASSAGES_MAX;
declare var QUIZ_PASSAGE_TITLE_MAX: typeof import('../../../shared/data-quiz-passages.js').QUIZ_PASSAGE_TITLE_MAX;
declare var QUIZ_PASSAGE_TEXT_MAX: typeof import('../../../shared/data-quiz-passages.js').QUIZ_PASSAGE_TEXT_MAX;
declare var quizPassagesProblem: typeof import('../../../shared/data-quiz-passages.js').quizPassagesProblem;
declare var quizPassageOf: typeof import('../../../shared/data-quiz-passages.js').quizPassageOf;
declare var quizPassagesKept: typeof import('../../../shared/data-quiz-passages.js').quizPassagesKept;
declare var quizPassagesCopied: typeof import('../../../shared/data-quiz-passages.js').quizPassagesCopied;
