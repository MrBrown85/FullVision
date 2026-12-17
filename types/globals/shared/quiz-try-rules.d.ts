// What shared/quiz-try-rules.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizAnswerText: typeof import('../../../shared/quiz-try-rules.ts').quizAnswerText;
declare var _quizMd5: typeof import('../../../shared/quiz-try-rules.ts')._quizMd5;
declare var _quizJsonbText: typeof import('../../../shared/quiz-try-rules.ts')._quizJsonbText;
declare var quizTrySeed: typeof import('../../../shared/quiz-try-rules.ts').quizTrySeed;
declare var quizItemOrder: typeof import('../../../shared/quiz-try-rules.ts').quizItemOrder;
declare var quizTryChoices: typeof import('../../../shared/quiz-try-rules.ts').quizTryChoices;
declare var quizNewQuestionOrder: typeof import('../../../shared/quiz-try-rules.ts').quizNewQuestionOrder;
declare var quizKeepPassages: typeof import('../../../shared/quiz-try-rules.ts').quizKeepPassages;
