// What shared/data-courses-terms.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _clearCourseLocalState: typeof import('../../../shared/data-courses-terms.ts')._clearCourseLocalState;
declare var deleteCourseData: typeof import('../../../shared/data-courses-terms.ts').deleteCourseData;
declare var getGradingScale: typeof import('../../../shared/data-courses-terms.ts').getGradingScale;
declare var getReportingTerms: typeof import('../../../shared/data-courses-terms.ts').getReportingTerms;
declare var reportingTermOn: typeof import('../../../shared/data-courses-terms.ts').reportingTermOn;
declare var setActiveCourse: typeof import('../../../shared/data-courses-terms.ts').setActiveCourse;
declare var noteClassOpenedSoon: typeof import('../../../shared/data-courses-terms.ts').noteClassOpenedSoon;
declare var courseBlockLabel: typeof import('../../../shared/data-courses-terms.ts').courseBlockLabel;
declare var coursePickerName: typeof import('../../../shared/data-courses-terms.ts').coursePickerName;
declare var sortCoursesByBlock: typeof import('../../../shared/data-courses-terms.ts').sortCoursesByBlock;

interface Window {
  __fvPerf: unknown[];
}
