declare var QuizPictures: typeof import('../../../shared/data-quiz-pictures-send.ts').QuizPictures;
// teacher/quiz-creator-picture.ts names the type as Window['QuizPictures'].
interface Window {
  QuizPictures?: typeof QuizPictures;
}
