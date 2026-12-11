// What shared/data-quiz-pictures-send.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QuizPictures: typeof import('../../../shared/data-quiz-pictures-send.js').QuizPictures;
// teacher/quiz-creator-picture.js names the type as Window['QuizPictures'].
interface Window {
  QuizPictures?: typeof QuizPictures;
}
