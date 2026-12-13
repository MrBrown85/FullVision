// What shared/data-roster.js sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getStudents: typeof import('../../../shared/data-roster.js').getStudents;
declare var saveStudents: typeof import('../../../shared/data-roster.js').saveStudents;
declare var _studentSaveQueue: typeof import('../../../shared/data-roster.js')._studentSaveQueue;
declare var _studentDispatchQueue: typeof import('../../../shared/data-roster.js')._studentDispatchQueue;
declare var _persistStudentsToCanonical: typeof import('../../../shared/data-roster.js')._persistStudentsToCanonical;
declare var _studentRosterPositionChanged: typeof import('../../../shared/data-roster.js')._studentRosterPositionChanged;
declare var _canonicalEnrollStudent: typeof import('../../../shared/data-roster.js')._canonicalEnrollStudent;
declare var _dropUnqueuedPending: typeof import('../../../shared/data-roster.js')._dropUnqueuedPending;
declare var _cancelPendingCreateOrResolve: typeof import('../../../shared/data-roster.js')._cancelPendingCreateOrResolve;
declare var _canonicalUpdateEnrollment: typeof import('../../../shared/data-roster.js')._canonicalUpdateEnrollment;
declare var _enrollmentPatchOf: typeof import('../../../shared/data-roster.js')._enrollmentPatchOf;
declare var _personIdOf: typeof import('../../../shared/data-roster.js')._personIdOf;
declare var _canonicalUpdateStudent: typeof import('../../../shared/data-roster.js')._canonicalUpdateStudent;
declare var _studentPatchOf: typeof import('../../../shared/data-roster.js')._studentPatchOf;
declare var _canonicalWithdrawEnrollment: typeof import('../../../shared/data-roster.js')._canonicalWithdrawEnrollment;
declare var reorderRoster: typeof import('../../../shared/data-roster.js').reorderRoster;
declare var bulkApplyPronouns: typeof import('../../../shared/data-roster.js').bulkApplyPronouns;
declare var importRosterCsv: typeof import('../../../shared/data-roster.js').importRosterCsv;
declare var setEnrollmentFlag: typeof import('../../../shared/data-roster.js').setEnrollmentFlag;
