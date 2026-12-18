// What shared/data-profile-summaries.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _normalizeProfileObservations: typeof import('../../../shared/data-profile-summaries.ts')._normalizeProfileObservations;
declare var _applyStudentProfileSummaries: typeof import('../../../shared/data-profile-summaries.ts')._applyStudentProfileSummaries;
declare var getStudentProfileSummaries: typeof import('../../../shared/data-profile-summaries.ts').getStudentProfileSummaries;
declare var loadStudentProfileSummaries: typeof import('../../../shared/data-profile-summaries.ts').loadStudentProfileSummaries;
