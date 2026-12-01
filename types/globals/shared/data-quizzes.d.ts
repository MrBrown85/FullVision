// What shared/data-quizzes.js sets for other files to use, as the type check sees it.
declare var QuizData: any;
interface Window {
  QuizData?: any;
}
