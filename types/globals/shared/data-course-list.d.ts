// What shared/data-course-list.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var loadCourses: typeof import('../../../shared/data-course-list.ts').loadCourses;
declare var saveCourses: typeof import('../../../shared/data-course-list.ts').saveCourses;
declare var getConfig: typeof import('../../../shared/data-course-list.ts').getConfig;
declare var getActiveCourse: typeof import('../../../shared/data-course-list.ts').getActiveCourse;
declare var isCourseArchived: typeof import('../../../shared/data-course-list.ts').isCourseArchived;
