// What shared/data-quizzes.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QUIZ_POINTS_MAX: typeof import('../../../shared/data-quizzes.js').QUIZ_POINTS_MAX;
declare var QUIZ_NUMBER_MAX: typeof import('../../../shared/data-quizzes.js').QUIZ_NUMBER_MAX;
declare var _QUIZ_V4: typeof import('../../../shared/data-quizzes.js')._QUIZ_V4;
declare var _quizProbe: typeof import('../../../shared/data-quizzes.js')._quizProbe;
declare var _quizHeld: typeof import('../../../shared/data-quizzes.js')._quizHeld;
declare var _quizChain: typeof import('../../../shared/data-quizzes.js')._quizChain;
declare var quizDefaults: typeof import('../../../shared/data-quizzes.js').quizDefaults;
declare var _quizOnDevice: typeof import('../../../shared/data-quizzes.js')._quizOnDevice;
declare var quizzesOffered: typeof import('../../../shared/data-quizzes.js').quizzesOffered;
declare var probeQuizzes: typeof import('../../../shared/data-quizzes.js').probeQuizzes;
declare var quizNewId: typeof import('../../../shared/data-quizzes.js').quizNewId;
declare var quizTrim: typeof import('../../../shared/data-quizzes.js').quizTrim;
declare var _quizText: typeof import('../../../shared/data-quizzes.js')._quizText;
declare var _quizBool: typeof import('../../../shared/data-quizzes.js')._quizBool;
declare var _quizSorted: typeof import('../../../shared/data-quizzes.js')._quizSorted;
declare var quizPayloadProblem: typeof import('../../../shared/data-quizzes.js').quizPayloadProblem;
declare var _quizDemoKey: typeof import('../../../shared/data-quizzes.js')._quizDemoKey;
declare var _quizDemoLoad: typeof import('../../../shared/data-quizzes.js')._quizDemoLoad;
declare var _quizDemoReply: typeof import('../../../shared/data-quizzes.js')._quizDemoReply;
declare var _quizDemoSave: typeof import('../../../shared/data-quizzes.js')._quizDemoSave;
declare var saveDemoQuizSeed: typeof import('../../../shared/data-quizzes.js').saveDemoQuizSeed;
declare var _quizUnsentFind: typeof import('../../../shared/data-quizzes.js')._quizUnsentFind;
declare var getQuiz: typeof import('../../../shared/data-quizzes.js').getQuiz;
declare var loadQuiz: typeof import('../../../shared/data-quizzes.js').loadQuiz;
declare var saveQuiz: typeof import('../../../shared/data-quizzes.js').saveQuiz;
declare var forgetQuiz: typeof import('../../../shared/data-quizzes.js').forgetQuiz;
declare var copyQuiz: typeof import('../../../shared/data-quizzes.js').copyQuiz;

declare var QuizData: any;
interface Window {
  QuizData?: any;
}
// The quiz types other files name, from the module's own typedefs (a typedef in a module is not global).
type QuizKey = import('../../../shared/data-quizzes.js').QuizKey;
type QuizQuestion = import('../../../shared/data-quizzes.js').QuizQuestion;
type QuizReply = import('../../../shared/data-quizzes.js').QuizReply;
