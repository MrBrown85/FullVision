// What shared/data-quiz-tries.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _QT_QUIET: typeof import('../../../shared/data-quiz-tries.js')._QT_QUIET;
declare var _qtHeld: typeof import('../../../shared/data-quiz-tries.js')._qtHeld;
declare var _qtOnDevice: typeof import('../../../shared/data-quiz-tries.js')._qtOnDevice;
declare var _qtKey: typeof import('../../../shared/data-quiz-tries.js')._qtKey;
declare var _qtLoad: typeof import('../../../shared/data-quiz-tries.js')._qtLoad;
declare var _qtSave: typeof import('../../../shared/data-quiz-tries.js')._qtSave;
declare var _qtDemoReply: typeof import('../../../shared/data-quiz-tries.js')._qtDemoReply;
declare var quizDemoAnswered: typeof import('../../../shared/data-quiz-tries.js').quizDemoAnswered;
declare var getQuizTries: typeof import('../../../shared/data-quiz-tries.js').getQuizTries;
declare var loadQuizTries: typeof import('../../../shared/data-quiz-tries.js').loadQuizTries;
declare var _qtWrite: typeof import('../../../shared/data-quiz-tries.js')._qtWrite;
declare var _qtFindTry: typeof import('../../../shared/data-quiz-tries.js')._qtFindTry;
declare var _qtDemoChange: typeof import('../../../shared/data-quiz-tries.js')._qtDemoChange;
declare var _qtAnswerWrite: typeof import('../../../shared/data-quiz-tries.js')._qtAnswerWrite;
declare var markQuizAnswer: typeof import('../../../shared/data-quiz-tries.js').markQuizAnswer;
declare var levelQuizAnswer: typeof import('../../../shared/data-quiz-tries.js').levelQuizAnswer;
declare var reopenQuiz: typeof import('../../../shared/data-quiz-tries.js').reopenQuiz;
declare var confirmQuizMarks: typeof import('../../../shared/data-quiz-tries.js').confirmQuizMarks;
declare var _qwKey: typeof import('../../../shared/data-quiz-tries.js')._qwKey;
declare var quizWritten: typeof import('../../../shared/data-quiz-tries.js').quizWritten;
declare var setQuizWritten: typeof import('../../../shared/data-quiz-tries.js').setQuizWritten;
declare var saveDemoQuizTriesSeed: typeof import('../../../shared/data-quiz-tries.js').saveDemoQuizTriesSeed;

// Set on window by shared/data-quiz-tries.js; read by name in files not type-checked yet.
declare var QuizTries: any;
