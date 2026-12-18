// What shared/data-revisions.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var revisionsOn: typeof import('../../../shared/data-revisions.ts').revisionsOn;
declare var _revisionsOf: typeof import('../../../shared/data-revisions.ts')._revisionsOf;
declare var _revisionWorking: typeof import('../../../shared/data-revisions.ts')._revisionWorking;
declare var _revisionSubmission: typeof import('../../../shared/data-revisions.ts')._revisionSubmission;
declare var _revisionsAfterRowSave: typeof import('../../../shared/data-revisions.ts')._revisionsAfterRowSave;
declare var _classRevisions: typeof import('../../../shared/data-revisions.ts')._classRevisions;
declare var _revisionsByTime: typeof import('../../../shared/data-revisions.ts')._revisionsByTime;
declare var _revisionNewest: typeof import('../../../shared/data-revisions.ts')._revisionNewest;
declare var _revisionOpen: typeof import('../../../shared/data-revisions.ts')._revisionOpen;
declare var _revisionRow: typeof import('../../../shared/data-revisions.ts')._revisionRow;
declare var getRevisionRequest: typeof import('../../../shared/data-revisions.ts').getRevisionRequest;
declare var revisionWorkState: typeof import('../../../shared/data-revisions.ts').revisionWorkState;
declare var getStudentRevision: typeof import('../../../shared/data-revisions.ts').getStudentRevision;
declare var getSubmissionVersions: typeof import('../../../shared/data-revisions.ts').getSubmissionVersions;
declare var getRevisionFirstCell: typeof import('../../../shared/data-revisions.ts').getRevisionFirstCell;
declare var returnForRevision: typeof import('../../../shared/data-revisions.ts').returnForRevision;
declare var setRevisionRequest: typeof import('../../../shared/data-revisions.ts').setRevisionRequest;
declare var cancelRevision: typeof import('../../../shared/data-revisions.ts').cancelRevision;
declare var sendStudentRevision: typeof import('../../../shared/data-revisions.ts').sendStudentRevision;
declare var unsendStudentRevision: typeof import('../../../shared/data-revisions.ts').unsendStudentRevision;
declare var saveDemoRevisions: typeof import('../../../shared/data-revisions.ts').saveDemoRevisions;
