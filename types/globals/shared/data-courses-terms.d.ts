// What shared/data-courses-terms.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var createCourse: typeof import('../../../shared/data-courses-terms.js').createCourse;
declare var updateCourse: typeof import('../../../shared/data-courses-terms.js').updateCourse;
declare var _nextVisibleCourseId: typeof import('../../../shared/data-courses-terms.js')._nextVisibleCourseId;
declare var _clearCourseLocalState: typeof import('../../../shared/data-courses-terms.js')._clearCourseLocalState;
declare var deleteCourseData: typeof import('../../../shared/data-courses-terms.js').deleteCourseData;
declare var getGradingScale: typeof import('../../../shared/data-courses-terms.js').getGradingScale;
declare var REPORTING_TERMS_MAX: typeof import('../../../shared/data-courses-terms.js').REPORTING_TERMS_MAX;
declare var _DATE_ONLY_RE: typeof import('../../../shared/data-courses-terms.js')._DATE_ONLY_RE;
declare var getReportingTerms: typeof import('../../../shared/data-courses-terms.js').getReportingTerms;
declare var reportingTermsError: typeof import('../../../shared/data-courses-terms.js').reportingTermsError;
declare var normalizeTermOrdinals: typeof import('../../../shared/data-courses-terms.js').normalizeTermOrdinals;
declare var TERM_SPANS: typeof import('../../../shared/data-courses-terms.js').TERM_SPANS;
declare var semesterTwoStart: typeof import('../../../shared/data-courses-terms.js').semesterTwoStart;
declare var termsInSpan: typeof import('../../../shared/data-courses-terms.js').termsInSpan;
declare var termSpanOf: typeof import('../../../shared/data-courses-terms.js').termSpanOf;
declare var saveReportingTerms: typeof import('../../../shared/data-courses-terms.js').saveReportingTerms;
declare var reportingTermOn: typeof import('../../../shared/data-courses-terms.js').reportingTermOn;
declare var setActiveCourse: typeof import('../../../shared/data-courses-terms.js').setActiveCourse;
declare var switchActiveCourse: typeof import('../../../shared/data-courses-terms.js').switchActiveCourse;
declare var _CLASS_OPENED_KEY: typeof import('../../../shared/data-courses-terms.js')._CLASS_OPENED_KEY;
declare var _classOpenedHere: typeof import('../../../shared/data-courses-terms.js')._classOpenedHere;
declare var _classOpenedToday: typeof import('../../../shared/data-courses-terms.js')._classOpenedToday;
declare var noteClassOpened: typeof import('../../../shared/data-courses-terms.js').noteClassOpened;
declare var noteClassOpenedSoon: typeof import('../../../shared/data-courses-terms.js').noteClassOpenedSoon;
declare var _perfNow: typeof import('../../../shared/data-courses-terms.js')._perfNow;
declare var recordLoadTiming: typeof import('../../../shared/data-courses-terms.js').recordLoadTiming;
declare var COURSE_BLOCK_CHOICES: typeof import('../../../shared/data-courses-terms.js').COURSE_BLOCK_CHOICES;
declare var COURSE_BLOCK_MAX: typeof import('../../../shared/data-courses-terms.js').COURSE_BLOCK_MAX;
declare var normalizeCourseBlock: typeof import('../../../shared/data-courses-terms.js').normalizeCourseBlock;
declare var courseBlockLabel: typeof import('../../../shared/data-courses-terms.js').courseBlockLabel;
declare var courseDisplayName: typeof import('../../../shared/data-courses-terms.js').courseDisplayName;
declare var coursePickerName: typeof import('../../../shared/data-courses-terms.js').coursePickerName;
declare var _courseBlockRank: typeof import('../../../shared/data-courses-terms.js')._courseBlockRank;
declare var sortCoursesByBlock: typeof import('../../../shared/data-courses-terms.js').sortCoursesByBlock;
declare var getPickerCourses: typeof import('../../../shared/data-courses-terms.js').getPickerCourses;

interface Window {
  __fvPerf: unknown[];
}
