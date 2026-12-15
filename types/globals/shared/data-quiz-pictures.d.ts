// What shared/data-quiz-pictures.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QuizPictureStore: typeof import('../../../shared/data-quiz-pictures.js').QuizPictureStore;
// A typedef in a module is not global; data-quiz-pictures-send.js names this one.
type QuizPictureRecord = import('../../../shared/data-quiz-pictures.js').QuizPictureRecord;
