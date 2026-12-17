// What shared/quiz-number.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QUIZ_NUMBER_TEXT_MAX: typeof import('../../../shared/quiz-number.ts').QUIZ_NUMBER_TEXT_MAX;
declare var QUIZ_NUMBER_UNIT_MAX: typeof import('../../../shared/quiz-number.ts').QUIZ_NUMBER_UNIT_MAX;
declare var quizNumberRead: typeof import('../../../shared/quiz-number.ts').quizNumberRead;
declare var quizStudentBody: typeof import('../../../shared/quiz-number.ts').quizStudentBody;
declare var quizNumberUnit: typeof import('../../../shared/quiz-number.ts').quizNumberUnit;
declare var quizNumberFigure: typeof import('../../../shared/quiz-number.ts').quizNumberFigure;
declare var quizNumberFractions: typeof import('../../../shared/quiz-number.ts').quizNumberFractions;
declare var quizNumberReadBack: typeof import('../../../shared/quiz-number.ts').quizNumberReadBack;
declare var quizNumberWords: typeof import('../../../shared/quiz-number.ts').quizNumberWords;
