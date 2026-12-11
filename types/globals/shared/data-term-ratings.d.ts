// What shared/data-term-ratings.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getTermRatings: typeof import('../../../shared/data-term-ratings.js').getTermRatings;
declare var saveTermRatings: typeof import('../../../shared/data-term-ratings.js').saveTermRatings;
declare var getStudentTermRating: typeof import('../../../shared/data-term-ratings.js').getStudentTermRating;
declare var upsertTermRating: typeof import('../../../shared/data-term-ratings.js').upsertTermRating;
declare var _attendanceCount: typeof import('../../../shared/data-term-ratings.js')._attendanceCount;
declare var saveTermAttendance: typeof import('../../../shared/data-term-ratings.js').saveTermAttendance;
declare var getTermAttendance: typeof import('../../../shared/data-term-ratings.js').getTermAttendance;
declare var loadTermAttendance: typeof import('../../../shared/data-term-ratings.js').loadTermAttendance;
declare var _termNumber: typeof import('../../../shared/data-term-ratings.js')._termNumber;
declare var _TERM_RATING_WIRE: typeof import('../../../shared/data-term-ratings.js')._TERM_RATING_WIRE;
declare var _termRatingPatch: typeof import('../../../shared/data-term-ratings.js')._termRatingPatch;
declare var HABIT_KEYS: typeof import('../../../shared/data-term-ratings.js').HABIT_KEYS;
declare var _habitsWire: typeof import('../../../shared/data-term-ratings.js')._habitsWire;
declare var getReportConfig: typeof import('../../../shared/data-term-ratings.js').getReportConfig;
declare var saveReportConfig: typeof import('../../../shared/data-term-ratings.js').saveReportConfig;
declare var _defaultWidgetConfig: typeof import('../../../shared/data-term-ratings.js')._defaultWidgetConfig;
declare var getCardWidgetConfigFromRaw: typeof import('../../../shared/data-term-ratings.js').getCardWidgetConfigFromRaw;
declare var getCardWidgetConfig: typeof import('../../../shared/data-term-ratings.js').getCardWidgetConfig;
declare var saveCardWidgetConfig: typeof import('../../../shared/data-term-ratings.js').saveCardWidgetConfig;
declare var getDashboardPrefs: typeof import('../../../shared/data-term-ratings.js').getDashboardPrefs;
declare var saveDashboardPrefs: typeof import('../../../shared/data-term-ratings.js').saveDashboardPrefs;
declare var getViewPref: typeof import('../../../shared/data-term-ratings.js').getViewPref;
declare var saveViewPref: typeof import('../../../shared/data-term-ratings.js').saveViewPref;
declare var clearCardWidgetConfig: typeof import('../../../shared/data-term-ratings.js').clearCardWidgetConfig;
