// What shared/data-quiz-tries.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _qtHeld: typeof import('../../../shared/data-quiz-tries.js')._qtHeld;
declare var _qtOnDevice: typeof import('../../../shared/data-quiz-tries.js')._qtOnDevice;
declare var quizDemoAnswered: typeof import('../../../shared/data-quiz-tries.js').quizDemoAnswered;
declare var getQuizTries: typeof import('../../../shared/data-quiz-tries.js').getQuizTries;
declare var loadQuizTries: typeof import('../../../shared/data-quiz-tries.js').loadQuizTries;
declare var _qtWrite: typeof import('../../../shared/data-quiz-tries.js')._qtWrite;
declare var _qtFindTry: typeof import('../../../shared/data-quiz-tries.js')._qtFindTry;
declare var _qtDemoChange: typeof import('../../../shared/data-quiz-tries.js')._qtDemoChange;
declare var saveDemoQuizTriesSeed: typeof import('../../../shared/data-quiz-tries.js').saveDemoQuizTriesSeed;

// Set on window by shared/data-quiz-tries.js; read by name in files not type-checked yet.
declare var QuizTries: any;
