# Quiz Types: the Student Page's Polish

Three fixes on the student's quiz, after the design polish pass (`docs/status/quiz-design-polish.md`). In a pull request, not merged. No grade, no data and no saved behaviour changes; Demo Mode shows all of it.

- **An icon on every worded button it named**: Next Unanswered has a down arrow (the Ordering item's Move Down, its box cut to the arrow) and Send Answers the paper plane Send Fixes has, on the questions' foot and on Ready to Send. `s/quiz.css` draws them before the words, as `s/rec.css` draws Send Your Work's, so Preview as a Student shows them too. To keep the count's bar one line wherever it was, the gap between the count and Next Unanswered is 8 px and the link has no padding of its own. At 412 px in a wide font at Larger, where the words had under 2 px to spare, Next Unanswered now takes its own line (the bar grows from 68 to 91 px there, as it already did at 320 to 390 px at Larger).
- **No grey words**: "Question 1 of 13", Answered, the saved line, Fix Your Answers' count, Sent's and Pick Up Where You Left Off's lines, the tries note, Sent's question words and the returned view's Your Result are in the page's ink. The board drew "Question 1 of 13" grey; Colin's rule (no grey text) wins.
- **A picture keeps its room from the first frame**: the page asks for a quiz's pictures, with their sizes, before it draws the quiz (`StudentQuizPicture.ready`, waiting up to 1.5 s while "Opening your quiz…" shows), when it opens and when a returned quiz opens, so the picture's box is as tall from the first frame and nothing under it moves. A picture slower than 1.5 s comes in as before.

Still without an icon on the student's quiz: Go Back and Answer, Send Anyway, Go Back, Try Again, Carry On at Question N, and the cards' Start the Quiz and See Your Quiz.

Specs: `e2e/quiz-student-fit.spec.js` (icons fit at 320, 390 and 430 px at each Text Size in both fonts; the picture's first frame, answering and returned; no grey words on any quiz screen; each fails on the code before) and `e2e/student-text-size-sweep.spec.js` (the icons on every quiz screen). Chromium and WebKit.
