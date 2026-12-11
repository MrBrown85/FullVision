// What teacher/student-cards.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var StudentCards: typeof import('../../../teacher/student-cards.js').StudentCards;

// StudentCards itself is a top-level var in teacher/student-cards.js, which the check now reads directly.
