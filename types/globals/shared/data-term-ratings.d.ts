// What shared/data-term-ratings.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getTermRatings: typeof import('../../../shared/data-term-ratings.ts').getTermRatings;
declare var getStudentTermRating: typeof import('../../../shared/data-term-ratings.ts').getStudentTermRating;
declare var getTermAttendance: typeof import('../../../shared/data-term-ratings.ts').getTermAttendance;
declare var loadTermAttendance: typeof import('../../../shared/data-term-ratings.ts').loadTermAttendance;
declare var _termNumber: typeof import('../../../shared/data-term-ratings.ts')._termNumber;
declare var _termRatingPatch: typeof import('../../../shared/data-term-ratings.ts')._termRatingPatch;
declare var HABIT_KEYS: typeof import('../../../shared/data-term-ratings.ts').HABIT_KEYS;
declare var _habitsWire: typeof import('../../../shared/data-term-ratings.ts')._habitsWire;
declare var getReportConfig: typeof import('../../../shared/data-term-ratings.ts').getReportConfig;
declare var saveReportConfig: typeof import('../../../shared/data-term-ratings.ts').saveReportConfig;
