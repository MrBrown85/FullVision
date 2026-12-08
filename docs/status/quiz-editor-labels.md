# Quiz Creator Labels and the Result Word at Larger Text

Two fixes before the `quizTypes` build switch turns on. In a pull request, not merged. No migration and no edge function change.

- **No grey words in the Quiz Creator's boxes**: the question's box is named by the label Question above it, in the text's colour, as a Passage's Title and Text are; each choice's box by its letter (A, B, C) beside it, a label for the box. Their names for a screen reader stay Question 1 and Choice A. Nothing in the Creator or the student's quiz has a placeholder now (`tests/quiz-no-placeholder.test.js`, `tests/quiz-creator.test.js`).
- **The result word on a returned piece** ("Developing", 30 px bold, `s/page-view.css` `.sp-fb-big`) is drawn 30 px on the screen at every Text Size, so it fits a 320 px phone at Larger (246 px) in a wide font; a competency's level drops under its name rather than breaking a word of it ("Communicating"), on every returned piece as the quiz's already did. The student-page Text Size sweep (`e2e/student-text-size-sweep.spec.js`) checks the word inside its card on every screen that has one, with a new screen, Your Feedback on Developing.

Not changed: the quiz card drawn with `quizCreator2` turned off on a device (`teacher/quiz-card-draw.js`, the escape hatch) keeps its old placeholders, and the questionnaire's Other box keeps "Type your answer" (`s/question-kinds.js`).
