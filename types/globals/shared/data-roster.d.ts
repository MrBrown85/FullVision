// What shared/data-roster.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getStudents: typeof import('../../../shared/data-roster.ts').getStudents;
declare var saveStudents: typeof import('../../../shared/data-roster.ts').saveStudents;
declare var _studentSaveQueue: typeof import('../../../shared/data-roster.ts')._studentSaveQueue;
declare var _studentDispatchQueue: typeof import('../../../shared/data-roster.ts')._studentDispatchQueue;
declare var _persistStudentsToCanonical: typeof import('../../../shared/data-roster.ts')._persistStudentsToCanonical;
declare var _canonicalEnrollStudent: typeof import('../../../shared/data-roster.ts')._canonicalEnrollStudent;
declare var _dropUnqueuedPending: typeof import('../../../shared/data-roster.ts')._dropUnqueuedPending;
declare var _cancelPendingCreateOrResolve: typeof import('../../../shared/data-roster.ts')._cancelPendingCreateOrResolve;
declare var _canonicalUpdateEnrollment: typeof import('../../../shared/data-roster.ts')._canonicalUpdateEnrollment;
declare var _canonicalUpdateStudent: typeof import('../../../shared/data-roster.ts')._canonicalUpdateStudent;
declare var _canonicalWithdrawEnrollment: typeof import('../../../shared/data-roster.ts')._canonicalWithdrawEnrollment;
declare var reorderRoster: typeof import('../../../shared/data-roster.ts').reorderRoster;
declare var bulkApplyPronouns: typeof import('../../../shared/data-roster.ts').bulkApplyPronouns;
declare var importRosterCsv: typeof import('../../../shared/data-roster.ts').importRosterCsv;
declare var setEnrollmentFlag: typeof import('../../../shared/data-roster.ts').setEnrollmentFlag;
