// What shared/data-quiz-fix.js sets for other files to use, as the type check sees it.
declare var QuizFixData: any; // shared/data-quiz-fix.js: Show Answers to Everyone (quiz slice H3)
declare function quizFixesClosed(cid: string, aid: string): string;
declare function closeQuizFixes(cid: string, aid: string): Promise<{ ok: boolean }>;
