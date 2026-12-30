// What shared/seed-data.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var DEFAULT_COURSES: typeof import('../../../shared/seed-data.js').DEFAULT_COURSES;
declare var LEARNING_MAP: typeof import('../../../shared/seed-data.js').LEARNING_MAP;
declare var seedIfNeeded: typeof import('../../../shared/seed-data.js').seedIfNeeded;
declare var seedDemoBulletins: typeof import('../../../shared/seed-data.js').seedDemoBulletins;
declare var seedDemoAfterStudentPage: typeof import('../../../shared/seed-data.js').seedDemoAfterStudentPage;
