// What shared/data-revisions.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var revisionsOn: typeof import('../../../shared/data-revisions.js').revisionsOn;
declare var _revisionsOf: typeof import('../../../shared/data-revisions.js')._revisionsOf;
declare var _revisionWorking: typeof import('../../../shared/data-revisions.js')._revisionWorking;
declare var _revisionSubmission: typeof import('../../../shared/data-revisions.js')._revisionSubmission;
declare var _revisionsAfterRowSave: typeof import('../../../shared/data-revisions.js')._revisionsAfterRowSave;
declare var _classRevisions: typeof import('../../../shared/data-revisions.js')._classRevisions;
declare var _revisionsByTime: typeof import('../../../shared/data-revisions.js')._revisionsByTime;
declare var _revisionNewest: typeof import('../../../shared/data-revisions.js')._revisionNewest;
declare var _revisionOpen: typeof import('../../../shared/data-revisions.js')._revisionOpen;
declare var _revisionRow: typeof import('../../../shared/data-revisions.js')._revisionRow;
declare var getRevisionRequest: typeof import('../../../shared/data-revisions.js').getRevisionRequest;
declare var revisionWorkState: typeof import('../../../shared/data-revisions.js').revisionWorkState;
declare var getStudentRevision: typeof import('../../../shared/data-revisions.js').getStudentRevision;
declare var getSubmissionVersions: typeof import('../../../shared/data-revisions.js').getSubmissionVersions;
declare var getRevisionFirstCell: typeof import('../../../shared/data-revisions.js').getRevisionFirstCell;
declare var returnForRevision: typeof import('../../../shared/data-revisions.js').returnForRevision;
declare var setRevisionRequest: typeof import('../../../shared/data-revisions.js').setRevisionRequest;
declare var cancelRevision: typeof import('../../../shared/data-revisions.js').cancelRevision;
declare var sendStudentRevision: typeof import('../../../shared/data-revisions.js').sendStudentRevision;
declare var unsendStudentRevision: typeof import('../../../shared/data-revisions.js').unsendStudentRevision;
declare var saveDemoRevisions: typeof import('../../../shared/data-revisions.js').saveDemoRevisions;
