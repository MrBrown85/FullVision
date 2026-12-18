// What shared/data-quizzes.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QUIZ_POINTS_MAX: typeof import('../../../shared/data-quizzes.ts').QUIZ_POINTS_MAX;
declare var QUIZ_NUMBER_MAX: typeof import('../../../shared/data-quizzes.ts').QUIZ_NUMBER_MAX;
declare var _QUIZ_V4: typeof import('../../../shared/data-quizzes.ts')._QUIZ_V4;
declare var _quizProbe: typeof import('../../../shared/data-quizzes.ts')._quizProbe;
declare var _quizHeld: typeof import('../../../shared/data-quizzes.ts')._quizHeld;
declare var _quizChain: typeof import('../../../shared/data-quizzes.ts')._quizChain;
declare var quizDefaults: typeof import('../../../shared/data-quizzes.ts').quizDefaults;
declare var _quizOnDevice: typeof import('../../../shared/data-quizzes.ts')._quizOnDevice;
declare var quizzesOffered: typeof import('../../../shared/data-quizzes.ts').quizzesOffered;
declare var probeQuizzes: typeof import('../../../shared/data-quizzes.ts').probeQuizzes;
declare var quizNewId: typeof import('../../../shared/data-quizzes.ts').quizNewId;
declare var quizTrim: typeof import('../../../shared/data-quizzes.ts').quizTrim;
declare var _quizText: typeof import('../../../shared/data-quizzes.ts')._quizText;
declare var _quizBool: typeof import('../../../shared/data-quizzes.ts')._quizBool;
declare var _quizSorted: typeof import('../../../shared/data-quizzes.ts')._quizSorted;
declare var quizPayloadProblem: typeof import('../../../shared/data-quizzes.ts').quizPayloadProblem;
declare var _quizDemoKey: typeof import('../../../shared/data-quizzes.ts')._quizDemoKey;
declare var _quizDemoLoad: typeof import('../../../shared/data-quizzes.ts')._quizDemoLoad;
declare var _quizDemoReply: typeof import('../../../shared/data-quizzes.ts')._quizDemoReply;
declare var _quizDemoSave: typeof import('../../../shared/data-quizzes.ts')._quizDemoSave;
declare var saveDemoQuizSeed: typeof import('../../../shared/data-quizzes.ts').saveDemoQuizSeed;
declare var _quizUnsentFind: typeof import('../../../shared/data-quizzes.ts')._quizUnsentFind;
declare var getQuiz: typeof import('../../../shared/data-quizzes.ts').getQuiz;
declare var loadQuiz: typeof import('../../../shared/data-quizzes.ts').loadQuiz;
declare var saveQuiz: typeof import('../../../shared/data-quizzes.ts').saveQuiz;
declare var forgetQuiz: typeof import('../../../shared/data-quizzes.ts').forgetQuiz;
declare var copyQuiz: typeof import('../../../shared/data-quizzes.ts').copyQuiz;

/** What shared/data-quizzes.ts puts on window.QuizData for the quiz files to read. */
interface QuizDataApi {
  offered: typeof import('../../../shared/data-quizzes.ts').quizzesOffered;
  onServer: typeof import('../../../shared/data-quizzes.ts')._quizOnServer;
  probe: typeof import('../../../shared/data-quizzes.ts').probeQuizzes;
  get: typeof import('../../../shared/data-quizzes.ts').getQuiz;
  load: typeof import('../../../shared/data-quizzes.ts').loadQuiz;
  save: typeof import('../../../shared/data-quizzes.ts').saveQuiz;
  copy: typeof import('../../../shared/data-quizzes.ts').copyQuiz;
  forget: typeof import('../../../shared/data-quizzes.ts').forgetQuiz;
  factsKnown: typeof import('../../../shared/data-quizzes.ts').quizFactsKnown;
  loadFacts: typeof import('../../../shared/data-quizzes.ts').quizLoadFacts;
  unsent: typeof import('../../../shared/data-quizzes.ts').quizUnsent;
  dropUnsent: typeof import('../../../shared/data-quizzes.ts').quizDropUnsent;
  trim: typeof import('../../../shared/data-quizzes.ts').quizTrim;
  defaults: typeof import('../../../shared/data-quizzes.ts').quizDefaults;
  problem: typeof import('../../../shared/data-quizzes.ts').quizPayloadProblem;
  refusalText: typeof import('../../../shared/data-quizzes.ts').quizRefusalText;
  newId: typeof import('../../../shared/data-quizzes.ts').quizNewId;
  STALE: typeof import('../../../shared/data-quizzes.ts').QUIZ_STALE;
  NOT_SAVED_YET: string;
  LIMITS: {
    questions: number;
    prompt: number;
    choice: number;
    choicesMin: number;
    choicesMax: number;
    why: number;
    points: number;
    number: number;
    short: number;
    shortAnswers: number;
    blanks: number;
  };
}
declare var QuizData: QuizDataApi;
interface Window {
  QuizData?: QuizDataApi;
}
// The quiz types other files name, from the module's own typedefs (a typedef in a module is not global).
type QuizKey = import('../../../shared/data-quizzes.ts').QuizKey;
type QuizQuestion = import('../../../shared/data-quizzes.ts').QuizQuestion;
type QuizReply = import('../../../shared/data-quizzes.ts').QuizReply;
