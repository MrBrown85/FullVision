// What shared/data-revisions.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var revisionsOn: typeof import('../../../shared/data-revisions.ts').revisionsOn;
declare var _revisionsOf: typeof import('../../../shared/data-revisions.ts')._revisionsOf;
declare var _revisionsAfterRowSave: typeof import('../../../shared/data-revisions.ts')._revisionsAfterRowSave;
declare var _classRevisions: typeof import('../../../shared/data-revisions.ts')._classRevisions;
declare var _revisionRow: typeof import('../../../shared/data-revisions.ts')._revisionRow;
declare var getRevisionRequest: typeof import('../../../shared/data-revisions.ts').getRevisionRequest;
declare var revisionWorkState: typeof import('../../../shared/data-revisions.ts').revisionWorkState;
declare var getStudentRevision: typeof import('../../../shared/data-revisions.ts').getStudentRevision;
declare var getRevisionFirstCell: typeof import('../../../shared/data-revisions.ts').getRevisionFirstCell;
declare var returnForRevision: typeof import('../../../shared/data-revisions.ts').returnForRevision;
declare var cancelRevision: typeof import('../../../shared/data-revisions.ts').cancelRevision;
