// What shared/quiz-blanks.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var quizBlankIds: typeof import('../../../shared/quiz-blanks.js').quizBlankIds;
declare var quizBlanksForm: typeof import('../../../shared/quiz-blanks.js').quizBlanksForm;
declare var quizBlanksWords: typeof import('../../../shared/quiz-blanks.js').quizBlanksWords;
