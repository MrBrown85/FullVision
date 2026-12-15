// What teacher/quiz-builder.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var QuizBuilder: typeof import('../../../teacher/quiz-builder.js').QuizBuilder;
