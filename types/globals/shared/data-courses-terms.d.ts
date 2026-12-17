// What shared/data-courses-terms.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var createCourse: typeof import('../../../shared/data-courses-terms.ts').createCourse;
declare var updateCourse: typeof import('../../../shared/data-courses-terms.ts').updateCourse;
declare var _clearCourseLocalState: typeof import('../../../shared/data-courses-terms.ts')._clearCourseLocalState;
declare var deleteCourseData: typeof import('../../../shared/data-courses-terms.ts').deleteCourseData;
declare var getGradingScale: typeof import('../../../shared/data-courses-terms.ts').getGradingScale;
declare var REPORTING_TERMS_MAX: typeof import('../../../shared/data-courses-terms.ts').REPORTING_TERMS_MAX;
declare var getReportingTerms: typeof import('../../../shared/data-courses-terms.ts').getReportingTerms;
declare var reportingTermsError: typeof import('../../../shared/data-courses-terms.ts').reportingTermsError;
declare var normalizeTermOrdinals: typeof import('../../../shared/data-courses-terms.ts').normalizeTermOrdinals;
declare var TERM_SPANS: typeof import('../../../shared/data-courses-terms.ts').TERM_SPANS;
declare var semesterTwoStart: typeof import('../../../shared/data-courses-terms.ts').semesterTwoStart;
declare var termsInSpan: typeof import('../../../shared/data-courses-terms.ts').termsInSpan;
declare var termSpanOf: typeof import('../../../shared/data-courses-terms.ts').termSpanOf;
declare var saveReportingTerms: typeof import('../../../shared/data-courses-terms.ts').saveReportingTerms;
declare var reportingTermOn: typeof import('../../../shared/data-courses-terms.ts').reportingTermOn;
declare var setActiveCourse: typeof import('../../../shared/data-courses-terms.ts').setActiveCourse;
declare var switchActiveCourse: typeof import('../../../shared/data-courses-terms.ts').switchActiveCourse;
declare var _classOpenedHere: typeof import('../../../shared/data-courses-terms.ts')._classOpenedHere;
declare var noteClassOpened: typeof import('../../../shared/data-courses-terms.ts').noteClassOpened;
declare var noteClassOpenedSoon: typeof import('../../../shared/data-courses-terms.ts').noteClassOpenedSoon;
declare var recordLoadTiming: typeof import('../../../shared/data-courses-terms.ts').recordLoadTiming;
declare var COURSE_BLOCK_CHOICES: typeof import('../../../shared/data-courses-terms.ts').COURSE_BLOCK_CHOICES;
declare var COURSE_BLOCK_MAX: typeof import('../../../shared/data-courses-terms.ts').COURSE_BLOCK_MAX;
declare var normalizeCourseBlock: typeof import('../../../shared/data-courses-terms.ts').normalizeCourseBlock;
declare var courseBlockLabel: typeof import('../../../shared/data-courses-terms.ts').courseBlockLabel;
declare var courseDisplayName: typeof import('../../../shared/data-courses-terms.ts').courseDisplayName;
declare var coursePickerName: typeof import('../../../shared/data-courses-terms.ts').coursePickerName;
declare var sortCoursesByBlock: typeof import('../../../shared/data-courses-terms.ts').sortCoursesByBlock;
declare var getPickerCourses: typeof import('../../../shared/data-courses-terms.ts').getPickerCourses;

interface Window {
  __fvPerf: unknown[];
}
