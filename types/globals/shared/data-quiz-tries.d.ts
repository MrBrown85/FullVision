// What shared/data-quiz-tries.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _qtHeld: typeof import('../../../shared/data-quiz-tries.ts')._qtHeld;
declare var _qtOnDevice: typeof import('../../../shared/data-quiz-tries.ts')._qtOnDevice;
declare var quizDemoAnswered: typeof import('../../../shared/data-quiz-tries.ts').quizDemoAnswered;
declare var getQuizTries: typeof import('../../../shared/data-quiz-tries.ts').getQuizTries;
declare var loadQuizTries: typeof import('../../../shared/data-quiz-tries.ts').loadQuizTries;
declare var _qtWrite: typeof import('../../../shared/data-quiz-tries.ts')._qtWrite;
declare var _qtFindTry: typeof import('../../../shared/data-quiz-tries.ts')._qtFindTry;
declare var _qtDemoChange: typeof import('../../../shared/data-quiz-tries.ts')._qtDemoChange;
declare var saveDemoQuizTriesSeed: typeof import('../../../shared/data-quiz-tries.ts').saveDemoQuizTriesSeed;

// Set on window by shared/data-quiz-tries.ts; read by name in files not type-checked yet.
declare var QuizTries: {
  get: typeof import('../../../shared/data-quiz-tries.ts').getQuizTries;
  load: typeof import('../../../shared/data-quiz-tries.ts').loadQuizTries;
  mark: typeof import('../../../shared/data-quiz-tries.ts').markQuizAnswer;
  level: typeof import('../../../shared/data-quiz-tries.ts').levelQuizAnswer;
  reopen: typeof import('../../../shared/data-quiz-tries.ts').reopenQuiz;
  confirm: typeof import('../../../shared/data-quiz-tries.ts').confirmQuizMarks;
  written: (typeof import('../../../shared/data-quiz-written.ts').QuizWritten)['record'];
  setWritten: (typeof import('../../../shared/data-quiz-written.ts').QuizWritten)['setRecord'];
};
