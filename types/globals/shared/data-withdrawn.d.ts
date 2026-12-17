// What shared/data-withdrawn.ts sets for other files to use through its bridge, as the type check sees it: the module's own
// types (docs/plans/es-modules-plan.md, "The Bridge", rule 3). Deleted with the bridge.
declare var _withdrawnRecordFields: typeof import('../../../shared/data-withdrawn.ts')._withdrawnRecordFields;
declare var getWithdrawnStudents: typeof import('../../../shared/data-withdrawn.ts').getWithdrawnStudents;
declare var _saveWithdrawn: typeof import('../../../shared/data-withdrawn.ts')._saveWithdrawn;
declare var _withdrawnIds: typeof import('../../../shared/data-withdrawn.ts')._withdrawnIds;
declare var _studentWriteId: typeof import('../../../shared/data-withdrawn.ts')._studentWriteId;
declare var withdrawStudent: typeof import('../../../shared/data-withdrawn.ts').withdrawStudent;
declare var reenrolStudent: typeof import('../../../shared/data-withdrawn.ts').reenrolStudent;
declare var deleteWithdrawnStudent: typeof import('../../../shared/data-withdrawn.ts').deleteWithdrawnStudent;
declare var _applyBundleWithdrawn: typeof import('../../../shared/data-withdrawn.ts')._applyBundleWithdrawn;
declare var dropHeldStudentDeletes: typeof import('../../../shared/data-withdrawn.ts').dropHeldStudentDeletes;
