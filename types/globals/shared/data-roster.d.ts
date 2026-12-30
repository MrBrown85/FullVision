// What shared/data-roster.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var getStudents: typeof import('../../../shared/data-roster.ts').getStudents;
declare var saveStudents: typeof import('../../../shared/data-roster.ts').saveStudents;
declare var _studentDispatchQueue: typeof import('../../../shared/data-roster.ts')._studentDispatchQueue;
declare var _dropUnqueuedPending: typeof import('../../../shared/data-roster.ts')._dropUnqueuedPending;
declare var _cancelPendingCreateOrResolve: typeof import('../../../shared/data-roster.ts')._cancelPendingCreateOrResolve;
declare var setEnrollmentFlag: typeof import('../../../shared/data-roster.ts').setEnrollmentFlag;
