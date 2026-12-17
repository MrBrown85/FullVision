// What shared/quiz-order.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizOrderForm: typeof import('../../../shared/quiz-order.ts').quizOrderForm;
declare var quizOrderText: typeof import('../../../shared/quiz-order.ts').quizOrderText;
declare var quizOrderWords: typeof import('../../../shared/quiz-order.ts').quizOrderWords;
